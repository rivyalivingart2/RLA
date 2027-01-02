import type { Metadata } from "next";
import Link from "next/link";
import { dateTime } from "@/components/studio/format";
import { PageLinks } from "@/components/studio/page-links";
import { StudioHeading } from "@/components/studio/studio-shell";
import { ViewSwitch } from "@/components/studio/view-switch";
import { getDb } from "@/db/client";
import { activityHref, listActivity, readActivityView } from "@/features/staff/activity";
import { requireOwner } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Activity" };

/** Who changed what in Studio, newest first, 100 lines on a page. The choice and the page are kept in the address. */
export default async function StudioActivityPage({ searchParams }: PageProps<"/studio/activity">) {
  const owner = await requireOwner();
  const at = readActivityView(await searchParams);
  const { lines, page, pages } = await listActivity(getDb(), owner, at);
  return (
    <>
      <StudioHeading title="Activity" note="Who changed what in Studio, newest first." />
      <ViewSwitch
        label="What is shown"
        views={[
          { text: "Everything", href: activityHref(), current: at.only === "" },
          { text: "Exports and deletions", href: activityHref({ only: "data" }), current: at.only === "data" },
        ]}
      />
      {lines.length === 0 ? (
        <p className="mt-6 text-muted">{at.only === "data" ? "No orders were downloaded and nothing was deleted yet." : "Nothing has been changed yet."}</p>
      ) : (
        <ul className="type-studio-table mt-4">
          {lines.map((line) => (
            <li key={line.id} className="grid gap-x-6 border-b border-line py-3.5 sm:grid-cols-[12rem_10rem_1fr]">
              <span className="text-muted">{dateTime(line.createdAt)}</span>
              <span>{line.staffName}</span>
              {/* The link fills the height of its row, so that a finger finds it. */}
              {line.href ? (
                <Link href={line.href} prefetch={false} className="-my-3.5 py-3.5 underline decoration-line-strong underline-offset-4 wrap-anywhere hover:text-accent-strong">
                  {line.summary}
                </Link>
              ) : (
                <span className="wrap-anywhere">{line.summary}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      <PageLinks label="Pages of the activity log" page={page} pages={pages} hrefFor={(next) => activityHref({ ...at, page: next })} />
    </>
  );
}
