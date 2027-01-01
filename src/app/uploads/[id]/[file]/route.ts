import { getDb } from "@/db/client";
import { serveUpload } from "@/features/media/serve";

/** A picture or video that was added in Studio, for visitors. The checks are in `serveUpload`. */
export async function GET(request: Request, { params }: RouteContext<"/uploads/[id]/[file]">) {
  return serveUpload(getDb(), request, await params);
}

/** The same without the file itself. */
export async function HEAD(request: Request, { params }: RouteContext<"/uploads/[id]/[file]">) {
  return serveUpload(getDb(), request, await params);
}
