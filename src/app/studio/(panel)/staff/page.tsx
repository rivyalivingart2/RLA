import type { Metadata } from "next";
import { ActionForm } from "@/components/studio/action-form";
import { dateTime } from "@/components/studio/format";
import { StudioHeading } from "@/components/studio/studio-shell";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { StatusLabel } from "@/components/ui/notice";
import { getDb } from "@/db/client";
import { changeAccessAction, inviteAction, resetLinkAction } from "@/features/staff/actions";
import { listStaff } from "@/features/staff/store";
import { requireOwner } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Staff" };

/** Who can log in to Studio. Only the owner sees this page. */
export default async function StudioStaffPage() {
  const owner = await requireOwner();
  const people = await listStaff(getDb());
  return (
    <>
      <StudioHeading title="Staff" note="Staff see only the orders assigned to them and cannot publish. Changing someone's access signs them out everywhere." />
      <ul>
        {people.map((person) => (
          <li key={person.id} className="flex flex-wrap items-center justify-between gap-4 border-b border-line py-4">
            <div className="min-w-0">
              <p>
                {person.name} {person.id === owner.id ? <span className="text-muted">(you)</span> : null}
              </p>
              <p className="text-(length:--text-small) text-muted">
                {person.login}, {person.role}, {person.lastLoginAt ? `last login ${dateTime(person.lastLoginAt)}` : "never logged in"}
              </p>
              {person.active ? null : <StatusLabel tone="neutral">Switched off</StatusLabel>}
            </div>
            <div className="flex flex-wrap gap-2">
              <ActionForm action={resetLinkAction} submit="Password link" variant="outline" size="sm">
                <input type="hidden" name="staffId" value={person.id} />
              </ActionForm>
              {person.id === owner.id ? null : (
                <>
                  <ActionForm
                    action={changeAccessAction}
                    submit={person.role === "owner" ? "Make staff" : "Make owner"}
                    variant="outline"
                    size="sm"
                    confirm={
                      person.role === "owner"
                        ? undefined
                        : { title: `Make ${person.name} an owner?`, text: "Owners can publish, see every order and manage staff. You can make them staff again at any time.", confirm: "Make them an owner", cancel: "Keep them as staff" }
                    }
                  >
                    <input type="hidden" name="staffId" value={person.id} />
                    <input type="hidden" name="role" value={person.role === "owner" ? "staff" : "owner"} />
                  </ActionForm>
                  <ActionForm action={changeAccessAction} submit={person.active ? "Switch off" : "Switch on"} variant="outline" size="sm">
                    <input type="hidden" name="staffId" value={person.id} />
                    <input type="hidden" name="active" value={person.active ? "no" : "yes"} />
                  </ActionForm>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>

      <section aria-labelledby="invite" className="card mt-10 max-w-(--container-form) p-5">
        <h2 id="invite" className="type-studio-heading">
          Add a staff member
        </h2>
        <p className="mt-1 text-(length:--text-small) text-muted">This makes a link. Send it to them yourself, on WhatsApp for example. They choose their own password, and the link works once, for 30 minutes.</p>
        <ActionForm action={inviteAction} submit="Make the link" variant="outline" className="mt-4 flex flex-col gap-4">
          <Field label="Their name" required>
            <Input name="name" maxLength={80} />
          </Field>
          <Field label="Their login name" hint="Their email address is a good choice." required>
            <Input name="login" autoCapitalize="none" spellCheck={false} maxLength={120} />
          </Field>
        </ActionForm>
      </section>
    </>
  );
}
