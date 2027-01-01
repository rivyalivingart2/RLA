import { redirect } from "next/navigation";
import { Suspense } from "react";
import { requireStaff } from "@/lib/auth/session";

type Props = PageProps<"/studio/pages/faq/[slug]">;

/** Where a question was edited before. An old bookmark or a link in a note still leads to its editor. */
export default function OldQuestionPage(props: Props) {
  return (
    <Suspense>
      <Moved {...props} />
    </Suspense>
  );
}

async function Moved({ params }: Props): Promise<never> {
  await requireStaff();
  redirect(`/studio/pages/questions/${encodeURIComponent((await params).slug)}`);
}
