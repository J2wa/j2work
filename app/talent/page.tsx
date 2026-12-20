import { notFound } from "next/navigation";
import { requireApplicant } from "@/lib/auth";
import { pilot } from "@/lib/p5-local";
import { recruiter } from "@/lib/p5-bench";
import { Talent } from "@/components/p5-talent";
export const dynamic = "force-dynamic";
export default async function Page() {
  if (!pilot()) notFound();
  const user = await requireApplicant(false);
  return (
    <main className="mx-auto max-w-4xl px-5 py-12">
      <Talent staff={await recruiter(user.id)} />
    </main>
  );
}
