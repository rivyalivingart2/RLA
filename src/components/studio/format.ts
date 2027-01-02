/** Dates in Studio are shown in Indian time, the same for everyone. */
const dateTimeFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" });
const longFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeZone: "UTC" });

/** A date with its time, such as "1 Jan 2027, 10:55 am". Only the comma may end a line, so neither the date nor the time is split on a phone. */
export const dateTime = (value: Date) => {
  const [date, time] = dateTimeFormat.format(value).split(", ");
  return [date, time].map((part) => part.replace(/\s/g, "\u00a0")).join(", ");
};
/** A calendar date stored as YYYY-MM-DD. */
export const calendarDate = (value: string) => dateFormat.format(new Date(`${value}T00:00:00Z`));
/** The same with the month written out: "9 January 2027". */
export const longDate = (value: string) => longFormat.format(new Date(`${value}T00:00:00Z`));

/** A number with its noun: counted(1, "product", "products") is "1 product", counted(40, "product", "products") is "40 products". */
export const counted = (count: number, one: string, many: string) => `${count.toLocaleString("en-IN")} ${count === 1 ? one : many}`;

export const MB = 1024 * 1024;
/** A file's size in words: "640 KB", "2.4 MB", "24 MB". */
export const fileSize = (bytes: number) => (bytes < MB ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${bytes < 10 * MB ? Number((bytes / MB).toFixed(1)) : Math.round(bytes / MB)} MB`);

/** A title to be used inside a sentence or a question of Studio: without the mark at its own end, as in "A piece, shaped together." */
export const withoutEnd = (title: string) => title.replace(/[.?!\s]+$/, "");
