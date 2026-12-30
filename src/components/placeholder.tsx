/** Stand-in shown on pages that are not built yet. Delete once every page has real content. */
export function Placeholder({ title, note }: { title: string; note: string }) {
  return (
    <section className="mx-auto w-full max-w-3xl px-6 py-16">
      <h1 className="text-3xl font-semibold">{title}</h1>
      <p className="mt-3 text-neutral-600">{note}</p>
    </section>
  );
}
