import type { Metadata } from "next";
import { Placeholder } from "@/components/placeholder";

export const metadata: Metadata = { title: "About" };

export default function AboutPage() {
  return <Placeholder title="About" note="The story of the studio and how each piece is made." />;
}
