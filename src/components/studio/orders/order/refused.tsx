import { LoginLink } from "@/components/studio/login-link";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { loginEnded } from "@/lib/auth/constants";

/** True of a sentence that sends the person to a fresh page. */
const asksToReload = (text: string) => /\breload the page\b/i.test(text);

/** Loads the page again, for the sentences that ask for it. */
export function ReloadButton() {
  return (
    <Button variant="outline" size="sm" className="min-h-11" onClick={() => window.location.reload()}>
      Reload the page
    </Button>
  );
}

/** What the server said when it did not make a change, above the buttons of a window: with the way to the login or to a fresh page where the sentence speaks of one. */
export function Refused({ error }: { error: string }) {
  return (
    <Notice tone="error" title={error} className="p-3">
      {error === loginEnded ? <LoginLink /> : asksToReload(error) ? <ReloadButton /> : null}
    </Notice>
  );
}
