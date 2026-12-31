import { desc } from "drizzle-orm";
import type { Metadata } from "next";
import { dateTime } from "@/components/studio/format";
import { StudioHeading } from "@/components/studio/studio-shell";
import { getDb } from "@/db/client";
import { activityLog } from "@/db/schema";
import { requireOwner } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Activity" };

/** Who changed what in Studio, newest first. */
export default async function StudioActivityPage() {
  await requireOwner();
  const rows = await getDb().select().from(activityLog).orderBy(desc(activityLog.createdAt)).limit(200);
  return (
    <>
      <StudioHeading title="Activity" note="The last 200 changes made in Studio." />
      {rows.length === 0 ? (
        <p className="text-muted">Nothing has been changed yet.</p>
      ) : (
        <ul className="type-studio-table">
          {rows.map((row) => (
            <li key={row.id} className="grid gap-x-6 border-b border-line py-2.5 sm:grid-cols-[12rem_10rem_1fr]">
              <span className="text-muted">{dateTime(row.createdAt)}</span>
              <span>{row.staffName}</span>
              <span>{row.summary}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
