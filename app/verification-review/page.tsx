import s from "@/components/linguists/ui.module.css";
import { Downloads } from "@/components/verification/shared";
export const metadata = {
  title: "Private candidate review",
  robots: { index: false, follow: false },
};
export default function Page() {
  return (
    <main className="shell portal-main">
      <div className={s.root}>
        <div className={s.box}>
          <span className="eyebrow">ACES Intelligence · Recruitment</span>
          <h1>Private candidate review</h1>
          <p>
            For the authorized recipient only. The link expires within 24 hours.
            Keep all downloads private. Use them only for the agreed recruitment
            project.
          </p>
          <Downloads ids={[]} token />
        </div>
      </div>
    </main>
  );
}
