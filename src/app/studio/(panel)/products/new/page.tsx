import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm } from "@/components/studio/action-form";
import { Breadcrumbs } from "@/components/studio/breadcrumbs";
import { StudioHeading } from "@/components/studio/studio-shell";
import { Field } from "@/components/ui/field";
import { Input, Select } from "@/components/ui/input";
import { Notice, Skeleton } from "@/components/ui/notice";
import { getDb } from "@/db/client";
import { docLimits } from "@/features/products/doc";
import { nextProductReference } from "@/features/products/studio";
import { createProductAction } from "@/features/products/studio-actions";
import { listTaxonomy } from "@/features/products/taxonomy";
import { requireStaff } from "@/lib/auth/session";

export const metadata: Metadata = { title: "New product" };

/** Starts a product: its reference, its English name and its category. That makes a draft and opens the editor. */
export default function StudioNewProductPage() {
  return (
    <Suspense fallback={<FormSkeleton />}>
      <Content />
    </Suspense>
  );
}

/** The form, once the next free reference and the categories are read. */
async function Content() {
  const staff = await requireStaff();
  const db = getDb();
  const [reference, collections] = await Promise.all([nextProductReference(db), listTaxonomy(db, staff)]);
  // A collection without categories has nothing to choose, so it is left out of the list.
  const groups = collections.filter((collection) => collection.categories.length > 0);

  return (
    <>
      <Breadcrumbs items={[{ label: "Products", href: "/studio/products" }, { label: "New product" }]} />
      <StudioHeading title="New product" note="This makes a draft and opens it, so the rest can be filled in. Nothing shows on the website until the owner publishes it." />
      {groups.length > 0 ? (
        <ActionForm action={createProductAction} submit="Make the draft" opensPage className="flex max-w-(--container-form) flex-col gap-5">
          <Field label="Reference" hint="The next free one is suggested. 2 to 20 capital letters, numbers or hyphens. It cannot be changed afterwards." required>
            <Input name="id" defaultValue={reference} maxLength={20} autoCapitalize="characters" autoComplete="off" spellCheck={false} className="uppercase" />
          </Field>
          <Field label="Name in English" hint="Hindi and Gujarati are added in the editor." required>
            <Input name="name" maxLength={docLimits.name} autoComplete="off" />
          </Field>
          <Field label="Category" hint="It can be changed later." required>
            <Select name="categoryId" defaultValue="">
              <option value="" disabled>
                Choose a category
              </option>
              {groups.map((collection) => (
                <optgroup key={collection.id} label={collection.visible ? collection.name.en : `${collection.name.en} (hidden)`}>
                  {collection.categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.visible ? category.name.en : `${category.name.en} (hidden)`}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </Field>
        </ActionForm>
      ) : (
        <Notice tone="info" title="There are no categories yet." className="max-w-(--container-form)">
          <p>{staff.role === "owner" ? "A product needs a category, so add one first." : "A product needs a category, and only the owner can add one."}</p>
          <Link href="/studio/products/categories" className="inline-flex min-h-11 items-center underline underline-offset-4 transition-colors duration-(--duration-micro) hover:text-accent-strong">
            Open Collections and categories
          </Link>
        </Notice>
      )}
    </>
  );
}

/** Holds the place of the form while the next free reference and the categories are read. */
function FormSkeleton() {
  return (
    <div className="max-w-(--container-form)">
      <p role="status" className="sr-only">
        Loading the form
      </p>
      <div className="mb-1 flex min-h-11 items-center">
        <Skeleton className="h-4 w-40" />
      </div>
      <Skeleton className="h-8 w-48" />
      <Skeleton className="mt-2 h-4 w-full" />
      <div className="mt-8 flex flex-col gap-6">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-12 w-36" />
      </div>
    </div>
  );
}
