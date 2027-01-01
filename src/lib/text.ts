/**
 * Takes out of typed or pasted text the two things Postgres refuses to keep:
 * the invisible NUL character and half of an emoji. Nothing visible is lost.
 */
export const storableText = (text: string): string => text.replace(/\0|\p{Surrogate}/gu, "");
