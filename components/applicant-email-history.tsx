import type { SentApplicantEmail } from "@/lib/applicant-email-history";
import { statusLabels } from "@/lib/validation";

export function ApplicantEmailHistory({
  emails = [],
}: {
  emails?: SentApplicantEmail[];
}) {
  if (!emails.length) return null;
  return (
    <details className="applicant-email-history">
      <summary>Email history ({emails.length})</summary>
      <ul>
        {emails.map((email) => (
          <li key={email.id}>
            <strong>{email.subject}</strong>
            <span>
              {statusLabels[email.status]} · Sent{" "}
              <time dateTime={email.sentAt.toISOString()}>
                {email.sentAt.toLocaleString("en-PH", {
                  dateStyle: "medium",
                  timeStyle: "short",
                  timeZone: "Asia/Manila",
                })}{" "}
                PHT
              </time>
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
