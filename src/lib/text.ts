/**
 * Takes out of typed or pasted text the two things Postgres refuses to keep:
 * the invisible NUL character and half of an emoji. Nothing visible is lost.
 */
export const storableText = (text: string): string => text.replace(/\0|\p{Surrogate}/gu, "");

/**
 * The same for a text that comes with a form. The browser sends every line
 * break as two characters, while the field counted one: without this a text
 * near its limit passes in the browser and is too long for the server.
 */
export const formText = (text: string): string => storableText(text).replace(/\r\n?/g, "\n");

/** The text fields of a form by their names, each as `formText` makes it. */
export const formTexts = (formData: FormData): Record<string, string> => Object.fromEntries([...formData].flatMap(([name, value]) => (typeof value === "string" ? [[name, formText(value)]] : [])));
