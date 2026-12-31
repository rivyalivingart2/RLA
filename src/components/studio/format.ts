/** Dates in Studio are shown in Indian time, the same for everyone. */
const dateTimeFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" });

export const dateTime = (value: Date) => dateTimeFormat.format(value);
/** A calendar date stored as YYYY-MM-DD. */
export const calendarDate = (value: string) => dateFormat.format(new Date(`${value}T00:00:00Z`));
