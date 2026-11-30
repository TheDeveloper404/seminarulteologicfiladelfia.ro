import { PostHog } from "posthog-node";

let client: PostHog | null = null;

export function getPostHogServer(): PostHog | null {
  if (!process.env.NEXT_PUBLIC_POSTHOG_KEY) return null;

  if (!client) {
    client = new PostHog(process.env.NEXT_PUBLIC_POSTHOG_KEY, {
      // Direct la PostHog, NU prin proxy-ul public (NEXT_PUBLIC_POSTHOG_HOST = e.seminar...): proxy-ul
      // trece prin Cloudflare, iar Bot Fight Mode raspunde cu challenge 403 la cererile venite de pe VPS
      // (toate evenimentele de server s-au pierdut 2026-11-14 → 2026-11-30). Proxy-ul ramane doar pt browser.
      host: "https://eu.i.posthog.com",
      flushAt: 1,
      flushInterval: 0,
    });
  }

  return client;
}

// Eveniment anonim de pe server: fara distinctId (posthog-node pune un uuid aleator si nu creeaza
// persoana), fara geoip. Proprietatile nu contin niciodata nume, email, ID sau IP.
export function trackEvent(event: string, properties?: Record<string, string>): void {
  getPostHogServer()?.capture({ event, properties, disableGeoip: true });
}
