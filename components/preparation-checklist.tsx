import Link from "next/link";
import { CheckCircle2, Circle, CircleAlert } from "lucide-react";
import type { PreparationChecklistItem } from "@/lib/role-metadata";

export function PreparationChecklist({
  items,
  heading = "Preparation checklist",
}: {
  items: PreparationChecklistItem[];
  heading?: string;
}) {
  if (!items.length) return null;

  return (
    <section
      className="prep-checklist"
      aria-labelledby="prep-checklist-heading"
    >
      <h3 id="prep-checklist-heading">{heading}</h3>
      <ul>
        {items.map((item) => {
          const done =
            item.status === "provided" || item.status === "completed";
          const required = item.status === "required";
          return (
            <li key={item.key} className="prep-checklist-item">
              <div className="prep-checklist-head">
                <span className="prep-checklist-title">
                  {done ? (
                    <CheckCircle2
                      size={16}
                      className="text-success"
                      aria-hidden="true"
                    />
                  ) : required ? (
                    <CircleAlert
                      size={16}
                      className="text-accent"
                      aria-hidden="true"
                    />
                  ) : (
                    <Circle
                      size={16}
                      className="text-muted"
                      aria-hidden="true"
                    />
                  )}
                  <strong>{item.label}</strong>
                </span>
                <span
                  className={`status-badge ${
                    done
                      ? "shortlisted"
                      : required
                        ? "reviewing"
                        : "not_selected"
                  }`}
                >
                  {item.statusLabel}
                </span>
              </div>
              <p className="prep-checklist-detail">{item.detail}</p>
              {item.actionHref && item.actionLabel ? (
                <Link href={item.actionHref} className="text-link prep-action">
                  {item.actionLabel}
                </Link>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
