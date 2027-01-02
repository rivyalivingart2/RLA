"use client";

import { LoaderCircle } from "lucide-react";
import { useEffect, useState, useTransition, type FormEvent } from "react";
import { counted } from "@/components/studio/format";
import { LoginLink } from "@/components/studio/login-link";
import { sentElsewhere } from "@/components/studio/sent-elsewhere";
import { useWindow } from "@/components/studio/use-window";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/choice";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import type { OrderStatus } from "@/db/schema";
import { orderStatusDisplay } from "@/features/orders/status";
import { exportCountAction } from "@/features/orders/studio-actions";
import { loginEnded } from "@/lib/auth/constants";
import { cn } from "@/lib/utils";
import { fetchOrderFile, saveFile } from "./order-file";

type Filter = { from: string; to: string; status: string };
type Count = Awaited<ReturnType<typeof exportCountAction>>;

/** The button "Export" of the order list, and the window behind it. Draw it for the owner only. `status` is the status the list shows just now; the window starts with it. */
export function ExportOrders({ status = "" }: { status?: OrderStatus | "open" | "" }) {
  const [open, setOpen, life] = useWindow();
  return (
    <Dialog key={life} open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="min-h-11">
          Export
        </Button>
      </DialogTrigger>
      <DialogContent title="Export orders" description="A file for Excel or Google Sheets, one line for each order." closeLabel="Close">
        {/* Made anew at every opening, so the tick for personal details is off again. */}
        <ExportForm status={status} onClose={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

async function count(filter: Filter): Promise<Count> {
  try {
    return await exportCountAction(filter);
  } catch (error) {
    return { ok: false, error: sentElsewhere(error) ? "" : "The orders could not be counted. Check your connection and try again." };
  }
}

function ExportForm({ status, onClose }: { status: string; onClose: () => void }) {
  const [filter, setFilter] = useState<Filter>({ from: "", to: "", status });
  const [personal, setPersonal] = useState(false);
  /** Null while it is being counted. */
  const [fits, setFits] = useState<Count | null>(null);
  const [answer, setAnswer] = useState<{ done?: string; error?: string }>({});
  const [fetching, startFetching] = useTransition();

  useEffect(() => {
    let wanted = true;
    // A date is typed number by number. Only what stands still for a moment is counted.
    const wait = setTimeout(async () => {
      const answered = await count(filter);
      if (wanted) setFits(answered);
    }, 300);
    return () => {
      wanted = false;
      clearTimeout(wait);
    };
  }, [filter]);

  const change = (part: Partial<Filter>) => {
    setFilter({ ...filter, ...part });
    setFits(null);
    setAnswer({});
  };
  const wrongWay = filter.from !== "" && filter.to !== "" && filter.from > filter.to;
  const off = wrongWay || (fits?.ok === true && fits.total === 0);

  const download = (event: FormEvent) => {
    event.preventDefault();
    if (fetching || off) return;
    startFetching(async () => {
      setAnswer({});
      const result = await fetchOrderFile({ ...filter, personal });
      if (!result.ok) return setAnswer({ error: result.error });
      saveFile(result.file, result.name);
      const what = !fits?.ok ? "The file" : fits.total > fits.most ? `The file with the newest ${fits.most.toLocaleString("en-IN")} orders` : `The file with ${counted(fits.total, "order", "orders")}`;
      setAnswer({ done: `${what} is on its way to your downloads.` });
    });
  };

  return (
    // `LeaveGuard` knows by the method that sending this is no leaving.
    <form method="dialog" noValidate onSubmit={download} className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Ordered from" className="min-w-0">
          <Input type="date" value={filter.from} onChange={(event) => change({ from: event.target.value })} className="min-w-0 max-sm:px-3" />
        </Field>
        <Field label="Ordered until" className="min-w-0">
          <Input type="date" value={filter.to} onChange={(event) => change({ to: event.target.value })} className="min-w-0 max-sm:px-3" />
        </Field>
      </div>
      <Field label="Status">
        <Select value={filter.status} onChange={(event) => change({ status: event.target.value })}>
          <option value="">Every status</option>
          <option value="open">Open (not delivered or cancelled)</option>
          {Object.entries(orderStatusDisplay).map(([value, { label }]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </Field>
      <div>
        <Checkbox checked={personal} onChange={(event) => setPersonal(event.target.checked)}>
          With names, phones and addresses
          <span className="type-caption block">Without this tick the file also leaves out email addresses and everything customers wrote: their answers and notes.</span>
        </Checkbox>
        {personal ? <p className="text-(length:--text-small) text-warning">The file then holds your customers&apos; private details. Delete it when you no longer need it: deleting a customer&apos;s data in Studio does not reach it.</p> : null}
      </div>

      <div role="status" className="min-h-5 text-(length:--text-small)">
        {wrongWay ? <p className="text-error">The first date must not be after the last one.</p> : <FitsLine fits={fits} onAgain={() => change({})} />}
      </div>
      {answer.error ? <Notice tone="error" title={answer.error}>{answer.error === loginEnded ? <LoginLink /> : null}</Notice> : null}
      {answer.done ? <Notice tone="success" title={answer.done} /> : null}

      <div>
        <div className="flex flex-wrap gap-3 max-sm:*:grow">
          <Button variant="outline" size="sm" className="min-h-11" onClick={onClose}>
            Close
          </Button>
          <Button type="submit" size="sm" className="min-h-11" aria-disabled={fetching || off || undefined} aria-busy={fetching || undefined}>
            {fetching ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
            {fetching ? "Making the file…" : "Download the file"}
          </Button>
        </div>
        <p className="type-caption mt-3">Every download is noted in the activity log.</p>
      </div>
    </form>
  );
}

/** How many orders the choice leaves, or why that is not known. */
function FitsLine({ fits, onAgain }: { fits: Count | null; onAgain: () => void }) {
  if (!fits) return <p className="text-muted">Counting the orders…</p>;
  if (!fits.ok) {
    if (!fits.error) return null;
    return (
      <div className="text-error">
        <p>{fits.error}</p>
        {fits.error === loginEnded ? <LoginLink /> : null}
        <Button variant="ghost" size="sm" className="-ml-4 min-h-11" onClick={onAgain}>
          Count again
        </Button>
      </div>
    );
  }
  const cut = fits.total > fits.most;
  return (
    <p className={cn(cut && "text-warning")}>
      {fits.total === 0
        ? "No order fits. Choose other dates, or another status."
        : cut
          ? `${fits.total.toLocaleString("en-IN")} orders fit. The file takes the newest ${fits.most.toLocaleString("en-IN")}. Choose a shorter time to get the rest.`
          : `${counted(fits.total, "order", "orders")}.`}
    </p>
  );
}
