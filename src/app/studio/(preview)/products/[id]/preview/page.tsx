import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { galleryMark, PictureMark, SitePicture, visualizationCaption } from "@/components/site/picture";
import { ProductView, similarPieces } from "@/components/site/product-view";
import { dateTime } from "@/components/studio/format";
import { previewLocale, PreviewFrame, PreviewSkeleton } from "@/components/studio/preview-frame";
import { getDb } from "@/db/client";
import { picturesFromDoc, previewNotes, productFromDoc, type PreviewPicture } from "@/features/products/preview";
import { getProducts } from "@/features/products/queries";
import { getStudioProduct, type StudioProduct } from "@/features/products/studio";
import { hiddenPlace, listTaxonomy } from "@/features/products/taxonomy";
import { getContactDetails, whatsappChatUrl } from "@/features/settings/queries";
import { localePath } from "@/i18n/config";
import { format, getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { requireStaff } from "@/lib/auth/session";
import { cn } from "@/lib/utils";

type Props = PageProps<"/studio/products/[id]/preview">;

export const metadata: Metadata = { title: "Product preview" };

/**
 * A product's page as visitors would see it, drawn from the saved draft, or
 * from what is published when there is no draft. It is never public: only
 * signed-in staff reach it. `?lang=hi` or `?lang=gu` shows it in that language.
 *
 * It is outside the Studio menu, in a route group of its own, so the page has
 * the whole width of the window, as on the website.
 */
export default function ProductPreviewPage(props: Props) {
  return (
    <Suspense fallback={<PreviewSkeleton />}>
      <Preview {...props} />
    </Suspense>
  );
}

/** Reads the product and draws its page. Signed-in staff only. */
async function Preview({ params, searchParams }: Props) {
  const staff = await requireStaff();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  // A reference is short. Whether a product has it is for the database to say.
  if (id.length > 40) notFound();
  const locale = previewLocale(query.lang);

  const db = getDb();
  const [product, taxonomy] = await Promise.all([getStudioProduct(db, staff, id), listTaxonomy(db, staff)]);
  if (!product) notFound();

  // The same text, links and neighbours the public page is given, in the chosen language.
  const doc = product.draft?.doc ?? product.published;
  const t = getDictionary(locale);
  const shown = productFromDoc(product.id, doc, product.pictures, taxonomy, locale);
  const pictures = picturesFromDoc(doc, product.pictures, locale);
  const [contact, catalogue] = await Promise.all([getContactDetails(), getProducts(locale)]);
  const whatsapp = whatsappChatUrl(contact.whatsapp, format(t.product.whatsAppMessage, { name: shown.name, reference: shown.id }));
  const notes = previewNotes(doc, product.pictures, taxonomy);
  // The site's own gallery draws the pictures unless one of them cannot be shown yet, there are none, or a draft holds one twice.
  const framed = pictures.length === 0 || pictures.some((picture) => picture.src === null) || new Set(pictures.map((picture) => picture.src)).size < pictures.length;
  const editor = `/studio/products/${encodeURIComponent(product.id)}`;

  return (
    <PreviewFrame
      address={`${editor}/preview`}
      back={{ label: "Back to the editor", href: editor }}
      locale={locale}
      line={versionLine(product, hiddenPlace(taxonomy, product.published.categoryId))}
      notes={notes}
      leftOut="The site's menu and footer, the reviews and the save button are left out. The button to order, the WhatsApp line and the other pieces at the end do nothing here."
    >
      <ProductView
        product={shown}
        similar={similarPieces(shown, catalogue)}
        locale={locale}
        t={t}
        href={(path) => localePath(locale, path)}
        whatsapp={whatsapp}
        preview
        gallery={framed ? <FramedGallery pictures={pictures} t={t} /> : undefined}
      />
    </PreviewFrame>
  );
}

/** Which version the preview shows, and what visitors see meanwhile. `hidden` is what keeps the published version off the website all the same: its category, or its collection. */
function versionLine({ draft, status }: StudioProduct, hidden: ReturnType<typeof hiddenPlace>): string {
  if (draft) {
    const shown = `This is the draft saved by ${draft.savedBy.name || "someone"} on ${dateTime(new Date(draft.savedAt))}.`;
    if (status === "published") return hidden ? `${shown} The published version is not on the website, because its ${hidden} is hidden.` : `${shown} Visitors still see the published version.`;
    if (status === "hidden") return `${shown} The product is hidden, so visitors do not see it.`;
    return `${shown} The product is not published yet, so visitors do not see it.`;
  }
  if (status === "published") return hidden ? `This is the published version. It is not on the website, because its ${hidden} is hidden.` : "This is the published version, as visitors see it now.";
  if (status === "hidden") return "This is the published version. The product is hidden, so visitors do not see it.";
  return "This is the product as it was created. It is not published yet, so visitors do not see it.";
}

/** The shape of a picture's tile, by its place in the list. */
const tileShape = (index: number, picture: PreviewPicture, total: number) =>
  index === 0 ? "col-span-2 aspect-[4/5] sm:aspect-[5/4]" : picture.role === "scene" && total % 2 === 0 ? "col-span-2 aspect-video" : "aspect-[4/5]";
/** The dashed box drawn where a picture cannot be shown: it holds the picture's description, however long. */
const emptyFrame = "grid min-w-0 place-items-center overflow-hidden wrap-anywhere rounded-(--radius-image) border border-dashed border-line-strong p-4 text-center text-(length:--text-small) text-muted";

/**
 * The pictures as the preview draws them when the site's own gallery cannot:
 * the same grid without the zoom, with an empty frame holding the picture's
 * description wherever a picture cannot be shown yet. The shapes follow
 * ProductGallery; keep the two in step.
 */
function FramedGallery({ pictures, t }: { pictures: PreviewPicture[]; t: Dictionary }) {
  const { marked, note } = visualizationCaption(pictures.filter((picture) => picture.src !== null), t.product);
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4">
      {pictures.length === 0 ? <div className={cn(emptyFrame, "col-span-2 aspect-[4/5] sm:aspect-[5/4]")} /> : null}
      {pictures.map((picture, index) =>
        picture.src ? (
          <div key={index} className={cn("relative overflow-hidden rounded-(--radius-image) border border-line bg-surface", tileShape(index, picture, pictures.length))}>
            <SitePicture
              picture={{ ...picture, src: picture.src }}
              alt={picture.alt}
              priority={index === 0}
              sizes={index === 0 ? "(min-width: 1024px) 55vw, 92vw" : "(min-width: 1024px) 27vw, 45vw"}
              frame={4 / 5}
            />
            <PictureMark>{galleryMark(picture, marked, { visualization: t.common.visualization, finishedPiece: t.shop.finishedPiece })}</PictureMark>
          </div>
        ) : (
          <p key={index} className={cn(emptyFrame, tileShape(index, picture, pictures.length))}>
            {picture.alt}
          </p>
        ),
      )}
      {note ? <p className="type-caption col-span-2">{note}</p> : null}
    </div>
  );
}
