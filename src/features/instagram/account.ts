/** The name of an account as Instagram writes it, "@name", from the address of its page (Settings). Undefined for any other address. */
export function accountName(address: string | undefined): string | undefined {
  const url = address && URL.canParse(address) ? new URL(address) : undefined;
  if (!url || !/^(www\.|m\.)?instagram\.com$/.test(url.hostname)) return undefined;
  const parts = url.pathname.split("/").filter(Boolean);
  return parts.length === 1 && /^[A-Za-z0-9._]{1,30}$/.test(parts[0]) ? `@${parts[0]}` : undefined;
}
