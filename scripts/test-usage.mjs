// Forces every branch of the free-plan request alert (usage.mjs): quiet days,
// each warning alone, both together, a failed count, and no mail binding.
//   node scripts/test-usage.mjs
import { usageVerdict, buildUsageEmail, runUsageAlert } from "../cloudflare-sync-worker/src/usage.mjs";

let failures = 0;
const ok = (label, cond) => { console.log(`${cond ? "PASS" : "FAIL"}  ${label}`); if (!cond) failures += 1; };

ok("quiet day sends nothing", usageVerdict({ yesterday: 20000, today: 9000 }).length === 0);
ok("yesterday at 70% warns", usageVerdict({ yesterday: 70000, today: 0 }).length === 1);
ok("yesterday at 69,999 stays quiet", usageVerdict({ yesterday: 69999, today: 0 }).length === 0);
ok("today at 50% by 13:00 warns", usageVerdict({ yesterday: 0, today: 50000 }).length === 1);
ok("both warn together", usageVerdict({ yesterday: 80000, today: 60000 }).length === 2);
ok("a missing count is not a warning", usageVerdict({ yesterday: undefined, today: undefined }).length === 0);
ok("email names the percentage", buildUsageEmail(usageVerdict({ yesterday: 85000 })).html.includes("85%"));

// The whole run against a stand-in GraphQL API and mailer.
const fakeFetch = (totals) => async (_url, init) => {
  const q = JSON.parse(init.body).query;
  const n = q.includes('datetime_geq:"2026-12-10T00:00') ? totals.today : totals.yesterday;
  return new Response(JSON.stringify({ data: { viewer: { accounts: [{ w: [{ sum: { requests: n, errors: 0 }, dimensions: { scriptName: "x" } }] }] } } }));
};
const sent = [];
const env = { CF_ANALYTICS_TOKEN: "t", CF_ACCOUNT_ID: "a", ADMIN_EMAIL: {} };
const mail = async (_env, m) => sent.push(m);
const now = new Date("2026-12-10T13:00:00Z");
let r = await runUsageAlert(env, now, fakeFetch({ yesterday: 90000, today: 1000 }), mail);
ok("busy yesterday sends one email", r.sent === true && r.yesterday === 90000 && sent.length === 1);
r = await runUsageAlert(env, now, fakeFetch({ yesterday: 1000, today: 1000 }), mail);
ok("quiet run sends nothing", r.sent === false && sent.length === 1);
r = await runUsageAlert(env, now, fakeFetch({ yesterday: 1000, today: 55000 }), mail);
ok("busy morning sends one email", r.sent === true && r.today === 55000 && sent.length === 2);
r = await runUsageAlert({ ...env, CF_ANALYTICS_TOKEN: "" }, now, fakeFetch({}), mail);
ok("no token is reported, not thrown", typeof r.error === "string");
r = await runUsageAlert({ CF_ANALYTICS_TOKEN: "t" }, now, fakeFetch({}));
ok("no mail binding skips", r.skipped === "no ADMIN_EMAIL binding");

if (failures) { console.log(`\n${failures} failed`); process.exit(1); }
console.log("\nall passed");
