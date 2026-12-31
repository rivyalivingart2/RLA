/** Stand-in shown on Studio screens that are not built yet (phase 4). Delete once each has its real content. */
export function Placeholder({ title, note }: { title: string; note: string }) {
  return (
    <section className="mx-auto w-full max-w-3xl px-5 py-14 sm:px-8">
      <h1>{title}</h1>
      <p className="mt-3 text-muted">{note}</p>
    </section>
  );
}
