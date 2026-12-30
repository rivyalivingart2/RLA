import { Suspense } from "react";
import { Placeholder } from "@/components/placeholder";

type Props = { params: Promise<{ orderCode: string }> };

export default function OrderConfirmationPage({ params }: Props) {
  return (
    <Suspense fallback={null}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: Props) {
  const { orderCode } = await params;
  return <Placeholder title={`Order received: ${orderCode}`} note="Order summary and the button that opens WhatsApp with the message ready to send." />;
}
