"use client";

import Link from "next/link";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { reasonLength } from "@/features/orders/status";
import { liftHoldAction, setHoldAction } from "@/features/orders/studio-actions";
import { FormWindow } from "./form-window";
import { Part } from "./part";
import { textButton } from "./text-button";

const kept = "It is kept in the history of the order. Only Studio sees it.";

/** How long the order's data is kept, and the hold that keeps it longer. Only for the owner. It says nothing beside the order's status: there "on hold" would read as if the work had stopped. */
export function KeepingPart({ orderCode, holdReason, text }: { orderCode: string; holdReason: string | null; /** When its data may be deleted, in a sentence. */ text: string }) {
  return (
    <Part title="Keeping and deleting">
      {(onDone) => (
        <>
          {holdReason === null ? (
            <p className="mt-1 text-muted">{text}</p>
          ) : (
            <p className="mt-1">
              <span className="text-warning">On hold: nothing of it is deleted.</span> <span className="text-muted wrap-anywhere">Reason: {holdReason}</span>
            </p>
          )}
          <div className="flex flex-wrap gap-x-6">
            {holdReason === null ? (
              <FormWindow
                key="hold"
                trigger={
                  <button type="button" className={textButton}>
                    Put on hold
                  </button>
                }
                title="Why must this order's data be kept?"
                description="Nothing of it can be deleted until you lift the hold. The work on the order goes on as before."
                orderCode={orderCode}
                action={setHoldAction}
                submit="Put on hold"
                onDone={onDone}
              >
                {({ problems }) => (
                  <Field label="Reason" hint={`For example a complaint, a repair, or a legal question. ${kept}`} error={problems.reason} required>
                    <Textarea name="reason" rows={2} maxLength={reasonLength.max} />
                  </Field>
                )}
              </FormWindow>
            ) : (
              <FormWindow
                key="lift"
                trigger={
                  <button type="button" className={textButton}>
                    Lift the hold
                  </button>
                }
                title="Lift the hold?"
                description="The order's data is then deleted by the usual rules again, when you choose to."
                orderCode={orderCode}
                action={liftHoldAction}
                submit="Lift the hold"
                onDone={onDone}
              >
                {({ problems }) => (
                  <>
                    <input type="hidden" name="seen" value={holdReason} />
                    <Field label="Reason" hint={kept} error={problems.reason} required>
                      <Textarea name="reason" rows={2} maxLength={reasonLength.max} />
                    </Field>
                  </>
                )}
              </FormWindow>
            )}
            <Link href={`/studio/orders/privacy?order=${orderCode}`} className={textButton}>
              Look at this customer&rsquo;s data
            </Link>
          </div>
        </>
      )}
    </Part>
  );
}
