import { AnnouncementBar } from "@/components/site/announcement-bar";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { WhatsAppButton } from "@/components/site/whatsapp-button";
import { getAnnouncement } from "@/features/settings/queries";
import { getText } from "@/i18n/server";

/** Public website frame: the announcement when there is one, header, page, footer, on one continuous dark canvas. */
export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const { locale, t } = await getText();
  const announcement = await getAnnouncement(locale);
  return (
    <div className="canvas flex min-h-full flex-1 flex-col">
      <a
        href="#content"
        className="type-nav sr-only rounded-(--radius-button) bg-button text-button-text focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-(--z-toast) focus:flex focus:min-h-12 focus:items-center focus:px-5"
      >
        {t.nav.skipToContent}
      </a>
      {announcement ? <AnnouncementBar announcement={announcement} label={t.site.announcement} /> : null}
      <SiteHeader />
      <main id="content" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
      <SiteFooter />
      <WhatsAppButton />
    </div>
  );
}
