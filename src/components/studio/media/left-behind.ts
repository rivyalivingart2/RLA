/*
 * Uploads that were started in this browser and never finished, because the
 * tab was closed or the phone ended the page. Each takes up room and one of
 * the few places a person has, and nobody can see it any more. So their ids
 * are kept in this browser with the person they belong to, and that person's
 * next visit takes them back.
 *
 * A page that is still open holds a lock with a name of its own, which the
 * browser lets go when the page ends: that is how the uploads of another open
 * tab are told from those left behind. Where a browser has no locks or no
 * storage nothing is taken back here, and the server tidies up after a day.
 */
const shelf = "studio.media.uploads";
const lockOf = (page: string) => `${shelf}.${page}`;

type Entry = { id: string; staffId: string; page: string };

/** This page's own name, from the first upload until it is closed or loaded again. */
let page: string | undefined;

function read(): Entry[] {
  try {
    const kept: unknown = JSON.parse(window.localStorage.getItem(shelf) ?? "[]");
    return Array.isArray(kept) ? kept.filter((entry): entry is Entry => [entry?.id, entry?.staffId, entry?.page].every((part) => typeof part === "string")) : [];
  } catch {
    return [];
  }
}
function write(entries: Entry[]): void {
  try {
    if (entries.length > 0) window.localStorage.setItem(shelf, JSON.stringify(entries));
    else window.localStorage.removeItem(shelf);
  } catch {
    // Storage is switched off in this browser.
  }
}

/** Notes an upload that this person has started. */
export function noteUpload(id: string, staffId: string): void {
  if (!navigator.locks) return;
  if (!page) {
    page = Math.random().toString(36).slice(2);
    // Held until the page ends: the promise is never kept.
    void navigator.locks.request(lockOf(page), () => new Promise(() => {})).catch(() => undefined);
  }
  write([...read(), { id, staffId, page }]);
}

/** Notes that this page knows nothing of the upload any more. Should taking it back fail, the next visit does it, also while this page is still open. */
export function letGo(id: string): void {
  write(read().map((entry) => (entry.id === id ? { ...entry, page: "" } : entry)));
}

/** Takes an upload off the list again: it is in the library, or it was taken back. */
export function dropUpload(id: string): void {
  write(read().filter((entry) => entry.id !== id));
}

/** This person's uploads that no open page knows of any more. Somebody else's stay noted: only they can take them back. */
export async function leftBehind(staffId: string): Promise<string[]> {
  if (!navigator.locks || read().length === 0) return [];
  const { held = [], pending = [] } = await navigator.locks.query();
  const open = new Set([...held, ...pending].map((lock) => lock.name));
  return read().flatMap((entry) => (entry.staffId !== staffId || open.has(lockOf(entry.page)) ? [] : [entry.id]));
}
