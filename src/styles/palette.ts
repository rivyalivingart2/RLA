/**
 * The brand colours by name, for the style-guide page and for contrast checks.
 * The values themselves live in src/styles/tokens.css; a unit test fails if
 * this list and that file ever disagree.
 */
export type PaletteColour = {
  /** Name on the brand guide. */
  name: string;
  /** The CSS variable that holds it. */
  token: string;
  hex: string;
  /** What it is for. */
  use: string;
};

export const brandColours: PaletteColour[] = [
  { name: "Obsidian Black", token: "--brand-obsidian", hex: "#050908", use: "Page background" },
  { name: "Deep Forest Green", token: "--brand-primary", hex: "#071c17", use: "Hero, footer, the dark text on gold buttons" },
  { name: "Royal Emerald", token: "--brand-emerald", hex: "#123d32", use: "Glows and feature areas" },
  { name: "Surface", token: "--surface", hex: "#10251f", use: "Cards and form fields" },
  { name: "Raised surface", token: "--surface-raised", hex: "#17322a", use: "Menus and dialogs" },
  { name: "Midnight Navy", token: "--brand-secondary", hex: "#080f24", use: "Inside gradients only" },
  { name: "Deep Ocean Blue", token: "--brand-ocean", hex: "#142b49", use: "Inside gradients only" },
  { name: "Champagne Gold", token: "--brand-gold", hex: "#c9a879", use: "Accents, main buttons, labels" },
  { name: "Light gold", token: "--brand-gold-light", hex: "#e8d3a8", use: "Hover, golden heading words" },
  { name: "Antique Gold", token: "--brand-gold-dark", hex: "#987445", use: "Borders only, never text" },
  { name: "Pearl Ivory", token: "--brand-ivory", hex: "#f5f0e6", use: "Main text" },
  { name: "Muted Sage", token: "--brand-sage", hex: "#a4b5ac", use: "Secondary text" },
];

export const statusColours: PaletteColour[] = [
  { name: "Success", token: "--status-success", hex: "#8fcfa6", use: "Saved, sent, approved" },
  { name: "Warning", token: "--status-warning", hex: "#f0b860", use: "Needs attention before going on" },
  { name: "Error", token: "--status-error", hex: "#f2ac9e", use: "Something is wrong and must be fixed" },
  { name: "Info", token: "--status-info", hex: "#9cc3e8", use: "Worth knowing, nothing to fix" },
];

const hexOf = (token: string) => [...brandColours, ...statusColours].find((colour) => colour.token === token)!.hex;

/**
 * Every pairing of text and background the site uses, for the contrast table.
 * `large` marks text that is always at least 24 px (or 19 px bold), which needs 3:1 instead of 4.5:1.
 */
export const textPairings: { text: string; on: string; textToken: string; onToken: string; large?: boolean }[] = [
  { text: "Main text", on: "Page background", textToken: "--brand-ivory", onToken: "--brand-obsidian" },
  { text: "Main text", on: "Card", textToken: "--brand-ivory", onToken: "--surface" },
  { text: "Main text", on: "Menu or dialog", textToken: "--brand-ivory", onToken: "--surface-raised" },
  { text: "Main text", on: "Emerald feature area", textToken: "--brand-ivory", onToken: "--brand-emerald" },
  { text: "Secondary text", on: "Page background", textToken: "--brand-sage", onToken: "--brand-obsidian" },
  { text: "Secondary text", on: "Card", textToken: "--brand-sage", onToken: "--surface" },
  { text: "Secondary text", on: "Menu or dialog", textToken: "--brand-sage", onToken: "--surface-raised" },
  { text: "Gold label", on: "Page background", textToken: "--brand-gold", onToken: "--brand-obsidian" },
  { text: "Gold label", on: "Card", textToken: "--brand-gold", onToken: "--surface" },
  { text: "Gold label", on: "Menu or dialog", textToken: "--brand-gold", onToken: "--surface-raised" },
  { text: "Button text", on: "Gold button", textToken: "--brand-primary", onToken: "--brand-gold" },
  { text: "Button text", on: "Gold button, hover", textToken: "--brand-primary", onToken: "--brand-gold-light" },
  { text: "Success", on: "Card", textToken: "--status-success", onToken: "--surface" },
  { text: "Warning", on: "Card", textToken: "--status-warning", onToken: "--surface" },
  { text: "Error", on: "Card", textToken: "--status-error", onToken: "--surface" },
  { text: "Info", on: "Card", textToken: "--status-info", onToken: "--surface" },
  { text: "Button text", on: "Remove button, hover", textToken: "--brand-primary", onToken: "--status-error" },
];

export { hexOf };
