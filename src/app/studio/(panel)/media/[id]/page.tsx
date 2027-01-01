import type { Metadata } from "next";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/studio/breadcrumbs";
import { DeleteItem } from "@/components/studio/media/item/delete-item";
import { ItemEditor } from "@/components/studio/media/item/item-editor";
import { ItemFacts, ItemUses } from "@/components/studio/media/item/item-facts";
import { ItemMissing } from "@/components/studio/media/item/item-missing";
import { Skeleton } from "@/components/ui/notice";
import { getDb } from "@/db/client";
import { getMedia } from "@/features/media/studio";
import { requireStaff } from "@/lib/auth/session";

type Props = PageProps<"/studio/media/[id]">;

export const metadata: Metadata = { title: "Photo or video" };

/** One picture or video of the library: its texts, the point that stays in view, where it is used, and deleting it. */
export default function StudioMediaItemPage(props: Props) {
  return (
    <Suspense fallback={<Loading />}>
      <Item {...props} />
    </Suspense>
  );
}

async function Item({ params }: Props) {
  const staff = await requireStaff();
  const item = await getMedia(getDb(), staff, (await params).id);
  if (!item) return <ItemMissing />;
  const owner = staff.role === "owner";

  return (
    <>
      <Breadcrumbs items={[{ label: "Photos and videos", href: "/studio/media" }, { label: item.kind === "video" ? "Video" : "Picture" }]} />
      <h1 className={`type-h3 mb-5 line-clamp-3 max-w-(--container-text) pb-1 wrap-anywhere ${item.alt.en ? "" : "text-warning"}`}>{item.alt.en || "No description yet"}</h1>
      <ItemEditor
        // One form for each person and item: what one person typed is never shown to another on the same computer.
        key={`${staff.id}:${item.id}`}
        item={{
          id: item.id,
          kind: item.kind,
          src: item.src,
          srcSet: item.srcSet,
          videoSrc: item.videoSrc,
          alt: item.alt,
          caption: item.caption,
          visualization: item.visualization,
          width: item.width,
          height: item.height,
          focalX: item.focalX,
          focalY: item.focalY,
        }}
        owner={owner}
        canEdit={item.canEdit}
      >
        <ItemFacts item={item} owner={owner} />
        <ItemUses uses={item.usedIn} kind={item.kind} />
        <DeleteItem id={item.id} kind={item.kind} name={item.alt.en} owner={owner} source={item.source} used={item.useCount > 0} earlierIn={item.earlierIn.map((product) => product.label)} />
      </ItemEditor>
    </>
  );
}

/** Holds the place of the page while the item is read. */
function Loading() {
  return (
    <div className="max-w-(--container-content)">
      <Skeleton className="h-5 w-48" />
      <Skeleton className="mt-4 h-9 w-full max-w-(--container-form)" />
      <div className="mt-6 flex flex-col gap-10 xl:flex-row">
        <Skeleton className="h-96 w-full max-w-(--container-form)" />
        <div className="w-full max-w-(--container-text) xl:w-104">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="mt-4 h-28 w-full" />
          <Skeleton className="mt-4 h-16 w-full" />
        </div>
      </div>
    </div>
  );
}
