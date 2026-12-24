// The error report's state and its limits. The state lives here, so the text survives redraws and language changes.
// It is never stored or logged.
import { L } from "@/scripts/lib/i18n";

// The limits of the report service, counted in code points.
export const MAX_TEXT = 20000;
export const MAX_DESC = 2000;
export const MAX_CONTACT = 100;
export const ENDPOINT = "https://vault.agioah.com/v1/reports";
export const TIMEOUT_MS = 20000;

export type Field = "text" | "desc" | "contact";
export const FIELDS: readonly Field[] = ["text", "desc", "contact"];

// The send's result that is kept on the page: "idle" is the form at rest, "sending" the request in flight.
export type Result = "sent" | "limit" | "offline" | "invalid";
export type Status = "idle" | "sending" | Result;
// The outcome of a send: a result, or a field the service found too long.
export type Outcome = Result | { field: Field };

export type Errors = Partial<Record<Field, string>>;

export const rep: {
  text: string;
  desc: string;
  contact: string;
  status: Status;
  err: Errors;
} = {
  text: "",
  desc: "",
  contact: "",
  status: "idle",
  err: {},
};

/** The length in code points, as the service counts it. */
export const cps = (s: string): number => [...s].length;

// The message of each field that is over its limit.
export const TOO_LONG: Readonly<Record<Field, () => string>> = {
  text: () =>
    L(
      "El reporte pasa de 20.000 caracteres.",
      "The report is over 20,000 characters.",
    ),
  desc: () =>
    L(
      "Pasa de 2.000 caracteres. Acórtalo.",
      "It is over 2,000 characters. Shorten it.",
    ),
  contact: () => L("Pasa de 100 caracteres.", "It is over 100 characters."),
};

// The service names a field by its JSON name; the form names it by its id.
const SERVER_FIELD: ReadonlyMap<string, Field> = new Map<string, Field>([
  ["report", "text"],
  ["description", "desc"],
  ["contact", "contact"],
]);

/** The form field of a name the service sent; an unknown name is the text. */
export const fieldOf = (name: unknown): Field =>
  SERVER_FIELD.get(String(name)) ?? "text";

// The first line of an addon report is "Agio 0.12.5" (a version number).
export const isAgio = (t: string): boolean =>
  /^Agio \d+(\.\d+)+/.test(t.trim().split("\n")[0] ?? "");
