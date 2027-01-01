"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useWindow } from "./use-window";

type LeaveGuardProps = {
  /** True while the page holds changes that are not saved. */
  active: boolean;
  /** The part of the page whose forms save its work. Sending one of those is no leaving, so they are let through. */
  own?: RefObject<HTMLElement | null>;
  /** The question, what would be lost, and the button that leaves. Left out, they speak of changes that are not saved. */
  title?: string;
  text?: string;
  leaveLabel?: string;
  /** Done when the person chooses to leave, before the other page opens: for work that would otherwise wait out of sight. */
  onLeave?: () => void;
  /** True where the part of the address after the question mark only changes what the page lists. A link to the same page is then no leaving. */
  samePage?: boolean;
};

/**
 * Stands between unsaved changes and the ways out of the page.
 *
 * - Closing the tab, reloading or typing another address: the browser's own
 *   warning.
 * - A link to another page of this site, such as a Studio menu item: a
 *   question, "Leave without saving?" unless the page gives its own.
 * - A form that is not part of the page's own work, such as the Log out
 *   button: the same question. One marked `method="dialog"`, as in a small
 *   window that only asks for something the page needs, sends nothing and is
 *   let through.
 *
 * The browser's Back and Forward buttons cannot be stopped. Links that open a
 * new tab are let through: they leave nothing behind.
 */
export function LeaveGuard({
  active,
  own,
  title = "Leave without saving?",
  text = "This page has changes that are not saved. Save them first if you want to keep them.",
  leaveLabel = "Leave without saving",
  onLeave,
  samePage = false,
}: LeaveGuardProps) {
  const router = useRouter();
  // The question is gone when the person comes back to the page they chose to leave.
  const [asking, setAsking, life] = useWindow();
  /** What the person was about to do, to carry on with if they choose to leave. */
  const leave = useRef<(() => void) | null>(null);
  /** What they pressed, which gets keyboard focus back if they stay. */
  const pressed = useRef<HTMLElement | null>(null);
  /** Lets the form through that the person has just chosen to send. */
  const letThrough = useRef(false);
  const stay = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!active) return;

    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Older browsers show their warning only when this is set.
      event.returnValue = "";
    };

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(link instanceof HTMLAnchorElement) || link.hasAttribute("download")) return;
      // A link in a text that is being written: a press puts the cursor in it and opens nothing.
      if (link.isContentEditable) return;
      if (link.target && link.target !== "_self") return;
      const to = new URL(link.href, window.location.href);
      // Another site is the browser's warning to give. The same page is no leaving at all.
      if (to.origin !== window.location.origin) return;
      if (to.pathname === window.location.pathname && (samePage || to.search === window.location.search)) return;
      event.preventDefault();
      pressed.current = link;
      leave.current = () => router.push(`${to.pathname}${to.search}${to.hash}`);
      setAsking(true);
    };

    const onSubmit = (event: SubmitEvent) => {
      if (letThrough.current) {
        letThrough.current = false;
        return;
      }
      const form = event.target;
      if (event.defaultPrevented || !(form instanceof HTMLFormElement) || form.method === "dialog" || own?.current?.contains(form)) return;
      const submitter = event.submitter instanceof HTMLElement ? event.submitter : null;
      event.preventDefault();
      pressed.current = submitter;
      leave.current = () => {
        letThrough.current = true;
        form.requestSubmit(submitter);
      };
      setAsking(true);
    };

    window.addEventListener("beforeunload", warn);
    // In the capture phase, so the link's own handling sees that the press was stopped.
    window.addEventListener("click", onClick, true);
    window.addEventListener("submit", onSubmit, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("submit", onSubmit, true);
    };
  }, [active, own, router, samePage, setAsking]);

  return (
    <Dialog key={life} open={asking} onOpenChange={setAsking}>
      <DialogContent
        role="alertdialog"
        title={title}
        description={text}
        closeLabel="Close"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          stay.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          pressed.current?.focus();
        }}
      >
        <div className="flex flex-wrap gap-3 max-sm:*:grow">
          <Button ref={stay} variant="outline" size="sm" className="min-h-11" onClick={() => setAsking(false)}>
            Stay on this page
          </Button>
          <Button
            variant="danger"
            size="sm"
            className="min-h-11"
            onClick={() => {
              const go = leave.current;
              leave.current = null;
              setAsking(false);
              onLeave?.();
              go?.();
            }}
          >
            {leaveLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
