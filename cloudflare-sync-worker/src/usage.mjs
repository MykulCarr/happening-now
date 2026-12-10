// Emails Mike when Worker requests near the free plan's 100,000 a day.
//
// Cloudflare offers no usage alert on the free plan, and the day the limit
// is hit every /v1 call (news, prices, weather alerts) fails until 00:00
// UTC. It rides on the daily 13:00 UTC cron like reminders.mjs, so it asks
// two questions once a day:
//   - did yesterday (a whole UTC day) use 70% or more?
//   - has today already used 50% by 13:00 UTC, which is on pace for ~90%?
// Either one sends one email that day. The verdict is a pure function so
// `npm run test:usage` can force every branch.
import { workersRequests } from "./cf-analytics.mjs";
import { sendHtmlMail } from "./mailer.mjs";

export const LIMIT = 100000;
export const YESTERDAY_WARN = 0.7;
export const TODAY_WARN = 0.5;

export function usageVerdict({ yesterday, today, limit = LIMIT }) {
  const reasons = [];
  if (Number.isFinite(yesterday) && yesterday >= limit * YESTERDAY_WARN) {
    reasons.push(`Yesterday used ${yesterday.toLocaleString("en-US")} requests, ${pct(yesterday, limit)} of the free ${limit.toLocaleString("en-US")}.`);
  }
  if (Number.isFinite(today) && today >= limit * TODAY_WARN) {
    reasons.push(`Today has already used ${today.toLocaleString("en-US")}, ${pct(today, limit)}, by 13:00 UTC.`);
  }
  return reasons;
}

const pct = (n, limit) => `${Math.round((n / limit) * 100)}%`;

export function buildUsageEmail(reasons) {
  const items = reasons.map((r) => `<li style="margin:6px 0">${r}</li>`).join("");
  const html = `<div style="max-width:900px;font:14px system-ui;color:#111">
    <h1 style="font-size:18px">Happening Now — Worker requests near the free limit</h1>
    <ul style="padding-left:18px">${items}</ul>
    <p>At 100,000 in one UTC day, news, prices and weather alerts stop until 00:00 UTC.
    What to do: look at the admin page's Status tile (which Worker is busy), and if it is real readers,
    switch to Workers Paid ($5 a month) in the Cloudflare dashboard (see YOUR-TURN.md).</p>
    <p style="color:#777;font-size:12px">From usage.mjs, on the daily cron. Nothing has been changed automatically.</p>
  </div>`;
  return { subject: "Happening Now: Worker requests near the free daily limit", html };
}

// Best-effort, like runReminders: every failure comes back as a value.
export async function runUsageAlert(env, now = new Date(), fetchImpl = fetch, send = sendHtmlMail) {
  try {
    if (!env.ADMIN_EMAIL) return { skipped: "no ADMIN_EMAIL binding" };
    const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const yesterdayStart = new Date(todayStart.getTime() - 86400000);
    const [y, t] = await Promise.all([
      workersRequests(env, yesterdayStart, new Date(todayStart.getTime() - 1), fetchImpl),
      workersRequests(env, todayStart, now, fetchImpl),
    ]);
    if (y.error && t.error) return { error: y.error };
    const reasons = usageVerdict({ yesterday: y.total, today: t.total });
    if (!reasons.length) return { yesterday: y.total, today: t.total, sent: false };
    await send(env, buildUsageEmail(reasons));
    return { yesterday: y.total, today: t.total, sent: true };
  } catch (err) {
    return { error: err?.message || String(err) };
  }
}
