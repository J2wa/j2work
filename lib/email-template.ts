import type { applicationStatuses } from "./validation";

export function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
}

export function recruitmentEmail(input: {
  name: string;
  email: string;
  title: string;
  submittedAt: Date;
  reviewUrl: string;
}) {
  const date = input.submittedAt.toLocaleString("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Manila",
  });
  const lines = [
    "Hello ACES Intelligence Recruitment Team,",
    "A new job application has been submitted through the ACES Intelligence Careers Portal.",
    `Applicant Name: ${input.name}`,
    `Email: ${input.email}`,
    `Position: ${input.title}`,
    `Application Date: ${date} (Asia/Manila)`,
    "Status: Submitted",
    "Review the submitted resume and application details in the Admin Dashboard.",
  ];
  return {
    subject: `New Job Application — ${input.title} — ${input.name}`.replace(
      /[\r\n]/g,
      " ",
    ),
    text: `${lines.join("\n\n")}\n\nReview Application: ${input.reviewUrl}\n\nACES Intelligence Careers Portal`,
    html: `<!doctype html><html><body style="margin:0;background:#f8fafc;font-family:Arial,sans-serif;color:#0f172a"><div style="max-width:560px;margin:24px auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;padding:24px"><h1 style="font-size:22px;color:#0A3594">ACES Intelligence</h1>${lines.map((line) => `<p style="line-height:1.6;overflow-wrap:anywhere">${escapeHtml(line)}</p>`).join("")}<p><a href="${escapeHtml(input.reviewUrl)}" style="display:inline-block;background:#0A3594;color:#ffffff;border-radius:8px;padding:14px 20px;text-decoration:none">Review Application</a></p><p style="color:#64748b">Best regards,<br>ACES Intelligence Careers Portal</p></div></body></html>`,
  };
}

export function defaultApplicantEmailDraft(input: {
  name: string;
  title: string;
  status: (typeof applicationStatuses)[number];
}): { subject: string; body: string } {
  const firstName = input.name.trim().split(/\s+/)[0] || input.name;
  switch (input.status) {
    case "shortlisted":
      return {
        subject: `Next steps for your ${input.title} application — ACES Intelligence`,
        body: `Hi ${firstName},\n\nThank you for applying for the ${input.title} role at ACES Intelligence. We were impressed with your background and have shortlisted your application.\n\nWe would love to schedule a brief conversation to walk through the role details and next steps. Please reply to this email with a few times that work for you over the next several days.\n\nBest regards,\nACES Intelligence Recruitment Team`,
      };
    case "reviewing":
      return {
        subject: `Update on your ${input.title} application — ACES Intelligence`,
        body: `Hi ${firstName},\n\nThank you for your interest in the ${input.title} position at ACES Intelligence. Our team is currently reviewing your application and resume, and we will follow up with an update soon.\n\nBest regards,\nACES Intelligence Recruitment Team`,
      };
    case "hired":
      return {
        subject: `Welcome to ACES Intelligence — ${input.title}`,
        body: `Hi ${firstName},\n\nCongratulations! We are excited to move forward with you for the ${input.title} role at ACES Intelligence.\n\nWe will share your onboarding details and project start information shortly. Please reply to confirm your availability and any questions you may have.\n\nWarm regards,\nACES Intelligence Recruitment Team`,
      };
    case "not_selected":
      return {
        subject: `Your application for ${input.title} at ACES Intelligence`,
        body: `Hi ${firstName},\n\nThank you for taking the time to apply for the ${input.title} role at ACES Intelligence. After careful review, we will not be moving forward for this specific opening.\n\nWe appreciate your interest in working with us and encourage you to keep your profile updated for future projects that match your skills.\n\nWishing you all the best,\nACES Intelligence Recruitment Team`,
      };
    default:
      return {
        subject: `Regarding your ${input.title} application — ACES Intelligence`,
        body: `Hi ${firstName},\n\nThank you for applying for the ${input.title} role at ACES Intelligence. We have received your application and wanted to reach out directly regarding next steps.\n\nBest regards,\nACES Intelligence Recruitment Team`,
      };
  }
}

export function applicantEmail(input: {
  subject: string;
  body: string;
  portalUrl?: string;
}) {
  const cleanSubject = input.subject.replace(/[\r\n]+/g, " ").trim();
  const normalizedBody = input.body.replace(/\r\n?/g, "\n").trim();
  const paragraphs = normalizedBody
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const htmlBody = paragraphs
    .map(
      (p) =>
        `<p style="line-height:1.65;margin:0 0 16px;overflow-wrap:anywhere">${escapeHtml(p).replace(/\n/g, "<br>")}</p>`,
    )
    .join("");

  const portalHtml = input.portalUrl
    ? `<p style="margin:24px 0 0"><a href="${escapeHtml(input.portalUrl)}" style="display:inline-block;background:#0A3594;color:#ffffff;border-radius:8px;padding:12px 18px;font-weight:600;text-decoration:none">View Applicant Portal</a></p>`
    : "";

  const textFooter = input.portalUrl
    ? `\n\nApplicant Portal: ${input.portalUrl}\nACES Intelligence Careers`
    : `\n\nACES Intelligence Careers`;

  return {
    subject: cleanSubject,
    text: `${normalizedBody}${textFooter}`,
    html: `<!doctype html><html><body style="margin:0;background:#f5f7fb;font-family:Arial,sans-serif;color:#0c1b36"><div style="max-width:580px;margin:24px auto;background:#ffffff;border:1px solid #e1e8f2;border-radius:14px;padding:28px"><h1 style="font-size:20px;margin:0 0 20px;color:#0A3594">ACES Intelligence Careers</h1>${htmlBody}${portalHtml}<hr style="border:0;border-top:1px solid #e1e8f2;margin:24px 0 14px"><p style="font-size:12px;color:#566782;margin:0">Sent from ACES Intelligence Careers Portal</p></div></body></html>`,
  };
}
