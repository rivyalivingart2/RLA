/** Stand-in shown on pages that are not built yet. Delete once every page has real content. */
export function Placeholder({ title, note }: { title: string; note: string }) {
  return (
    <section className="mx-auto w-full max-w-3xl px-5 py-14 sm:px-8">
      <h1 className="text-5xl">{title}</h1>
      <p className="mt-3 text-muted">{note}</p>
    </section>
  );
}
