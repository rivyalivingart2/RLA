import type { Metadata } from "next";
import { Placeholder } from "@/components/placeholder";

export const metadata: Metadata = { title: "Log in" };

export default function StudioLoginPage() {
  return <Placeholder title="Studio login" note="Staff login is built after the staff table is imported from the old database. Until then Studio stays locked." />;
}
