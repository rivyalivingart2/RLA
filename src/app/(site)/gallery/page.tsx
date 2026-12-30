import type { Metadata } from "next";
import { Placeholder } from "@/components/placeholder";

export const metadata: Metadata = { title: "Gallery" };

export default function GalleryPage() {
  return <Placeholder title="Gallery" note="Photos and videos of finished pieces." />;
}
