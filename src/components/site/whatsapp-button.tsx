import { MessageCircle } from "lucide-react";
import { getContactDetails, whatsappChatUrl } from "@/features/settings/queries";
import { getText } from "@/i18n/server";

/** The round "Ask on WhatsApp" button that stays in the corner of every public page. Hidden when no number is set. */
export async function WhatsAppButton() {
  const { t } = await getText();
  const url = whatsappChatUrl((await getContactDetails()).whatsapp, t.contact.whatsAppMessage);
  if (!url) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t.common.askOnWhatsApp}
      className="fixed bottom-4 right-4 z-(--z-floating) grid size-14 place-items-center rounded-full bg-button text-button-text shadow-menu transition-[background-color,scale] duration-(--duration-hover) ease-(--ease-luxury) hover:bg-button-hover active:scale-95 sm:bottom-6 sm:right-6"
    >
      <MessageCircle className="size-6" aria-hidden="true" />
    </a>
  );
}
