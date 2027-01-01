import { z } from "zod";
import type { Db } from "@/db/client";
import type { Staff } from "@/features/staff/store";
import { uploadLimits, uploadProblems } from "./rules";
import { addPart } from "./upload";

const answer = (status: number, body: { ok: true } | { ok: false; error: string }) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const refused = (status: number, error: string) => answer(status, { ok: false, error });

/**
 * True when the request was sent by a page of this site. Next.js checks this
 * for server actions but not for a route handler. Every browser names the
 * page's site in `Origin` when it sends something; a request without it, or
 * from elsewhere, is refused.
 */
function fromThisSite(request: Request): boolean {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin") return false;
  const origin = request.headers.get("origin");
  // Behind a host's own front server the address the visitor used is in X-Forwarded-Host.
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host"))?.split(",")[0].trim().toLowerCase();
  return Boolean(host) && URL.canParse(origin ?? "") && new URL(origin!).host === host;
}

/** Reads a request's body, but never more than `most` bytes of it, whatever its Content-Length says. Nothing when it is longer. */
async function readBody(request: Request, most: number): Promise<Buffer | undefined> {
  const reader = request.body?.getReader();
  const pieces: Uint8Array[] = [];
  let length = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > most) {
      await reader.cancel();
      return undefined;
    }
    pieces.push(value);
  }
  return Buffer.concat(pieces, length);
}

const placeSchema = z.object({ uploadId: z.uuid(), position: z.string().regex(/^\d{1,4}$/).transform(Number) });

/**
 * Takes in one part of an upload: the raw bytes are the body. Only the person
 * who started the upload may send its parts. Answers 200, or a status and a
 * sentence: 403 from another site, 404 for an upload or a part that is not
 * expected, 413 for too many bytes, 400 when it is not as long as it has to be.
 */
export async function receivePart(db: Db, staff: Staff, request: Request, params: { uploadId: string; position: string }): Promise<Response> {
  if (!fromThisSite(request)) return refused(403, "This did not come from Studio.");
  const place = placeSchema.safeParse(params);
  if (!place.success) return refused(404, uploadProblems.unknown);
  let data: Buffer | undefined;
  try {
    data = await readBody(request, uploadLimits.chunkBytes);
  } catch {
    // The connection was lost half-way.
    return refused(400, uploadProblems.missing);
  }
  if (!data) return refused(413, "This part of the file is larger than it should be.");
  const result = await addPart(db, staff, place.data.uploadId, place.data.position, data);
  if (result === "size") return refused(400, uploadProblems.missing);
  return result === "ok" ? answer(200, { ok: true }) : refused(404, uploadProblems.unknown);
}
