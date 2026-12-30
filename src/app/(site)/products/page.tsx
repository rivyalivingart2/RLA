import type { Metadata } from "next";
import { Placeholder } from "@/components/placeholder";

export const metadata: Metadata = { title: "Products" };

export default function ProductsPage() {
  return <Placeholder title="Products" note="The product list, read from the database." />;
}
