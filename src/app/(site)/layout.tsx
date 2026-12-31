import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";

/** Public website frame: header, page, footer, on one continuous dark canvas. */
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="canvas flex min-h-full flex-1 flex-col">
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}
