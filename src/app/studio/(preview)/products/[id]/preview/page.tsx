import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SitePicture, visualizationCaption, VisualizationMark } from "@/components/site/picture";
import { ProductView, similarPieces } from "@/components/site/product-view";
import { dateTime } from "@/components/studio/format";
import { StickyBar } from "@/components/studio/sticky-bar";
import { buttonVariants } from "@/components/ui/button";
import { Notice, Skeleton } from "@/components/ui/notice";
import { getDb } from "@/db/client";
import { picturesFromDoc, previewNotes, productFromDoc, type PreviewPicture } from "@/features/products/preview";
import { getProducts } from "@/features/products/queries";
import { getStudioProduct, type StudioProduct } from "@/features/products/studio";
import { hiddenPlace, listTaxonomy } from "@/features/products/taxonomy";
import { getContactDetails, whatsappChatUrl } from "@/features/settings/queries";
import { isLocale, localePath, locales, type Locale } from "@/i18n/config";
import { format, getDictionary, type Dictionary } from "@/i18n/dictionaries";
import { requireStaff } from "@/lib/auth/session";
import { cn } from "@/lib/utils";

type Props = PageProps<"/studio/products/[id]/preview">;

export const metadata: Metadata = { title: "Product preview" };

/** The languages of the public site, named in English as everything in Studio is. */
const languages: Record<Locale, string> = { en: "English", hi: "Hindi", gu: "Gujarati" };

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
    <Suspense fallback={<Loading />}>
      <Preview {...props} />
    </Suspense>
  );
}

/** Reads the product and draws the bar that explains the preview, then the page itself. Signed-in staff only. */
async function Preview({ params, searchParams }: Props) {
  const staff = await requireStaff();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  // A reference is short. Whether a product has it is for the database to say.
  if (id.length > 40) notFound();
  const locale: Locale = typeof query.lang === "string" && isLocale(query.lang) ? query.lang : "en";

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
    <>
      {/* From 1,024 px the bar is a single row, and it stays in view while the page below is read. */}
      <StickyBar role="region" aria-label="About this preview" className="border-b border-line bg-background/95 backdrop-blur-sm lg:sticky lg:top-0 lg:z-(--z-header)">
        <div className="wrap flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-2">
          <div className="min-w-0 flex-1 basis-72">
            <p>
              <strong className="font-semibold">Preview.</strong> This is not public.
            </p>
            <p className="text-(length:--text-small) text-muted wrap-anywhere">{versionLine(product, hiddenPlace(taxonomy, product.published.categoryId))}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <nav aria-label="Language of the preview" className="flex flex-wrap gap-2">
              {locales.map((language) => (
                <Link
                  key={language}
                  href={language === "en" ? `${editor}/preview` : `${editor}/preview?lang=${language}`}
                  aria-current={language === locale ? "page" : undefined}
                  className="flex min-h-11 items-center rounded-(--radius-button) border border-line px-3 transition-colors duration-(--duration-micro) hover:text-accent-strong aria-[current=page]:border-gold aria-[current=page]:text-accent-strong"
                >
                  {languages[language]}
                </Link>
              ))}
            </nav>
            <Link href={editor} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "min-h-11")}>
              Back to the editor
            </Link>
          </div>
        </div>
      </StickyBar>

      <div className="wrap flex flex-col gap-2 py-2">
        {notes.length > 0 ? (
          <Notice tone="warning" title="Before you publish" className="mt-1">
            <ul className="grid gap-1">
              {notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </Notice>
        ) : null}
        <details className="group text-(length:--text-small) text-muted">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-(--radius-button) [&::-webkit-details-marker]:hidden">
            <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-accent transition-transform duration-(--duration-micro) group-open:rotate-90" />
            How the preview differs from the website
          </summary>
          <div className="flex max-w-(--container-text) flex-col gap-1 pb-2">
            <p>Only saved work is shown. If you have changed something in the editor since, save the draft there and reload this page.</p>
            <p>The site&apos;s menu and footer, the reviews and the save button are left out. The button to order, the WhatsApp line and the other pieces at the end do nothing here.</p>
            {locale === "en" ? null : <p>Text with no {languages[locale]} translation yet is shown in English, as on the website.</p>}
          </div>
        </details>
      </div>

      {/* From here down it is the public page: the site's own background, fonts and text size over the full width, in the chosen language. */}
      <main lang={locale} aria-label="The page as visitors would see it" className="canvas type-body flex-1 font-sans">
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
      </main>
    </>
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
            {marked && picture.visualization ? <VisualizationMark>{t.common.visualization}</VisualizationMark> : null}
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

/** Holds the place of the bar and the page while the product is read. */
function Loading() {
  return (
    <div className="wrap py-2">
      <p role="status" className="sr-only">
        Loading the preview
      </p>
      <Skeleton className="h-12 w-full" />
      <Skeleton className="mt-6 h-[70vh] w-full rounded-(--radius-card)" />
    </div>
  );
}
