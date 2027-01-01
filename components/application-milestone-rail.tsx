import { AlertTriangle, Check, Clock, X } from "lucide-react";
import type { ApplicationMilestoneStep } from "@/lib/application-milestones";

function formatShortManilaDate(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    timeZone: "Asia/Manila",
  });
}

export function ApplicationMilestoneRail({
  steps,
}: {
  steps: ApplicationMilestoneStep[];
}) {
  return (
    <ol className="milestone-rail" aria-label="Application progress">
      {steps.map((step, index) => (
        <li
          key={step.key}
          className={`milestone-step is-${step.state}`}
          aria-current={step.state === "current" ? "step" : undefined}
        >
          <div className="milestone-node-wrap">
            <span className="milestone-node" aria-hidden="true">
              {step.state === "completed" ? (
                <Check size={13} strokeWidth={2.6} />
              ) : step.state === "current" ? (
                <Clock size={12} strokeWidth={2.4} />
              ) : step.state === "issue" ? (
                <AlertTriangle size={12} strokeWidth={2.4} />
              ) : step.state === "stopped" ? (
                <X size={12} strokeWidth={2.4} />
              ) : (
                <span>{index + 1}</span>
              )}
            </span>
          </div>
          <div className="milestone-copy">
            <strong>{step.label}</strong>
            <span>{step.detail}</span>
            {step.dateIso ? (
              <time dateTime={step.dateIso}>
                {formatShortManilaDate(step.dateIso)}
              </time>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  );
}
