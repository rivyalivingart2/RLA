import { getDb } from "@/db/client";
import { reviewPhotoFile } from "@/features/reviews/studio";
import { getCurrentStaff } from "@/lib/auth/session";

const gone = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "private, no-store" } });

/**
 * A private photo, for logged-in staff who may see it. The session is checked here as in every
 * Studio page; anyone else gets "Not found", never a hint that the photo exists.
 */
export async function GET(_request: Request, { params }: RouteContext<"/studio/files/review/[reviewId]">) {
  const staff = await getCurrentStaff();
  if (!staff || staff.role !== "owner") return gone();
  const { reviewId } = await params;
  const file = await reviewPhotoFile(getDb(), reviewId);
  if (!file) return gone();
  return new Response(new Uint8Array(file.data), {
    headers: { "Content-Type": file.contentType, "Content-Length": String(file.data.length), "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline" },
  });
}
