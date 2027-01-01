import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { siteFonts } from "@/app/fonts";
import { ProductView, similarPieces } from "@/components/site/product-view";
import { dateTime } from "@/components/studio/format";
import { buttonVariants } from "@/components/ui/button";
import { Notice, Skeleton } from "@/components/ui/notice";
import { getDb } from "@/db/client";
import { picturesFromDoc, previewNotes, productFromDoc, type PreviewPicture } from "@/features/products/preview";
import { getProducts } from "@/features/products/queries";
import { getStudioProduct, type StudioProduct } from "@/features/products/studio";
import { listTaxonomy } from "@/features/products/taxonomy";
import { getContactDetails, whatsappChatUrl } from "@/features/settings/queries";
import { isLocale, localePath, locales, type Locale } from "@/i18n/config";
import { format, getDictionary } from "@/i18n/dictionaries";
import { requireStaff } from "@/lib/auth/session";
import { cn } from "@/lib/utils";

type Props = PageProps<"/studio/products/[id]/preview">;

export const metadata: Metadata = { title: "Product preview" };

/** The languages of the public site, named in English as everything in Studio is. */
const languages: Record<Locale, string> = { en: "English", hi: "Hindi", gu: "Gujarati" };

/**
 * A product's page as visitors would see it, drawn inside Studio from the
 * saved draft, or from what is published when there is no draft. It is never
 * public: only signed-in staff reach it. `?lang=hi` or `?lang=gu` shows it in
 * that language.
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
      {/* On a wide screen the bar is a single row, and it stays in view while the page below is read. */}
      <section
        aria-label="About this preview"
        className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line bg-background/95 py-3 backdrop-blur-sm xl:sticky xl:top-0 xl:z-(--z-header)"
      >
        <div className="min-w-0 flex-1 basis-80">
          <p>
            <strong className="font-semibold">Preview.</strong> This is not public.
          </p>
          <p className="text-(length:--text-small) text-muted">{versionLine(product)}</p>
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
      </section>

      <div className="mt-3 max-w-(--container-text) text-(length:--text-small) text-muted">
        <p>Only saved work is shown. If you have changed something in the editor since, save the draft there and reload this page.</p>
        <p>The button to order, the WhatsApp line and the other pieces at the end do nothing here. Reviews and the save button are left out.</p>
        {locale === "en" ? null : <p>Text with no {languages[locale]} translation yet is shown in English, as on the website.</p>}
      </div>
      {notes.length > 0 ? (
        <Notice tone="warning" title="Before you publish" className="mt-3 max-w-(--container-text)">
          <ul className="grid gap-1">
            {notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </Notice>
      ) : null}

      <section aria-label="The page as visitors would see it" className="mt-4">
        {/* From here down it is the public page: the site's fonts, text size and background, in the chosen language. */}
        <div lang={locale} className={cn(siteFonts, "canvas type-body rounded-(--radius-card) border border-line font-sans")}>
          <ProductView
            product={shown}
            similar={similarPieces(shown, catalogue)}
            locale={locale}
            t={t}
            href={(path) => localePath(locale, path)}
            whatsapp={whatsapp}
            preview
            gallery={framed ? <FramedGallery pictures={pictures} visualizationNote={t.product.visualizationNote} /> : undefined}
          />
        </div>
      </section>
    </>
  );
}

/** Which version the preview shows, and what visitors see meanwhile. */
function versionLine({ draft, status }: StudioProduct): string {
  if (draft) {
    const shown = `This is the draft saved by ${draft.savedBy.name || "someone"} on ${dateTime(new Date(draft.savedAt))}.`;
    if (status === "published") return `${shown} Visitors still see the published version.`;
    if (status === "hidden") return `${shown} The product is hidden, so visitors do not see it.`;
    return `${shown} The product is not published yet, so visitors do not see it.`;
  }
  if (status === "published") return "This is the published version, as visitors see it now.";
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
function FramedGallery({ pictures, visualizationNote }: { pictures: PreviewPicture[]; visualizationNote: string }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4">
      {pictures.length === 0 ? <div className={cn(emptyFrame, "col-span-2 aspect-[4/5] sm:aspect-[5/4]")} /> : null}
      {pictures.map((picture, index) =>
        picture.src ? (
          <div key={index} className={cn("relative overflow-hidden rounded-(--radius-image) border border-line bg-surface", tileShape(index, picture, pictures.length))}>
            <Image
              src={picture.src}
              alt={picture.alt}
              fill
              loading={index === 0 ? "eager" : "lazy"}
              sizes={index === 0 ? "(min-width: 1024px) 55vw, 92vw" : "(min-width: 1024px) 27vw, 45vw"}
              className="object-cover"
            />
          </div>
        ) : (
          <p key={index} className={cn(emptyFrame, tileShape(index, picture, pictures.length))}>
            {picture.alt}
          </p>
        ),
      )}
      {pictures.some((picture) => picture.visualization) ? <p className="type-caption col-span-2">{visualizationNote}</p> : null}
    </div>
  );
}

/** Holds the place of the bar and the page while the product is read. */
function Loading() {
  return (
    <>
      <Skeleton className="h-12 w-full max-w-(--container-form)" />
      <Skeleton className="mt-4 h-[70vh] w-full rounded-(--radius-card)" />
    </>
  );
}
