import type { Metadata } from "next";
import { Placeholder } from "@/components/studio/placeholder";

export const metadata: Metadata = { title: "Log in" };

export default function StudioLoginPage() {
  return <Placeholder title="Studio login" note="Staff login is built in phase 4 of the plan. Until then Studio stays locked." />;
}
