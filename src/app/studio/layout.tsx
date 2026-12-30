import type { Metadata } from "next";

/** Studio is private: keep it out of search engines. */
export const metadata: Metadata = {
  title: { default: "Studio", template: "%s | Studio" },
  robots: { index: false, follow: false },
};

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return children;
}
