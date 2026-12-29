import type { ReactNode } from "react";

// Native fragment navigation waits for the target even when the home page
// streams in after the route's loading skeleton.
export function HomeSectionLink({
  section,
  className,
  children,
}: {
  section: "specialist-pool" | "how-to-apply" | "calibration-tracks" | "careers-faq";
  className?: string;
  children: ReactNode;
}) {
  return (
    <a href={`/#${section}`} className={className}>
      {children}
    </a>
  );
}
