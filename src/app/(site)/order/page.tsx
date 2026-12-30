import type { Metadata } from "next";
import { Placeholder } from "@/components/placeholder";

export const metadata: Metadata = { title: "Order" };

export default function OrderPage() {
  return <Placeholder title="Place an order" note="The order form: product, customization, reference photos, date needed, name, phone and address." />;
}
