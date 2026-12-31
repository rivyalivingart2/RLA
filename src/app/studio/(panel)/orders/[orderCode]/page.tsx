import { Suspense } from "react";
import { Placeholder } from "@/components/studio/placeholder";
import { requireStaff } from "@/lib/auth/session";

type Props = { params: Promise<{ orderCode: string }> };

export default function StudioOrderPage({ params }: Props) {
  return (
    <Suspense fallback={null}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: Props) {
  await requireStaff();
  const { orderCode } = await params;
  return (
    <Placeholder
      title={`Order: ${orderCode}`}
      note="All details of one order, the customer's reference photos and the status buttons."
    />
  );
}
