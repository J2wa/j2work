-- Keep the application history in Careers. Only copy applicant-confirmed availability.
CREATE TABLE IF NOT EXISTS talent_invitations (
  batch TEXT NOT NULL,
  applicant TEXT NOT NULL REFERENCES applicants(id) ON DELETE CASCADE,
  recruiter TEXT NOT NULL REFERENCES applicants(id),
  created INTEGER NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('sending','sent','failed','uncertain','skipped')),
  PRIMARY KEY(batch,applicant)
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS talent_invite_recent ON talent_invitations(applicant,created);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS talent_applications_by_date ON applications(applicant_id,submitted_at);--> statement-breakpoint
CREATE VIEW IF NOT EXISTS talent_source AS
SELECT a.id, a.skills_json, a.languages_json, trim(a.time_zone) AS zone,
       a.available_hours_per_week AS hours, a.availability_confirmed_at AS confirmed,
       CASE
         WHEN a.banned<>0 THEN 'blocked'
         WHEN a.talent_pool_consent_status='withdrawn' OR a.talent_pool_withdrawn_at IS NOT NULL THEN 'withdrawn'
         WHEN a.talent_pool_opt_in<>1 THEN 'consent'
         WHEN coalesce(a.talent_pool_consent_status,'')<>'opted_in'
           OR coalesce(a.talent_pool_consent_version,'')<>'2026-12-careers-v1'
           OR a.talent_pool_consent_decided_at IS NULL THEN 'renew'
         WHEN a.email_verified<>1 THEN 'verify'
         WHEN a.availability_confirmed_at IS NULL OR a.availability_confirmed_at > (unixepoch()+60)*1000 THEN 'confirm'
         WHEN a.availability_confirmed_at < (unixepoch()-2592000)*1000 THEN 'expired'
         WHEN coalesce(a.available_hours_per_week,0)<=0 THEN 'hours'
         WHEN trim(coalesce(a.time_zone,''))='' OR a.available_hours_per_week>10000 THEN 'details'
         WHEN NOT json_valid(a.skills_json) OR NOT json_valid(a.languages_json) THEN 'details'
         WHEN json_type(a.skills_json)<>'array' OR json_type(a.languages_json)<>'array'
           OR json_array_length(a.skills_json) NOT BETWEEN 1 AND 30
           OR json_array_length(a.languages_json) NOT BETWEEN 1 AND 30 THEN 'details'
         WHEN EXISTS (SELECT 1 FROM json_each(a.skills_json) WHERE type<>'text' OR length(trim(value)) NOT BETWEEN 1 AND 80)
           OR EXISTS (SELECT 1 FROM json_each(a.languages_json) WHERE type<>'text' OR length(trim(value)) NOT BETWEEN 1 AND 80) THEN 'details'
         ELSE 'ready'
       END AS reason
FROM applicants a;--> statement-breakpoint
-- Never advance a confirmation clock, invent skills, reset vetting or clear a review flag.
INSERT INTO p5_profiles(applicant,skills,languages,zone,hours,confirmed,ref)
SELECT id,skills_json,languages_json,zone,hours,confirmed,lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-8'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))
FROM talent_source WHERE reason='ready'
ON CONFLICT(applicant) DO UPDATE SET skills=excluded.skills,languages=excluded.languages,
zone=excluded.zone,hours=excluded.hours,confirmed=excluded.confirmed
WHERE p5_profiles.ambiguous=0 AND excluded.confirmed>coalesce(p5_profiles.confirmed,0);--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS talent_profile_sync AFTER UPDATE OF
 availability_confirmed_at,email_verified,talent_pool_consent_status,talent_pool_opt_in,talent_pool_consent_version,banned
ON applicants BEGIN
  INSERT INTO p5_profiles(applicant,skills,languages,zone,hours,confirmed,ref)
  SELECT id,skills_json,languages_json,zone,hours,confirmed,lower(hex(randomblob(4))||'-'||hex(randomblob(2))||'-4'||substr(hex(randomblob(2)),2)||'-8'||substr(hex(randomblob(2)),2)||'-'||hex(randomblob(6)))
  FROM talent_source WHERE id=NEW.id AND reason='ready'
  ON CONFLICT(applicant) DO UPDATE SET skills=excluded.skills,languages=excluded.languages,
    zone=excluded.zone,hours=excluded.hours,confirmed=excluded.confirmed
  WHERE p5_profiles.ambiguous=0 AND excluded.confirmed>coalesce(p5_profiles.confirmed,0);
  UPDATE p5_profiles SET confirmed=NULL WHERE applicant=NEW.id AND confirmed IS NOT NULL
    AND EXISTS (SELECT 1 FROM talent_source WHERE id=NEW.id AND reason<>'ready');
END;--> statement-breakpoint
CREATE VIEW IF NOT EXISTS talent_directory AS
SELECT a.id, a.full_name, a.email, a.created_at, a.role,
  CASE WHEN coalesce(p.ambiguous,0)<>0 THEN 'review'
       WHEN s.reason<>'ready' THEN s.reason
       WHEN p.confirmed IS NULL OR p.confirmed<s.confirmed OR p.hours<=0 THEN 'confirm'
       ELSE 'ready' END AS reason,
  (SELECT count(*) FROM applications x WHERE x.applicant_id=a.id) AS application_count,
  (SELECT j.title FROM applications x JOIN jobs j ON j.id=x.job_id
    WHERE x.applicant_id=a.id ORDER BY x.submitted_at DESC LIMIT 1) AS latest_job,
  (SELECT max(i.created) FROM talent_invitations i WHERE i.applicant=a.id
    AND i.state IN ('sent','sending','uncertain')) AS last_invite
FROM applicants a JOIN talent_source s ON s.id=a.id
LEFT JOIN p5_profiles p ON p.applicant=a.id
WHERE a.role='user' OR EXISTS (SELECT 1 FROM applications x WHERE x.applicant_id=a.id);
