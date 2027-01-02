import { counted } from "@/components/studio/format";
import { exportHeaders } from "@/features/orders/export-headers";

/* Fetching the order list as a file. The page stays open while it comes, so that a refusal can be said in the window. */

/** What goes into the file. Each date (YYYY-MM-DD) and the status may be empty, for no limit. */
export type FileChoice = { from: string; to: string; status: string; personal: boolean };

const address = "/studio/files/orders-export";

const notArrived = "The file did not arrive. Check your connection and try again. It may stand in the activity log all the same.";
const brokenOff = "The file broke off on the way, so nothing was saved. Download it again.";
const notMade = "The file could not be made just now. Please try again.";

/** A file that came. `rows` is how many orders are in it, `total` how many the choice leaves: more, when only the newest are in the file. Both are 0 when the answer did not say. */
export type OrderFile = { file: Blob; name: string; rows: number; total: number };

/** Asks for the file. Answers the file with its name and its numbers, or a sentence about why there is none. */
export async function fetchOrderFile({ from, to, status, personal }: FileChoice): Promise<({ ok: true } & OrderFile) | { ok: false; error: string }> {
  const form = new FormData();
  for (const [field, value] of Object.entries({ from, to, status })) form.set(field, value);
  if (personal) form.set("personal", "yes");
  let response: Response;
  try {
    response = await fetch(address, { method: "POST", body: form });
  } catch {
    return { ok: false, error: notArrived };
  }
  // A host's own login page would also come as an ordinary answer, so the kind of file is looked at.
  if (response.ok && response.headers.get("content-type")?.startsWith("text/csv")) {
    try {
      const name = /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1] ?? "rivya-orders.csv";
      const [rows, total] = [exportHeaders.rows, exportHeaders.total].map((header) => Number(response.headers.get(header)) || 0);
      return { ok: true, file: await response.blob(), name, rows, total };
    } catch {
      return { ok: false, error: brokenOff };
    }
  }
  const said: unknown = await response.json().catch(() => null);
  const error = typeof said === "object" && said !== null && "error" in said ? said.error : undefined;
  return { ok: false, error: typeof error === "string" ? error : notMade };
}

/** What the window says once the file is there. It goes by what is in the file, and never passes a file that was cut for a whole one. */
export function onItsWay({ rows, total }: Pick<OrderFile, "rows" | "total">): string {
  const cut = total > rows;
  const what = rows === 0 ? "The file" : cut ? `The file with the newest ${rows.toLocaleString("en-IN")} of ${total.toLocaleString("en-IN")} orders` : `The file with ${counted(rows, "order", "orders")}`;
  return `${what} is on its way to your downloads.${cut ? " The older ones are not in it: choose a shorter time to get them." : ""}`;
}

/** Hands a file to the browser's downloads. */
export function saveFile(file: Blob, name: string): void {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  // Some browsers read the file a moment after the press.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
