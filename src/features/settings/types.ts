/**
 * What both forms of the Settings screen (the contact details and the
 * announcement) get back from the server. Nothing here needs the server.
 *
 * `fields` says what is wrong, each sentence under the name of its field.
 * `conflict`: someone else changed the same values after the form was opened,
 * so nothing was written: who, and when (ISO time). "Save mine anyway" sends
 * `overwrite: true`. `loggedOut` comes with a refusal when the login has ended.
 */
export type SettingsAnswer<Field extends string = string> =
  | { done: string }
  | { error: string; fields?: Partial<Record<Field, string>>; conflict?: { by: string; at: string }; loggedOut?: true };
