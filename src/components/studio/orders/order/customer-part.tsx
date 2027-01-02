"use client";

import { MessageCircle, Phone } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { completeAddressAction } from "@/features/orders/studio-actions";
import { cn } from "@/lib/utils";
import { phoneWords } from "../list/words";
import { FormWindow } from "./form-window";
import { Part } from "./part";
import { textButton } from "./text-button";

type CustomerPartProps = {
  orderCode: string;
  name: string;
  /** Digits only, with the country's number in front. */
  phone: string;
  email: string | null;
  address: string[];
  /** True for the owner while the order has no address: it can be filled in once. */
  mayComplete: boolean;
};

/** Who ordered, and the two ways to reach them. */
export function CustomerPart({ orderCode, name, phone, email, address, mayComplete }: CustomerPartProps) {
  return (
    <Part title="Customer">
      {(onDone) => (
        <>
          <p className="mt-1 font-semibold wrap-anywhere">{name}</p>
          <p className="text-muted wrap-anywhere">
            {phoneWords(phone)}
            {email ? `, ${email}` : ""}
          </p>
          {address.length > 0 ? (
            <address className="whitespace-pre-line text-muted not-italic wrap-anywhere">{address.join("\n")}</address>
          ) : (
            <p className="flex flex-wrap items-center gap-x-3 text-muted">
              No address yet.
              {mayComplete ? <AddressWindow orderCode={orderCode} onDone={onDone} /> : null}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <a href={`https://wa.me/${phone}`} target="_blank" rel="noopener noreferrer" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "min-h-11")}>
              <MessageCircle aria-hidden="true" /> Open WhatsApp chat
            </a>
            <a href={`tel:+${phone}`} className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "min-h-11")}>
              <Phone aria-hidden="true" /> Call
            </a>
          </div>
        </>
      )}
    </Part>
  );
}

const addressFields = [
  { name: "addressLine1", label: "Address", max: 200, wide: true, optional: false },
  { name: "addressLine2", label: "Area or landmark", max: 200, wide: true, optional: true },
  { name: "city", label: "City", max: 80, wide: false, optional: false },
  { name: "state", label: "State", max: 80, wide: false, optional: false },
  { name: "pincode", label: "PIN code", max: 6, wide: false, optional: false },
] as const;

/** Fills in the address of an order that was added by hand without one. */
function AddressWindow({ orderCode, onDone }: { orderCode: string; onDone: (text: string) => void }) {
  return (
    <FormWindow
      trigger={
        <button type="button" className={textButton}>
          Complete the address
        </button>
      }
      title="Complete the address"
      description="It can be filled in once. Read it back to the customer before you save it."
      orderCode={orderCode}
      action={completeAddressAction}
      submit="Save the address"
      onDone={onDone}
    >
      {({ problems }) => (
        <div className="grid gap-4 sm:grid-cols-2">
          {addressFields.map(({ name, label, max, wide, optional }) => (
            <Field key={name} label={label} error={problems[name]} required={!optional} optionalText="optional" className={wide ? "sm:col-span-2" : undefined}>
              <Input name={name} maxLength={max} autoComplete="off" inputMode={name === "pincode" ? "numeric" : undefined} />
            </Field>
          ))}
        </div>
      )}
    </FormWindow>
  );
}
