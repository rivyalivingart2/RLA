import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { getText } from "@/i18n/server";

/** Shown for any public address that does not exist, in the visitor's language. */
export default async function NotFound() {
  const { t, href } = await getText();
  return (
    <section className="section glow-emerald">
      <div className="wrap wrap-text">
        <h1>{t.notFound.title}</h1>
        <p className="type-lead mt-4 text-muted">{t.notFound.body}</p>
        <div className="mt-8 flex flex-wrap gap-4">
          <Link href={href("/")} className={buttonVariants()}>
            {t.notFound.home}
          </Link>
          <Link href={href("/shop")} className={buttonVariants({ variant: "outline" })}>
            {t.notFound.shop}
          </Link>
        </div>
      </div>
    </section>
  );
}
