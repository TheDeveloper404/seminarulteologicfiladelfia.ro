const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

// Verificare server-side a token-ului Cloudflare Turnstile (anti-bot pe login admin/student).
// Dacă TURNSTILE_SECRET_KEY nu e setat: în dev local (fără cont Cloudflare Turnstile
// configurat) verificarea e sărită, ca să nu blocheze dezvoltarea. În producție însă eșuează
// ÎNCHIS (audit 2026-08-19, SEC-002) — dacă variabila dispare accidental la un deploy/edit de
// .env, login-ul se blochează vizibil (500) în loc să continue silențios fără protecție
// anti-bot, exact controlul pe care se bazează rate-limiting-ul din SEC-001.
export async function verifyTurnstileToken(
  token: string | null,
  ip: string
): Promise<boolean> {
  const secretKey = process.env.TURNSTILE_SECRET_KEY;
  if (!secretKey) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("TURNSTILE_SECRET_KEY lipsă în producție — verificare anti-bot obligatorie.");
    }
    return true;
  }
  if (!token) return false;

  const response = await fetch(VERIFY_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ secret: secretKey, response: token, remoteip: ip }),
  });

  // Cloudflare a raspuns de doua ori cu o pagina HTML in loc de JSON (18.12 si 29.12.2026).
  // `response.json()` arunca atunci, iar login-ul dadea eroare de server. Un raspuns care nu e
  // JSON valid inseamna verificare esuata: login-ul e refuzat cu mesajul normal („reincearca”).
  // Logam codul HTTP si tipul raspunsului, ca sa vedem data viitoare ce a trimis Cloudflare.
  let data: { success?: unknown } | null;
  try {
    data = (await response.json()) as { success?: unknown } | null;
  } catch {
    console.error(
      JSON.stringify({
        type: "turnstile_invalid_response",
        status: response.status,
        contentType: response.headers.get("content-type"),
        at: new Date().toISOString(),
      })
    );
    return false;
  }
  return data?.success === true;
}
