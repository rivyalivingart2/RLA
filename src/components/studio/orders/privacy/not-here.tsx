import Link from "next/link";

const screens = [
  { label: "Reviews", href: "/studio/reviews" },
  { label: "Creations", href: "/studio/creations" },
  { label: "Testimonials", href: "/studio/testimonials" },
];

/** What a deletion of orders does not reach, under both parts of the page: most orders are deleted because they are due, not because a customer asked. */
export function NotDeletedHere() {
  return (
    <section aria-labelledby="not-deleted-here" className="mt-10">
      <h2 id="not-deleted-here" className="type-studio-heading">
        What is not deleted here
      </h2>
      <div className="type-caption mt-2 flex flex-col gap-1">
        <p>Studio cannot reach your WhatsApp chats, printed order cards and order lists you downloaded. Delete those yourself.</p>
        <p>
          A customer&apos;s reviews, creations and testimonials are deleted on their own screens:{" "}
          {screens.map(({ label, href }, index) => (
            <span key={href}>
              {index > 0 ? ", " : null}
              <Link href={href} className="py-3.5 text-accent-strong underline decoration-line-strong underline-offset-4 hover:decoration-current">
                {label}
              </Link>
            </span>
          ))}
          .
        </p>
      </div>
    </section>
  );
}
