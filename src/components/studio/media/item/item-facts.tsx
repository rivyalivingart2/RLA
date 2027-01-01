import Link from "next/link";
import { useId } from "react";
import { counted, dateTime, fileSize } from "@/components/studio/format";
import type { MediaKind } from "@/features/media/rules";
import type { MediaItem, MediaPlace, MediaUse } from "@/features/media/studio";
import { shows, videosWait } from "../words";

const typeNames: Record<string, string> = { "image/webp": "WebP", "image/jpeg": "JPG", "image/png": "PNG", "image/avif": "AVIF", "video/mp4": "MP4", "video/webm": "WebM" };

/** What is known of the file and cannot be changed here. Staff also read here whether it is a design visualization, which only the owner sets. */
export function ItemFacts({ item, owner }: { item: MediaItem; owner: boolean }) {
  const heading = useId();
  const type = typeNames[item.contentType];
  const copies = item.kind === "image" && item.srcSet ? item.srcSet.split(", ").length : 1;
  const facts: [name: string, value: string][] = [
    ["Kind", `${item.kind === "video" ? "Video" : "Picture"}${type ? `, ${type}` : ""}`],
    ...(owner ? [] : ([["What it shows", shows(item.kind, item.visualization)]] as [string, string][])),
    ...(item.width && item.height ? ([["Size in pixels", `${item.width} × ${item.height}`]] as [string, string][]) : []),
    ...(item.bytes ? ([["File size", `${fileSize(item.bytes)}${copies > 1 ? `, for its ${copies} sizes together` : ""}`]] as [string, string][]) : []),
    item.source === "site" ? ["Added", "One of the website's own files."] : ["Added", `${item.createdByName ? `By ${item.createdByName}, ` : ""}${dateTime(item.createdAt)}`],
  ];
  return (
    <section aria-labelledby={heading}>
      <h2 id={heading} className="type-studio-heading">
        About the file
      </h2>
      <dl className="mt-2">
        {facts.map(([name, value]) => (
          <div key={name} className="grid grid-cols-[7rem_1fr] gap-x-4 border-b border-line py-2 last:border-b-0">
            <dt className="text-(length:--text-small) text-muted">{name}</dt>
            <dd className="wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const placeNames: Record<MediaPlace, string> = { product: "Product", collection: "Collection", creation: "Creation", post: "Journal article", testimonial: "Testimonial", page: "Page", home: "Home page", layout: "Information page" };

/** Every place that uses the item, with a link to where it can be changed. */
export function ItemUses({ uses, kind }: { uses: MediaUse[]; kind: MediaKind }) {
  const heading = useId();
  return (
    <section aria-labelledby={heading}>
      <h2 id={heading} className="type-studio-heading">
        {uses.length > 0 ? `Used in ${counted(uses.length, "place", "places")}` : "Where it is used"}
      </h2>
      {uses.length === 0 ? (
        <p className="mt-2 text-muted">Not used anywhere yet.{kind === "video" ? ` ${videosWait}` : null}</p>
      ) : (
        <ul role="list" className="mt-1">
          {uses.map((use) => {
            const name = `${placeNames[use.type]}: ${use.label}${use.type === "product" && use.label !== use.id ? `, ${use.id}` : ""}`;
            return (
              <li key={`${use.type} ${use.id}`} className="border-b border-line py-1 last:border-b-0">
                {use.href ? (
                  <Link href={use.href} className="flex min-h-11 items-center wrap-anywhere text-accent-strong underline decoration-line-strong underline-offset-4 transition-colors duration-(--duration-micro) hover:decoration-current">
                    {name}
                  </Link>
                ) : (
                  <p className="flex min-h-11 items-center wrap-anywhere">{name}</p>
                )}
                {use.draftOnly ? <p className="type-caption -mt-1 pb-2">Visitors have never seen it there: it is only in a saved draft, or in something that was never published.</p> : null}
                {use.type === "layout" ? <p className="type-caption -mt-1 pb-2">It is a fixed part of that page, with a description of its own, so a change here does not show there.</p> : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
