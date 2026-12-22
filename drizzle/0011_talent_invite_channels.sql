ALTER TABLE talent_invitations ADD COLUMN channel TEXT NOT NULL DEFAULT 'email'
  CHECK (channel IN ('email','portal'));--> statement-breakpoint
CREATE VIEW talent_active_notices AS
SELECT DISTINCT i.applicant
FROM talent_invitations i JOIN talent_directory d ON d.id=i.applicant
WHERE i.channel='portal' AND i.state='sent' AND d.reason='renew'
 AND d.role='user' AND i.created>=(unixepoch()-2592000)*1000;--> statement-breakpoint
CREATE TRIGGER talent_retire_notice AFTER UPDATE OF talent_pool_consent_status,talent_pool_opt_in ON applicants
WHEN NEW.talent_pool_opt_in=0 OR NEW.talent_pool_consent_status IN ('withdrawn','opted_in')
BEGIN
 UPDATE talent_invitations SET state='skipped' WHERE applicant=NEW.id AND channel='portal' AND state='sent'
   AND NOT EXISTS (SELECT 1 FROM talent_source s WHERE s.id=NEW.id AND s.reason='renew');
END;
