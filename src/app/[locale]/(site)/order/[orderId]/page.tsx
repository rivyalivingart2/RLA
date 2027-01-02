import { MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CopyButton } from "@/components/site/copy-button";
import { buttonVariants } from "@/components/ui/button";
import { Notice, Skeleton } from "@/components/ui/notice";
import { getDb } from "@/db/client";
import { getOrderReceipt } from "@/features/orders/save";
import { buildOrderMessage, buildShortOrderMessage, buildWhatsAppUrl, longestLinkedMessage, type OrderSummary } from "@/features/orders/whatsapp";
import { priceText } from "@/features/products/price";
import { getContactDetails } from "@/features/settings/queries";
import { format } from "@/i18n/dictionaries";
import { getText } from "@/i18n/server";
import { siteConfig } from "@/lib/site-config";

type Props = PageProps<"/[locale]/order/[orderId]">;

/** The same title whatever the page finds: once an order's data is deleted, its old address must not go on saying that it is saved. */
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getText()).t.order.receipt.tab, robots: { index: false, follow: false } };
}

/** The receipt a customer lands on after ordering. Its address holds the order ID, which cannot be guessed. */
export default function ReceiptPage({ params }: Props) {
  return (
    <div className="section">
      <div className="wrap max-w-(--container-text)">
        <Suspense fallback={<Skeleton className="h-96 w-full" />}>
          <Receipt params={params} />
        </Suspense>
      </div>
    </div>
  );
}

async function Receipt({ params }: Pick<Props, "params">) {
  // A receipt is read fresh for every visit: it is never built ahead of time or kept in a cache.
  await connection();
  const { locale, t, href } = await getText();
  const { orderId } = await params;
  const order = process.env.DATABASE_URL ? await getOrderReceipt(getDb(), orderId) : undefined;
  if (!order) notFound();

  const labels = t.order.receipt;
  const date = (value: Date | string) =>
    new Intl.DateTimeFormat(`${locale}-IN`, { dateStyle: "long", timeZone: typeof value === "string" ? "UTC" : "Asia/Kolkata" }).format(
      typeof value === "string" ? new Date(`${value}T00:00:00Z`) : value,
    );
  const heading = (
    <>
      <h1>{labels.title}</h1>
      <p className="mt-4">
        <span className="type-caption block">{labels.id}</span>
        <span className="type-h3 text-accent-strong">{order.orderCode}</span>
      </p>
    </>
  );

  // After a day the page keeps only what identifies the order, so a shared or leaked link shows no personal details.
  if (!order.detailsShown) {
    return (
      <>
        {heading}
        <p className="mt-6 text-muted">{format(labels.expired, { date: date(order.createdAt) })}</p>
        <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-8 gap-y-2">
          <dt className="text-muted">{labels.product}</dt>
          <dd>{order.productName}</dd>
          {order.variantName ? (
            <>
              <dt className="text-muted">{labels.variant}</dt>
              <dd>{order.variantName}</dd>
            </>
          ) : null}
          <dt className="text-muted">{labels.status}</dt>
          <dd>{labels.statuses[order.status]}</dd>
        </dl>
        <Link href={href("/shop")} className={`${buttonVariants({ variant: "outline" })} mt-8`}>
          {labels.keepShopping}
        </Link>
      </>
    );
  }

  const summary: OrderSummary = {
    orderCode: order.orderCode,
    productName: order.productName,
    variantName: order.variantName ?? undefined,
    priceInr: order.priceInr ?? undefined,
    quantity: order.quantity,
    answers: order.answers,
    customization: order.notes,
    neededBy: order.neededBy ?? undefined,
    customerName: order.name,
    phone: `+${order.phone}`,
    addressLines: order.addressLines,
    photoCount: order.photoCount,
    studioUrl: `${siteConfig.url}/studio/orders/${order.orderCode}`,
  };
  const message = buildOrderMessage(summary);
  const { whatsapp } = await getContactDetails();
  const digits = whatsapp?.replace(/\D/g, "") ?? "";
  const link = digits.length >= 10 ? buildWhatsAppUrl(digits, message.length > longestLinkedMessage ? buildShortOrderMessage(summary) : message) : undefined;
  const rows: [string, string][] = [
    [labels.product, order.productName],
    ...(order.variantName ? [[labels.variant, order.variantName] as [string, string]] : []),
    ...(order.quantity > 1 ? [[labels.quantity, String(order.quantity)] as [string, string]] : []),
    [labels.price, priceText(order.priceInr ?? undefined, locale, labels.priceToConfirm)],
    ...order.answers.map(({ question, answer }) => [question, answer] as [string, string]),
    ...(order.notes ? [[labels.notes, order.notes] as [string, string]] : []),
    [labels.neededBy, order.neededBy ? date(order.neededBy) : labels.noDate],
    ...(order.photoCount > 0 ? [[labels.photos, format(labels.photosCount, { count: order.photoCount })] as [string, string]] : []),
    [labels.contact, [order.name, `+${order.phone}`, ...order.addressLines.filter(Boolean)].join("\n")],
  ];

  return (
    <>
      {heading}
      <section className="card mt-8 p-6">
        <h2 className="type-h3">{labels.next}</h2>
        <p className="mt-2 text-muted">{labels.nextBody}</p>
        <div className="mt-5 flex flex-wrap gap-3">
          {link ? (
            <a href={link} target="_blank" rel="noopener noreferrer" className={buttonVariants()}>
              <MessageCircle aria-hidden="true" /> {labels.open}
            </a>
          ) : null}
          <CopyButton text={message} label={labels.copy} copiedLabel={labels.copied} />
        </div>
      </section>
      <Notice tone="info" title={labels.notConfirmed} className="mt-6" />

      <h2 className="type-h3 mt-12">{labels.summary}</h2>
      <dl className="mt-4">
        {rows.map(([label, value]) => (
          <div key={label} className="grid gap-x-8 gap-y-1 border-b border-line py-3 sm:grid-cols-[14rem_1fr] sm:items-baseline">
            <dt className="text-(length:--text-small) text-muted">{label}</dt>
            <dd className="whitespace-pre-line break-words">{value}</dd>
          </div>
        ))}
      </dl>
      <Link href={href("/shop")} className={`${buttonVariants({ variant: "outline" })} mt-8`}>
        {labels.keepShopping}
      </Link>
    </>
  );
}
