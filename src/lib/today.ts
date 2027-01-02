/** The date in India, as YYYY-MM-DD: days are counted where the studio is. Without a moment it is today's. Nothing here needs the server. */
export const todayInIndia = (moment = new Date()): string => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(moment);
