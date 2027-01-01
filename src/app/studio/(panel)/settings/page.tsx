import type { Metadata } from "next";
import { SettingsScreen } from "@/components/studio/settings/settings-screen";
import { StudioHeading } from "@/components/studio/studio-shell";
import { getDb } from "@/db/client";
import { readAnnouncement, readSettings } from "@/features/settings/studio";
import { requireOwner } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Settings" };

/** What the owner sets for the whole website: the announcement above the menu, and the contact details. Saving either changes the website at once. */
export default async function StudioSettingsPage() {
  const owner = await requireOwner();
  const db = getDb();
  const [details, announcement] = await Promise.all([readSettings(db), readAnnouncement(db, owner)]);
  return (
    <>
      <StudioHeading title="Settings" note="What is saved here shows on the website at once." />
      {/* What one owner typed is never shown to another on the same computer. */}
      {announcement === "forbidden" ? null : <SettingsScreen key={owner.id} announcement={announcement} details={details} />}
    </>
  );
}
