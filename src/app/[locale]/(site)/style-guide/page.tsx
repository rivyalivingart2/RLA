import { ArrowRight, Check, ChevronDown, Menu, MessageCircle, Plus, X } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import {
  BotanicalLeafIcon,
  KeepsakeFrameIcon,
  PreservedFlowerIcon,
  ResinDropIcon,
  ResinPieceIcon,
} from "@/components/icons";
import { listCaption, ListNote } from "@/components/site/picture";
import { ProductCard } from "@/components/site/product-card";
import { Accordion, AccordionItem } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Checkbox, Radio } from "@/components/ui/choice";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Notice, Skeleton, StatusLabel } from "@/components/ui/notice";
import { orderStatusDisplay } from "@/features/orders/status";
import { groupByCategory } from "@/features/products/listing";
import { priceLine } from "@/features/products/price";
import { getProducts } from "@/features/products/queries";
import { toSummary } from "@/features/products/summary";
import { getText } from "@/i18n/server";
import { contrastRatio, passesAA } from "@/lib/contrast";
import { siteConfig } from "@/lib/site-config";
import { brandColours, hexOf, statusColours, textPairings } from "@/styles/palette";
import { studio } from "../../../fonts";
import { OverlayDemos } from "./demos";

export const metadata: Metadata = {
  title: "Style guide",
  description: "Every colour, letter size, shape and part the Rivya Living Art site is built from.",
  robots: { index: false, follow: false },
};

const chapters = [
  { id: "colour", title: "Colour" },
  { id: "type", title: "Type" },
  { id: "shape", title: "Shape and space" },
  { id: "icons", title: "Icons" },
  { id: "buttons", title: "Buttons" },
  { id: "forms", title: "Forms" },
  { id: "messages", title: "Messages" },
  { id: "windows", title: "Windows and lists" },
  { id: "motion", title: "Motion" },
  { id: "studio", title: "Studio" },
] as const;

type ChapterId = (typeof chapters)[number]["id"];

function Chapter({ id, intro, children }: { id: ChapterId; intro: string; children: ReactNode }) {
  const chapter = chapters.find((item) => item.id === id)!;
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-4">
      <h2 id={`${id}-title`}>{chapter.title}</h2>
      <p className="type-lead mt-3 max-w-(--container-text) text-muted">{intro}</p>
      <div className="mt-8 flex flex-col gap-10">{children}</div>
    </section>
  );
}

/** A smaller heading inside a chapter, set in the body face so it never competes with the chapter title. */
function Part({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="font-sans text-(length:--text-body) font-semibold tracking-normal">{title}</h3>
      {note ? <p className="type-caption mt-1 max-w-(--container-text)">{note}</p> : null}
      <div className="mt-4">{children}</div>
    </div>
  );
}

const typeRoles = [
  { role: "Hero heading", use: ".type-display", size: "44 to 120 px", face: "Bodoni Moda" },
  { role: "Page heading", use: "h1 or .type-h1", size: "36 to 72 px", face: "Bodoni Moda" },
  { role: "Section heading", use: "h2 or .type-h2", size: "32 to 60 px", face: "Bodoni Moda" },
  { role: "Subheading, product title", use: "h3 or .type-h3", size: "20 to 26 px", face: "Bodoni Moda" },
  { role: "Opening paragraph", use: ".type-lead", size: "17 to 20 px", face: "Manrope" },
  { role: "Body", use: ".type-body", size: "15 to 17 px", face: "Manrope" },
  { role: "Navigation and buttons", use: ".type-nav", size: "13 px, semibold", face: "Manrope" },
  { role: "Label", use: ".type-label", size: "11 px capitals", face: "Manrope" },
  { role: "Caption", use: ".type-caption", size: "13 px", face: "Manrope" },
  { role: "What a customer said, by its length", use: ".type-quote-short, -medium, -long", size: "30 to 56, 24 to 38, 19 to 24 px", face: "Bodoni Moda" },
] as const;

const durations = [
  { token: "--duration-micro", time: "160 ms", use: "A press, a focus ring, a colour change" },
  { token: "--duration-hover", time: "300 ms", use: "Buttons, links and cards answering the pointer" },
  { token: "--duration-component", time: "300 ms", use: "A menu, dialog or answer opening and closing" },
  { token: "--duration-reveal", time: "800 ms", use: "A section arriving as it is scrolled into view" },
  { token: "--duration-hero", time: "1,300 ms", use: "The hero heading, once, when the page opens" },
] as const;

const layers = [
  { token: "--z-cursor", name: "Cursor light" },
  { token: "--z-toast", name: "Short confirmations" },
  { token: "--z-dialog", name: "Dialogs, the phone menu, quick view, and the dimmed page behind them" },
  { token: "--z-floating", name: "Ask on WhatsApp button" },
  { token: "--z-header", name: "Sticky header" },
  { token: "--z-raised", name: "A card lifted on hover" },
] as const;

const widths = [
  { name: "Form", token: "--container-form", px: 576 },
  { name: "Running text", token: "--container-text", px: 672 },
  { name: "Page content", token: "--container-content", px: 1280 },
  { name: "Galleries and wide scenes", token: "--container-wide", px: 1536 },
] as const;

const breakpoints = [
  { name: "Phone", from: "0", note: "The starting layout. Checked at 360 and 390 px." },
  { name: "sm", from: "640 px", note: "Large phones and small tablets." },
  { name: "md", from: "768 px", note: "Tablets." },
  { name: "lg", from: "1024 px", note: "Laptops. The desktop layout and full menu start here." },
  { name: "xl", from: "1280 px", note: "Page content reaches its full width." },
  { name: "2xl", from: "1440 px", note: "Desktop." },
  { name: "3xl", from: "1920 px", note: "Large screens. Galleries may use the wide container." },
] as const;

const cell = "border-b border-line py-3 pr-6 align-top last:pr-0";
const headCell = "type-caption border-b border-line-strong pb-2 pr-6 text-left font-semibold last:pr-0";

export default async function StyleGuidePage() {
  // A working tool while the site is being built. Once the site is opened to search engines it is gone.
  if (siteConfig.indexable) notFound();

  const { locale, t, href } = await getText();
  const products = await getProducts(locale);
  const groups = groupByCategory(products);
  const sample = products[0];
  // Two real questions from the first product's order form: one shown as a list, one as radio buttons.
  const [listQuestion, radioQuestion] = sample?.fields.filter((field) => field.type === "select" && field.options.length > 0) ?? [];

  return (
    <div className="section glow-emerald">
      <div className="wrap lg:grid lg:grid-cols-[10rem_minmax(0,1fr)] lg:gap-16">
        <nav aria-label="Chapters" className="hidden lg:block">
          <ul className="sticky top-28 flex flex-col">
            {chapters.map((chapter) => (
              <li key={chapter.id}>
                <a href={`#${chapter.id}`} className="flex min-h-10 items-center text-(length:--text-small) text-muted transition-colors duration-(--duration-micro) hover:text-accent-strong">
                  <span className="link-underline pb-0.5">{chapter.title}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex min-w-0 flex-col gap-(--section-space)">
          <header>
            <h1>Style guide</h1>
            <p className="type-lead mt-4 max-w-(--container-text) text-muted">
              Every colour, letter size, shape and part the site is built from, shown working. Pages are assembled from
              what is on this page and nothing else. It is a private working page and disappears when the site opens
              to search engines.
            </p>
            <nav aria-label="Chapters" className="mt-6 flex flex-wrap gap-x-6 lg:hidden">
              {chapters.map((chapter) => (
                <a key={chapter.id} href={`#${chapter.id}`} className="flex min-h-12 items-center text-(length:--text-small) text-accent-strong">
                  {chapter.title}
                </a>
              ))}
            </nav>
          </header>

          <Chapter
            id="colour"
            intro="Black and dark green lead. Midnight navy appears only inside gradients. Gold is an accent, about a twentieth of any page, so it keeps its value."
          >
            {/* The palette as one pour: each colour runs into the next, with a vein of gold through it. */}
            <figure>
              <div className="relative h-36 overflow-hidden rounded-(--radius-card) border border-line bg-(image:--gradient-pour) sm:h-52">
                <svg aria-hidden="true" viewBox="0 0 1000 200" preserveAspectRatio="none" className="absolute inset-0 size-full">
                  <defs>
                    <linearGradient id="vein" x1="0" x2="1" y1="0" y2="0">
                      <stop offset="0" stopColor="var(--brand-gold-dark)" stopOpacity="0" />
                      <stop offset="0.25" stopColor="var(--brand-gold-dark)" />
                      <stop offset="0.55" stopColor="var(--brand-gold-light)" />
                      <stop offset="0.8" stopColor="var(--brand-gold)" />
                      <stop offset="1" stopColor="var(--brand-gold)" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path d="M-20 150 C 160 60, 260 190, 430 110 S 700 30, 1020 95" fill="none" stroke="url(#vein)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
                  <path d="M-20 172 C 180 96, 300 204, 470 132 S 760 70, 1020 128" fill="none" stroke="url(#vein)" strokeWidth="0.75" opacity="0.5" vectorEffect="non-scaling-stroke" />
                </svg>
              </div>
              <figcaption className="type-caption mt-2">
                The dark colours in the order they blend on a page, with gold as the thin line through them.
              </figcaption>
            </figure>

            <Part title="Brand colours">
              <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 xl:grid-cols-4">
                {brandColours.map((colour) => (
                  <li key={colour.token}>
                    <div className="h-16 rounded-(--radius-image) border border-line" style={{ background: `var(${colour.token})` }} />
                    <p className="mt-2 font-semibold leading-snug">{colour.name}</p>
                    <p className="type-caption tabular-nums">{colour.hex.toUpperCase()}</p>
                    <p className="type-caption">{colour.use}</p>
                  </li>
                ))}
              </ul>
            </Part>

            <Part
              title="Text on its backgrounds"
              note="Each pairing the site uses, with its contrast. Ordinary text needs 4.5 to 1 (WCAG AA). The tests fail if a pairing drops below it."
            >
              <ul className="grid gap-x-4 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
                {textPairings.map((pair) => {
                  const ratio = contrastRatio(hexOf(pair.textToken), hexOf(pair.onToken));
                  return (
                    <li
                      key={`${pair.textToken}${pair.onToken}`}
                      className="flex items-center justify-between gap-4 rounded-(--radius-image) border border-line px-4 py-3"
                      style={{ background: `var(${pair.onToken})`, color: `var(${pair.textToken})` }}
                    >
                      <span className="leading-snug">
                        <span className="block font-semibold">{pair.text}</span>
                        <span className="block text-(length:--text-small)">on {pair.on.toLowerCase()}</span>
                      </span>
                      <span className="shrink-0 text-right text-(length:--text-small) tabular-nums">
                        {ratio.toFixed(1)} to 1
                        <span className="block">{passesAA(ratio, pair.large) ? "Passes AA" : "Fails AA"}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Part>

            <Part title="Status colours" note="For the result of an action. The words always carry the meaning; the colour only helps.">
              <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4">
                {statusColours.map((colour) => (
                  <li key={colour.token}>
                    <div className="h-10 rounded-(--radius-image)" style={{ background: `var(${colour.token})` }} />
                    <p className="mt-2 font-semibold leading-snug">{colour.name}</p>
                    <p className="type-caption tabular-nums">{colour.hex.toUpperCase()}</p>
                    <p className="type-caption">{colour.use}</p>
                  </li>
                ))}
              </ul>
            </Part>
          </Chapter>

          <Chapter
            id="type"
            intro="Bodoni Moda for headings, Cormorant Garamond italic for the golden words, Manrope for everything read or pressed. Each role has one size, which grows from phone to desktop."
          >
            <div className="flex flex-col gap-8">
              <TypeRow spec={typeRoles[0]}>
                <p className="type-display">
                  {t.home.heroLead} <span className="accent-words">{t.home.heroAccent}</span>
                </p>
              </TypeRow>
              <TypeRow spec={typeRoles[1]}>
                <p className="type-h1">{t.shop.title}</p>
              </TypeRow>
              <TypeRow spec={typeRoles[2]}>
                <p className="type-h2">
                  {t.home.eachLead} <span className="accent-words">{t.home.eachAccent}</span>
                </p>
              </TypeRow>
              <TypeRow spec={typeRoles[3]}>
                <p className="type-h3">{sample?.name}</p>
              </TypeRow>
              <TypeRow spec={typeRoles[4]}>
                <p className="type-lead max-w-(--container-text)">{t.shop.intro}</p>
              </TypeRow>
              <TypeRow spec={typeRoles[5]}>
                <p className="type-body max-w-(--container-text)">{sample?.story}</p>
              </TypeRow>
              <TypeRow spec={typeRoles[6]}>
                <p className="type-nav flex gap-8">
                  <span>{t.nav.shop}</span>
                  <span>{t.nav.contact}</span>
                  <span>{t.home.heroShop}</span>
                </p>
              </TypeRow>
              <TypeRow spec={typeRoles[7]}>
                <p className="type-label">{t.site.slogan}</p>
              </TypeRow>
              <TypeRow spec={typeRoles[8]}>
                <p className="type-caption">
                  {sample?.images[0]?.visualization ? `${sample.name}. ${t.common.visualization}.` : sample?.name}
                </p>
              </TypeRow>
              <TypeRow spec={typeRoles[9]}>
                <div className="@container flex flex-col gap-3">
                  <p className="type-quote-short">{t.testimonials.intro}</p>
                  <p className="type-quote-medium">{t.testimonials.intro}</p>
                  <p className="type-quote-long">{t.testimonials.intro}</p>
                </div>
              </TypeRow>
            </div>
            <Part
              title="The golden words"
              note="Italic and gold mark the words a heading turns on. At most once in a heading, and never in body text."
            >
              <p className="type-h2">
                {t.home.customLead} <span className="accent-words">{t.home.customAccent}</span>
              </p>
            </Part>
          </Chapter>

          <Chapter
            id="shape"
            intro="Small corners, faint gold edges, and tight spacing. A raised surface is a lighter green, not a heavier shadow."
          >
            <Part title="Corners">
              <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {[
                  { name: "Button and field", px: 6, radius: "var(--radius-button)" },
                  { name: "Image", px: 8, radius: "var(--radius-image)" },
                  { name: "Card", px: 12, radius: "var(--radius-card)" },
                ].map((corner) => (
                  <li key={corner.name}>
                    <div className="h-20 border-l border-t border-line-strong bg-surface" style={{ borderTopLeftRadius: corner.radius }} />
                    <p className="mt-2 font-semibold leading-snug">{corner.name}</p>
                    <p className="type-caption">{corner.px} px</p>
                  </li>
                ))}
                <li>
                  <div className="grid h-20 place-items-center">
                    <div className="h-(--touch-target) w-full rounded-(--radius-button) border border-dashed border-line-strong" />
                  </div>
                  <p className="mt-2 font-semibold leading-snug">Touch target</p>
                  <p className="type-caption">At least 48 px tall</p>
                </li>
              </ul>
            </Part>

            <Part title="Surfaces" note="Page, card, then menu or dialog. Each step up is lighter and gains a gold edge.">
              <div className="relative h-56 sm:h-48">
                <div className="absolute inset-y-0 left-0 w-3/4 rounded-(--radius-card) border border-line bg-surface p-5 shadow-card sm:w-1/2">
                  <p className="font-semibold">Card</p>
                  <p className="type-caption">Products, steps, form sections</p>
                </div>
                <div className="absolute left-1/4 top-16 w-3/4 rounded-(--radius-card) bg-surface-raised p-5 shadow-menu sm:left-1/3 sm:top-10 sm:w-1/2">
                  <p className="font-semibold">Menu</p>
                  <p className="type-caption">Lists that open over the page</p>
                </div>
                <div className="absolute bottom-0 right-0 w-2/3 rounded-(--radius-card) bg-surface-raised p-5 shadow-dialog sm:w-2/5">
                  <p className="font-semibold">Dialog</p>
                  <p className="type-caption">Above everything, page dimmed</p>
                </div>
              </div>
            </Part>

            <Part title="Widths" note="Drawn to scale against the widest. Text never runs wider than its own container, however wide the screen.">
              <ul className="flex flex-col gap-3">
                {widths.map((width) => (
                  <li key={width.token}>
                    <div className="h-2 rounded-full bg-gold" style={{ width: `${(width.px / 1536) * 100}%` }} />
                    <p className="mt-1 text-(length:--text-small)">
                      <span className="font-semibold">{width.name}</span> <span className="text-muted tabular-nums">{width.px} px</span>
                    </p>
                  </li>
                ))}
              </ul>
            </Part>

            <div className="grid gap-10 lg:grid-cols-2">
              <Part title="Screen sizes">
                <table className="w-full text-(length:--text-small)">
                  <thead>
                    <tr>
                      <th scope="col" className={headCell}>Name</th>
                      <th scope="col" className={headCell}>From</th>
                      <th scope="col" className={headCell}>What changes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {breakpoints.map((point) => (
                      <tr key={point.name}>
                        <th scope="row" className={`${cell} text-left font-semibold`}>{point.name}</th>
                        <td className={`${cell} whitespace-nowrap tabular-nums`}>{point.from}</td>
                        <td className={`${cell} text-muted`}>{point.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Part>
              <Part title="Layers" note="Highest first. A part names its layer; it never sets a number of its own.">
                <ol className="flex flex-col">
                  {layers.map((layer) => (
                    <li key={layer.token} className="flex justify-between gap-6 border-b border-line py-3 text-(length:--text-small)">
                      <span>{layer.name}</span>
                      <code className="text-muted">{layer.token}</code>
                    </li>
                  ))}
                </ol>
              </Part>
            </div>
          </Chapter>

          <Chapter
            id="icons"
            intro="Five icons drawn for Rivya mark anything about the craft. Lucide icons do the ordinary interface jobs. Both sit on a 24 px grid with a 1.5 stroke."
          >
            <Part title="Rivya icons">
              <ul className="grid grid-cols-2 gap-6 sm:grid-cols-5">
                {[
                  { icon: ResinDropIcon, name: "Resin drop", use: "Resin, pouring, materials" },
                  { icon: PreservedFlowerIcon, name: "Preserved flower", use: "Flower and memory pieces" },
                  { icon: BotanicalLeafIcon, name: "Botanical leaf", use: "The brand itself" },
                  { icon: ResinPieceIcon, name: "Resin piece", use: "A finished design" },
                  { icon: KeepsakeFrameIcon, name: "Keepsake frame", use: "Keepsakes and frames" },
                ].map((item) => (
                  <li key={item.name}>
                    <item.icon className="size-10 text-accent" />
                    <p className="mt-3 font-semibold leading-snug">{item.name}</p>
                    <p className="type-caption">{item.use}</p>
                  </li>
                ))}
              </ul>
            </Part>
            <Part title="Interface icons in use">
              <ul className="flex flex-wrap gap-x-8 gap-y-4 text-(length:--text-small)">
                {[
                  { icon: ArrowRight, name: "Go on" },
                  { icon: MessageCircle, name: "WhatsApp, chat" },
                  { icon: Menu, name: "Open the menu" },
                  { icon: X, name: "Close" },
                  { icon: ChevronDown, name: "Choose from a list" },
                  { icon: Plus, name: "Open an answer" },
                  { icon: Check, name: "Ticked" },
                ].map((item) => (
                  <li key={item.name} className="flex items-center gap-3">
                    <item.icon className="size-5 text-accent" aria-hidden="true" />
                    {item.name}
                  </li>
                ))}
              </ul>
            </Part>
          </Chapter>

          <Chapter
            id="buttons"
            intro="One gold button for the main action of a page or form. Everything else is quieter. A button says exactly what pressing it does."
          >
            <Part title="Kinds">
              <div className="flex flex-wrap items-center gap-4">
                <Button>
                  {t.home.heroShop} <ArrowRight className="nudge" aria-hidden="true" />
                </Button>
                <Button variant="outline">
                  <MessageCircle aria-hidden="true" /> {t.common.askOnWhatsApp}
                </Button>
                <Button variant="ghost">Save as draft</Button>
                <Button variant="danger">Remove photo</Button>
              </div>
            </Part>
            <Part title="States" note="Pressed shrinks to 98%. Saving shows a spinner and ignores further presses. Unavailable is dimmed and cannot be pressed.">
              <div className="flex flex-wrap items-center gap-4">
                <Button loading>Saving your request</Button>
                <Button disabled>Send request</Button>
                <Button variant="outline" disabled>
                  {t.common.askOnWhatsApp}
                </Button>
              </div>
            </Part>
            <Part title="Sizes" note="48 px for anything a finger presses. 40 px only on dense Studio screens used with a mouse.">
              <div className="flex flex-wrap items-center gap-4">
                <Button>Publish</Button>
                <Button size="sm">Publish</Button>
                <Button size="icon" variant="outline" aria-label="Close">
                  <X aria-hidden="true" />
                </Button>
              </div>
            </Part>
          </Chapter>

          <Chapter
            id="forms"
            intro="Fields use 16 px text so an iPhone does not zoom in, and the phone's own pickers for lists and dates. A label is always visible; an error says what is wrong and how to fix it."
          >
            <form className="grid max-w-(--container-form) gap-6" aria-label="Sample fields">
              <Field label="Your name" required>
                <Input name="name" autoComplete="name" defaultValue="" />
              </Field>
              <Field label="WhatsApp number" hint="10 digits. We add +91 for you." error="Enter a 10-digit number, for example 9876543210." required>
                <Input name="phone" type="tel" inputMode="numeric" autoComplete="tel" defaultValue="98765" />
              </Field>
              {listQuestion ? (
                <Field label={listQuestion.label} required={listQuestion.required}>
                  <Select name={listQuestion.key} defaultValue={listQuestion.options[0]?.value}>
                    {listQuestion.options.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </Select>
                </Field>
              ) : null}
              <Field label="Date needed" optionalText="optional">
                <Input name="neededBy" type="date" />
              </Field>
              <Field label="Anything else we should know" hint="Up to 1,200 characters." optionalText="optional">
                <Textarea name="notes" maxLength={1200} />
              </Field>
              {radioQuestion ? (
                <fieldset>
                  <legend className="text-(length:--text-small) font-semibold">{radioQuestion.label}</legend>
                  <div className="mt-1">
                    {radioQuestion.options.map((option, index) => (
                      <Radio key={option.value} name={radioQuestion.key} value={option.value} defaultChecked={index === 0}>
                        {option.label}
                      </Radio>
                    ))}
                  </div>
                </fieldset>
              ) : null}
              <Checkbox name="consent" id="sample-consent" error="Tick this box to send your request.">
                I agree that Rivya Living Art may use these details to reply to my request.
              </Checkbox>
              <Field label="Reference" hint="A field that cannot be changed.">
                <Input name="reference" defaultValue={sample?.id} disabled />
              </Field>
            </form>
          </Chapter>

          <Chapter
            id="messages"
            intro="A message says what happened and what to do next, in plain words. An error is announced to screen readers at once."
          >
            <div className="grid gap-4 lg:grid-cols-2">
              <Notice tone="success" title="Your request is saved.">
                Send it to us on WhatsApp so we can reply with the price and next steps.
              </Notice>
              <Notice tone="info" title="Sending this form does not confirm an order or take payment.">
                Design, size, colours, price and start date are agreed with you before work begins.
              </Notice>
              <Notice tone="warning" title="One photo was not added.">
                Photos must be JPG, PNG or WebP, 3 MB or less. Up to 3 photos.
              </Notice>
              <Notice tone="error" title="Enter a 6-digit PIN code.">
                Delivery is within India. The PIN code tells us which courier can reach you.
              </Notice>
            </div>
            <Part title="Order status, in Studio" note="A dot and the word. No coloured pills.">
              <ul className="flex flex-wrap gap-x-8 gap-y-3">
                {Object.entries(orderStatusDisplay).map(([status, display]) => (
                  <li key={status}>
                    <StatusLabel tone={display.tone}>{display.label}</StatusLabel>
                  </li>
                ))}
              </ul>
            </Part>
            <Part title="Loading" note="A quiet block the size of what will replace it, never a spinner in the middle of a page.">
              <div className="flex max-w-sm gap-4">
                <Skeleton className="aspect-[4/5] w-24" />
                <div className="flex flex-1 flex-col gap-3 py-1">
                  <Skeleton className="h-5 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                </div>
              </div>
            </Part>
          </Chapter>

          <Chapter
            id="windows"
            intro="A dialog rises from the bottom edge on a phone, within thumb reach, and sits in the centre on larger screens. Focus stays inside it; Escape, the close button or a press outside closes it."
          >
            <OverlayDemos
              note={{ title: t.common.visualization, body: t.product.visualizationNote }}
              categories={groups.map((group) => ({
                name: group.category.name,
                href: `${href("/shop")}#${group.category.slug}`,
                count: group.products.length,
              }))}
            />
            <Part title="Questions that open">
              <Accordion className="max-w-(--container-text)" defaultValue="gold">
                <AccordionItem value="gold" question="Where may gold be used?">
                  On the main button of a page, small labels, the golden words of a heading, icons and thin borders.
                  Antique Gold is for borders only: it is too dim to read as text.
                </AccordionItem>
                <AccordionItem value="motion" question="What happens when a visitor turns motion off?">
                  Nothing moves and nothing is hidden. Every page is complete and readable with no animation at all,
                  and heavy effects are already off on phones and slow connections.
                </AccordionItem>
                <AccordionItem value="pictures" question="How are product pictures captioned?">
                  Product pictures are design visualizations and always say so. Real photographs of finished pieces
                  are never captioned that way.
                </AccordionItem>
              </Accordion>
            </Part>
          </Chapter>

          <Chapter
            id="motion"
            intro="One easing curve, slow at the end like resin settling. Motion answers the visitor or marks one arrival; it never repeats for decoration, and it stops when motion is turned off."
          >
            <table className="w-full max-w-3xl text-(length:--text-small)">
              <thead>
                <tr>
                  <th scope="col" className={headCell}>Used for</th>
                  <th scope="col" className={headCell}>Time</th>
                  <th scope="col" className={`${headCell} hidden sm:table-cell`}>Token</th>
                </tr>
              </thead>
              <tbody>
                {durations.map((duration) => (
                  <tr key={duration.token}>
                    <td className={cell}>{duration.use}</td>
                    <td className={`${cell} whitespace-nowrap tabular-nums`}>{duration.time}</td>
                    <td className={`${cell} hidden text-muted sm:table-cell`}>
                      <code>{duration.token}</code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="grid gap-10 sm:grid-cols-2">
              <Part title="A product card" note="Hover: the card lifts, the picture grows by 5% and a pass of light crosses it.">
                {sample ? (
                  <div className="max-w-64">
                    <ProductCard product={toSummary(sample)} href={href(`/shop/${sample.slug}`)} price={priceLine(toSummary(sample), locale, t)} />
                    <ListNote className="mt-4">{listCaption([toSummary(sample)], t.shop).note}</ListNote>
                  </div>
                ) : null}
              </Part>
              <div className="flex flex-col gap-10">
                <Part title="The golden shimmer" note="A slow metallic pass, 7 seconds, on the golden words only.">
                  <p className="type-h2">
                    <span className="accent-words">{t.home.eachAccent}</span>
                  </p>
                </Part>
                <Part title="A link" note="A gold line grows from the left in 200 ms.">
                  <a href="#motion" className="type-nav inline-flex min-h-12 items-center">
                    <span className="link-underline pb-1">{t.notFound.shop}</span>
                  </a>
                </Part>
              </div>
            </div>
          </Chapter>

          <Chapter
            id="studio"
            intro="Studio is a workplace, so it is calm and compact: Geist, smaller text, no moving backgrounds. A number is shown large only when staff act on it."
          >
            <div className={`${studio.variable} font-studio`}>
              <dl className="flex flex-wrap gap-x-12 gap-y-6">
                <div>
                  <dt className="type-studio-body text-muted">Published products</dt>
                  <dd className="type-studio-metric mt-1">{products.length}</dd>
                </div>
                <div>
                  <dt className="type-studio-body text-muted">Categories</dt>
                  <dd className="type-studio-metric mt-1">{groups.length}</dd>
                </div>
              </dl>
              <div role="region" aria-label="Example of a data table" tabIndex={0} className="mt-8 overflow-x-auto">
                <table className="type-studio-table w-full min-w-[34rem]">
                  <thead>
                    <tr>
                      <th scope="col" className={headCell}>Reference</th>
                      <th scope="col" className={headCell}>Product</th>
                      <th scope="col" className={headCell}>Category</th>
                      <th scope="col" className={headCell}>Price</th>
                      <th scope="col" className={headCell}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {products.slice(0, 5).map((product) => (
                      <tr key={product.id}>
                        <td className={`${cell} text-muted`}>{product.id}</td>
                        <th scope="row" className={`${cell} text-left font-medium`}>{product.name}</th>
                        <td className={cell}>{product.category.name}</td>
                        <td className={cell}>{priceLine(toSummary(product), locale, t)}</td>
                        <td className={cell}>
                          <StatusLabel tone="success" className="text-(length:--text-studio-table)">Published</StatusLabel>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </Chapter>
        </div>
      </div>
    </div>
  );
}

/** One role of the type hierarchy: what it is and how to apply it, then the role itself at its real size. */
function TypeRow({ spec, children }: { spec: (typeof typeRoles)[number]; children: ReactNode }) {
  return (
    <div className="grid gap-x-8 gap-y-2 md:grid-cols-[12rem_minmax(0,1fr)]">
      <div className="type-caption md:pt-1.5">
        <p className="font-semibold text-foreground">{spec.role}</p>
        <p>
          {spec.face}, {spec.size}
        </p>
        <code>{spec.use}</code>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
