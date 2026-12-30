import { siteConfig } from "@/lib/site-config";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-neutral-200">
      <div className="mx-auto w-full max-w-6xl px-6 py-6 text-sm text-neutral-600">{siteConfig.name}</div>
    </footer>
  );
}
