import { MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import { buttonVariants } from "@/components/ui/button";
import { getContactDetails, whatsappChatUrl } from "@/features/settings/queries";
import { getText } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getText()).t.contact.title };
}

export default async function ContactPage() {
  const { t } = await getText();
  const contact = await getContactDetails();
  const whatsapp = whatsappChatUrl(contact.whatsapp, t.contact.whatsAppMessage);

  return (
    <div className="wrap wrap-text py-14">
      <h1>{t.contact.title}</h1>
      <p className="mt-4 text-muted">{t.contact.intro}</p>
      <div className="mt-8 flex flex-wrap gap-4">
        {whatsapp ? (
          <a href={whatsapp} className={buttonVariants()} target="_blank" rel="noopener noreferrer">
            <MessageCircle aria-hidden="true" /> {t.contact.chat}
          </a>
        ) : null}
        {contact.email ? (
          <a href={`mailto:${contact.email}`} className={buttonVariants({ variant: "outline" })}>
            {contact.email}
          </a>
        ) : null}
      </div>
    </div>
  );
}
