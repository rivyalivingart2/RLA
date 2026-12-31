import type { Metadata } from "next";
import { OrderForm } from "@/components/site/order-form";
import { getPage } from "@/features/content/queries";
import { customOrderFields } from "@/features/orders/custom";
import { pick } from "@/i18n/localized";
import { getText } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getText()).t.order.customTitle, robots: { index: false } };
}

/** The order form for an idea that is not in the catalogue. */
export default async function CustomOrderPage() {
  const { locale, t, href } = await getText();
  const privacy = await getPage("privacy");
  const fields = customOrderFields().map((field) => ({
    ...field,
    label: pick(field.label, locale),
    hint: field.hint ? pick(field.hint, locale) : undefined,
    options: field.options.map((option) => ({ value: option.value, label: pick(option.label, locale) })),
  }));

  return (
    <div className="section">
      <div className="wrap max-w-(--container-form)">
        <h1 className="type-h2">{t.order.customTitle}</h1>
        <p className="mt-3 text-muted">{t.order.customIntro}</p>
        <noscript>
          <p className="mt-4 text-warning">{t.order.noScript}</p>
        </noscript>
        <div className="mt-8">
          <OrderForm locale={locale} fields={fields} labels={t.order} privacyHref={privacy ? href("/policies/privacy") : undefined} />
        </div>
      </div>
    </div>
  );
}
