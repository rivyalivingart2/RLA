import Link from "next/link";
import { noticeLink } from "@/components/studio/notice-link";
import { Notice } from "@/components/ui/notice";

/** For the screen of what stands in a section of the home page, while the owner has hidden that whole section. */
export function HiddenOnHome() {
  return (
    <Notice tone="info" title="This section is hidden on the home page, so visitors see none of this there." className="mb-6 p-3">
      <Link href="/studio/pages/home" className={noticeLink}>
        Open the sections of the home page
      </Link>
    </Notice>
  );
}
