import type { Metadata } from "next";
import { getContactDetails, whatsappChatUrl } from "@/features/settings/queries";

export const metadata: Metadata = { title: "Contact" };

export default async function ContactPage() {
  const contact = await getContactDetails();
  const whatsapp = whatsappChatUrl(contact.whatsapp, "Hello Rivya Living Art, I would like to know more.");

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-14 sm:px-8">
      <h1 className="text-5xl sm:text-6xl">Contact</h1>
      <p className="mt-4 text-muted">The fastest way to reach us is WhatsApp.</p>
      <div className="mt-8 flex flex-wrap gap-4">
        {whatsapp ? (
          <a href={whatsapp} className="button button-primary" target="_blank" rel="noopener noreferrer">
            Chat on WhatsApp
          </a>
        ) : null}
        {contact.email ? (
          <a href={`mailto:${contact.email}`} className="button button-outline">
            {contact.email}
          </a>
        ) : null}
      </div>
    </div>
  );
}
