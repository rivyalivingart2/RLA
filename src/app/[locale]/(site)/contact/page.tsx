import { Clock, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import type { Metadata } from "next";
import { InstagramIcon } from "@/components/icons";
import { buttonVariants } from "@/components/ui/button";
import { getContactDetails, whatsappChatUrl } from "@/features/settings/queries";
import { pick } from "@/i18n/localized";
import { getText } from "@/i18n/server";
import { siteConfig } from "@/lib/site-config";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getText()).t.contact.title };
}

export default async function ContactPage() {
  const { locale, t } = await getText();
  const contact = await getContactDetails();
  const whatsapp = whatsappChatUrl(contact.whatsapp, t.contact.whatsAppMessage);
  const phoneHref = contact.phone ? `tel:${contact.phone.replace(/[^\d+]/g, "")}` : undefined;
  // Google's own embeddable map of a place. It needs no key and costs nothing.
  const mapSrc = contact.mapPlace ? `https://www.google.com/maps?q=${encodeURIComponent(contact.mapPlace)}&z=16&output=embed` : undefined;
  const hours = contact.hours ? pick(contact.hours, locale) : undefined;
  const replyTime = contact.replyTime ? pick(contact.replyTime, locale) : undefined;
  // "@name" from the account's link, for showing.
  const instagramName = contact.instagram?.match(/instagram\.com\/([\w.]+)/)?.[1];
  const row = "flex min-h-12 items-center gap-4 border-b border-line py-3 transition-colors duration-(--duration-micro) hover:text-accent-strong";

  return (
    <div className="section">
      <div className="wrap grid gap-x-16 gap-y-10 lg:grid-cols-[0.8fr_1.2fr]">
        <div>
          <h1>{t.contact.title}</h1>
          <p className="type-lead mt-3 text-muted">{t.contact.intro}</p>
          {replyTime ? <p className="mt-2 text-muted">{replyTime}</p> : null}
          {whatsapp ? (
            <a href={whatsapp} className={`${buttonVariants()} mt-6`} target="_blank" rel="noopener noreferrer">
              <MessageCircle aria-hidden="true" /> {t.contact.chat}
            </a>
          ) : null}
          <ul className="mt-8">
            {contact.phone && phoneHref ? (
              <li>
                <a href={phoneHref} className={row}>
                  <Phone className="size-5 shrink-0 text-accent" aria-hidden="true" />
                  <span>
                    <span className="type-caption block">{t.contact.phone}</span>
                    {contact.phone}
                  </span>
                </a>
              </li>
            ) : null}
            {contact.email ? (
              <li>
                <a href={`mailto:${contact.email}`} className={row}>
                  <Mail className="size-5 shrink-0 text-accent" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="type-caption block">{t.contact.email}</span>
                    <span className="break-all">{contact.email}</span>
                  </span>
                </a>
              </li>
            ) : null}
            {contact.mapUrl ? (
              <li>
                <a href={contact.mapUrl} target="_blank" rel="noopener noreferrer" className={row}>
                  <MapPin className="size-5 shrink-0 self-start text-accent" aria-hidden="true" />
                  {contact.address ? (
                    <span>
                      <span className="type-caption block">{t.contact.address}</span>
                      <span className="block">{siteConfig.name}</span>
                      <span className="block text-muted">{contact.address}</span>
                      <span className="link-underline mt-1 inline-block text-(length:--text-small) text-accent-strong">{t.contact.openMap}</span>
                    </span>
                  ) : (
                    <span>
                      <span className="type-caption block">{t.contact.findUs}</span>
                      {t.contact.openMap}
                    </span>
                  )}
                </a>
              </li>
            ) : null}
            {contact.instagram && instagramName ? (
              <li>
                <a href={contact.instagram} target="_blank" rel="noopener noreferrer" className={row}>
                  <InstagramIcon className="size-5 shrink-0 text-accent" />
                  <span>
                    <span className="type-caption block">{t.contact.instagram}</span>@{instagramName}
                  </span>
                </a>
              </li>
            ) : null}
            {hours ? (
              <li className="flex min-h-12 items-center gap-4 border-b border-line py-3">
                <Clock className="size-5 shrink-0 text-accent" aria-hidden="true" />
                <span>
                  <span className="type-caption block">{t.contact.hours}</span>
                  {hours}
                </span>
              </li>
            ) : null}
          </ul>
        </div>

        {mapSrc ? (
          <div className="overflow-hidden rounded-(--radius-card) border border-line bg-surface">
            {/* Google's map is light; turning its colours over makes it sit on the dark page. */}
            <iframe
              src={mapSrc}
              title={t.contact.mapTitle}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
              className="block aspect-[4/5] w-full border-0 [filter:invert(0.92)_hue-rotate(180deg)_saturate(0.6)_contrast(0.9)] sm:aspect-[4/3] lg:aspect-auto lg:h-full lg:min-h-[28rem]"
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
