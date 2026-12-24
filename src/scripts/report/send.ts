// Sending the report: the validation, one request per press (no retries) and the answer that is shown on the page.
// Nothing from the text is logged.
import { $ } from "@/scripts/lib/dom";
import { L, currentLang } from "@/scripts/lib/i18n";
import { render } from "./render";
import {
  ENDPOINT,
  FIELDS,
  MAX_CONTACT,
  MAX_DESC,
  MAX_TEXT,
  TIMEOUT_MS,
  TOO_LONG,
  cps,
  fieldOf,
  rep,
  type Errors,
  type Outcome,
} from "./state";

/** The name of a failure, when the thrown value has one (a network error or the timeout). */
const nameOf = (err: unknown): string | undefined =>
  typeof err === "object" && err !== null && "name" in err
    ? String(err.name)
    : undefined;

// One request per press. The answers: 202 sent; 429 the daily limit; 400 a field too long (the message goes to that
// field); 503, other 5xx, a network failure or the timeout: no connection.
async function postReport(): Promise<Outcome> {
  const body: Record<string, string> = {
    report: rep.text,
    description: rep.desc,
    locale: currentLang(),
    website: $<HTMLInputElement>("#rp-website")?.value ?? "",
  };
  if (rep.contact.trim()) body.contact = rep.contact.trim();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      credentials: "omit",
      signal: ctrl.signal,
    });
    if (res.status === 202) return "sent";
    if (res.status === 429) return "limit";
    if (res.status === 400) {
      const data: unknown = await res.json().catch(() => ({}));
      const error =
        typeof data === "object" && data !== null
          ? (data as Record<string, unknown>)
          : {};
      if (error.error === "field_too_long")
        return { field: fieldOf(error.field) };
      return "invalid";
    }
    if (res.status >= 500) return "offline";
    return "invalid";
  } catch (err) {
    // The kind of failure only: a network error or the timeout.
    console.warn("report: no connection", nameOf(err));
    return "offline";
  } finally {
    clearTimeout(timer);
  }
}

// Shows the outcome: a too-long field gets its message and the focus; a result paints the page again.
function finish(out: Outcome): void {
  if (typeof out === "object") {
    rep.err = { [out.field]: TOO_LONG[out.field]() };
    rep.status = "idle";
    render();
    $<HTMLElement>(`#rp-${out.field}`)?.focus();
    return;
  }
  rep.status = out;
  render();
  $<HTMLElement>(out === "sent" ? "#rp-done" : "#rp-status")?.focus();
}

/** Validates the form and sends it. The first problem gets the focus; otherwise the page shows that it is sending. */
export function send(): void {
  if (rep.status === "sending") return;
  const e: Errors = {};
  if (!rep.text.trim())
    e.text = L("Pega aquí el reporte de Agio.", "Paste the Agio report here.");
  else if (cps(rep.text) > MAX_TEXT) e.text = TOO_LONG.text();
  if (cps(rep.desc) > MAX_DESC) e.desc = TOO_LONG.desc();
  if (cps(rep.contact) > MAX_CONTACT) e.contact = TOO_LONG.contact();
  rep.err = e;
  const first = FIELDS.find((k) => e[k]);
  if (first) {
    render();
    $<HTMLElement>(`#rp-${first}`)?.focus();
    return;
  }
  rep.status = "sending";
  render();
  $<HTMLElement>("#rp-status")?.focus();
  void postReport().then(finish);
}
