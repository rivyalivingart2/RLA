import { Suspense } from "react";
import { Placeholder } from "@/components/placeholder";

type Props = { params: Promise<{ slug: string }> };

export default function ProductPage({ params }: Props) {
  return (
    <Suspense fallback={null}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: Props) {
  const { slug } = await params;
  return <Placeholder title={`Product: ${slug}`} note="Photos, description, price and the order button for this product." />;
}
