import type { Metadata } from "next";
import { Suspense } from "react";
import { HomeView } from "@/components/site/home/home-view";
import { counted } from "@/components/studio/format";
import { GoToSection } from "@/components/studio/home/go-to-section";
import { WaitingSection } from "@/components/studio/home/waiting-section";
import { previewLocale, PreviewFrame, PreviewSkeleton } from "@/components/studio/preview-frame";
import { unpublishedChanges } from "@/components/studio/status";
import { Notice, StatusLabel } from "@/components/ui/notice";
import { getDb } from "@/db/client";
import { getLatestPosts } from "@/features/content/queries";
import { getCreations } from "@/features/creations/queries";
import { getNewArrivals } from "@/features/home/queries";
import { listHomeSections, previewHomeSections, type StudioHomeSection } from "@/features/home/studio";
import { getInstagramPosts } from "@/features/instagram/queries";
import { getCollectionDescriptions, getProducts } from "@/features/products/queries";
import { getContactDetails } from "@/features/settings/queries";
import { getTestimonials } from "@/features/testimonials/queries";
import { localePath } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { requireStaff } from "@/lib/auth/session";

type Props = PageProps<"/studio/pages/home/preview">;

export const metadata: Metadata = { title: "Home page preview" };

/**
 * The home page as visitors would see it with every saved draft published,
 * the hidden sections included. It is never public: only signed-in staff
 * reach it. `?lang=hi` or `?lang=gu` shows it in that language. It is outside
 * the Studio menu, so the page has the whole width of the window.
 */
export default function HomePreviewPage(props: Props) {
  return (
    <Suspense fallback={<PreviewSkeleton />}>
      <Preview {...props} />
    </Suspense>
  );
}

/** Reads the drafts and draws the page with them. Signed-in staff only. */
async function Preview({ searchParams }: Props) {
  const staff = await requireStaff();
  const locale = previewLocale((await searchParams).lang);

  const db = getDb();
  const [list, sections, products, described, arrivals, posts, creations, testimonials, instagramPosts, contact] = await Promise.all([
    listHomeSections(db, staff),
    previewHomeSections(db, staff, locale),
    getProducts(locale),
    getCollectionDescriptions(locale),
    getNewArrivals(locale),
    getLatestPosts(),
    getCreations(locale),
    getTestimonials(locale),
    getInstagramPosts(),
    getContactDetails(),
  ]);
  const unseen = list.flatMap((section) => {
    const why = reasonOf(section);
    return why ? [{ ...section, why }] : [];
  });
  const drafts = list.filter((section) => section.hasDraft).length;
  const href = (path: string) => localePath(locale, path);

  return (
    <PreviewFrame
      title="Preview of the home page"
      address="/studio/pages/home/preview"
      back={{ label: "Back to the sections", href: "/studio/pages/home" }}
      locale={locale}
      line={
        drafts > 0
          ? `Every saved draft is shown together: ${counted(drafts, "section has", "sections have")} changes that are not published.`
          : "No section has a saved draft, so the words and pictures are those visitors see now."
      }
      notice={
        unseen.length > 0 ? (
          <Notice tone="info" title="What visitors do not see yet" className="mt-1">
            <ul>
              {unseen.map((section) => (
                // The room belongs to the line and the link reaches into it, so a reason of several lines keeps even lines.
                <li key={section.key} className="py-3">
                  <a href={`#section-${section.key}`} className="py-3 font-semibold underline decoration-line-strong underline-offset-4 hover:text-accent-strong hover:decoration-current">
                    {section.name}
                  </a>
                  : {section.why}
                </li>
              ))}
            </ul>
          </Notice>
        ) : null
      }
      leftOut="The site's announcement, menu and footer are left out. Links and buttons open the website in a new tab."
    >
      <HomeView
        sections={sections}
        products={products}
        described={described}
        arrivals={arrivals}
        posts={posts}
        creations={creations}
        testimonials={testimonials}
        instagram={{ posts: instagramPosts, page: contact.instagram }}
        locale={locale}
        t={getDictionary(locale)}
        href={href}
        above={({ key }) => <SectionNote section={list.find((section) => section.key === key)} id={`section-${key}`} />}
        waiting={(section) => <WaitingSection section={section} href={href} />}
      />
      <GoToSection />
    </PreviewFrame>
  );
}

/** Why visitors see a section otherwise than here, or not at all. Undefined when they see it as it is. */
function reasonOf({ visible, hasDraft, draftBy, waitsFor }: StudioHomeSection): string | undefined {
  const draft = hasDraft ? `There are changes saved${draftBy ? ` by ${draftBy}` : ""} that are not published.` : undefined;
  const why = [visible ? waitsFor : "It is hidden.", draft].filter(Boolean);
  return why.length > 0 ? why.join(" ") : undefined;
}

/** Stands above a section of the page: the place the links above jump to and, where visitors see something else, a line that says so. */
function SectionNote({ section, id }: { section?: StudioHomeSection; id: string }) {
  const why = section && reasonOf(section);
  if (!why) return <div id={id} />;
  return (
    <div id={id} lang="en" className="wrap type-studio-body flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
      <span className="font-semibold">{section.name}</span>
      {section.visible ? null : <StatusLabel tone="neutral">Hidden</StatusLabel>}
      {section.hasDraft ? <StatusLabel tone={unpublishedChanges.tone}>{unpublishedChanges.label}</StatusLabel> : null}
      {section.visible && section.waitsFor ? <span className="text-(length:--text-small) text-muted">Not on the page yet. {section.waitsFor}</span> : null}
    </div>
  );
}
