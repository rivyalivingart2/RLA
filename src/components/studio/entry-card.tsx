import type { ReactNode } from "react";

/** The centred card of the pages for getting in: login, first-time setup, setting a password. */
export function EntryCard({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <main className="grid min-h-screen place-items-center px-4 py-10">
      <section className="card w-full max-w-(--container-form) p-6 sm:p-8">
        <p className="text-(length:--text-small) text-muted">Rivya Living Art Studio</p>
        <h1 className="type-h3 mt-1">{title}</h1>
        {note ? <p className="mt-2 text-(length:--text-small) text-muted">{note}</p> : null}
        <div className="mt-6">{children}</div>
      </section>
    </main>
  );
}
