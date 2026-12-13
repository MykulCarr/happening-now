// The admin's Upkeep tile (admin round 4, 2026-12-13): when the domains and
// security.txt run out, read live, and "Run now" for a MAINTENANCE.md check
// that is a URL (probe:). The rest of the tile is /admin/build.json, written
// at deploy time (scripts/admin-build-info.mjs).

// Public RDAP, the registry's own record (.net is Verisign's), so no account
// or key is needed and it is what the registry will actually enforce.
const DOMAINS = ["thegnus.net", "happening-now.net"];
const rdap = (d) => `https://rdap.verisign.com/net/v1/domain/${d}`;

async function expiry(domain, fetchImpl) {
  try {
    const res = await fetchImpl(rdap(domain), { headers: { Accept: "application/rdap+json" } });
    if (!res.ok) return { domain, error: `RDAP ${res.status}` };
    const ev = ((await res.json()).events || []).find((e) => e.eventAction === "expiration");
    return ev ? { domain, expires: ev.eventDate } : { domain, error: "no expiry in RDAP" };
  } catch {
    return { domain, error: "RDAP didn't answer" };
  }
}

async function securityTxt(fetchImpl) {
  try {
    const res = await fetchImpl("https://thegnus.net/.well-known/security.txt");
    const m = /^Expires:\s*(\S+)/im.exec(await res.text());
    return m ? { expires: m[1] } : { error: "no Expires line" };
  } catch {
    return { error: "didn't answer" };
  }
}

export async function renewals(fetchImpl = fetch) {
  const [domains, security] = await Promise.all([Promise.all(DOMAINS.map((d) => expiry(d, fetchImpl))), securityTxt(fetchImpl)]);
  return { domains, security };
}

// Our own addresses only, so this can't be used to fetch anything else.
export function probeAllowed(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && /(^|\.)(thegnus\.net|happening-now\.net)$/.test(u.hostname);
  } catch {
    return false;
  }
}

// Passes the way the dashboard's probe does: an HTTP 2xx or 3xx answer.
export async function runProbe(url, fetchImpl = fetch) {
  const t0 = Date.now();
  try {
    const res = await fetchImpl(url, { redirect: "manual", cf: { cacheTtl: 0 } });
    return { ok: res.status >= 200 && res.status < 400, status: res.status, ms: Date.now() - t0 };
  } catch {
    return { ok: false, status: 0, ms: Date.now() - t0 };
  }
}
