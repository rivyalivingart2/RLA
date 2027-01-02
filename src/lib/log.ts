/** What a failure says of itself without naming what was being saved: the database's own code and words. */
function causeOf(error: unknown): string {
  const source: unknown = error instanceof Error && error.cause ? error.cause : error;
  // Drizzle's own error holds the whole statement with every value in it, in its message as well.
  if (!(source instanceof Error) || "params" in source) return "no more is known";
  const code = "code" in source && typeof source.code === "string" ? ` ${source.code}` : "";
  return `${source.name}${code}: ${source.message}`;
}

/**
 * Notes in the host's log that something failed, and why. Use it wherever a
 * failed statement may hold what a person wrote: the error itself repeats all
 * of it, such as a customer's name, words or phone number, and the log is
 * kept by the host, where nothing can be taken out again.
 */
export function logFailure(what: string, error: unknown): void {
  console.error(`${what} (${causeOf(error)})`);
}
