// The page pictures' calendar (assets/page-extras.js): holidays, seasons,
// time of day, US market hours, and which one wins. npm run test:page-extras
import fs from "node:fs";
import vm from "node:vm";

let failures = 0;
const ok = (name, cond) => { console.log(`${cond ? "PASS" : "FAIL"}  ${name}`); if (!cond) failures++; };

const win = { App: { cfg: { timezone: "America/Chicago" } } };
vm.runInNewContext(fs.readFileSync(new URL("../assets/page-extras.js", import.meta.url), "utf8"),
  { window: win, document: { readyState: "complete", querySelector: () => null, querySelectorAll: () => [] }, Intl, Date, Object, String, Math, fetch: () => Promise.reject() });
const X = win.App.pageExtras;
// A moment given as Chicago wall-clock time (CST, UTC-6, in winter; CDT in summer).
const at = (s, off = "-06:00") => new Date(`${s}${off}`);

// NYSE's published calendars.
const y26 = X.nyseDays(2026), y27 = X.nyseDays(2027), y28 = X.nyseDays(2028);
ok("NYSE 2026 closed days", JSON.stringify(y26.closed) === JSON.stringify(["2026-01-01", "2026-01-19", "2026-02-16", "2026-04-03", "2026-05-25", "2026-06-19", "2026-07-03", "2026-09-07", "2026-11-26", "2026-12-25"]));
ok("NYSE 2026 early closes", JSON.stringify(y26.early) === JSON.stringify(["2026-11-27", "2026-12-24"]));
ok("NYSE 2027 closed days", JSON.stringify(y27.closed) === JSON.stringify(["2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31", "2027-06-18", "2027-07-05", "2027-09-06", "2027-11-25", "2027-12-24"]));
ok("NYSE 2027 early close is only the day after Thanksgiving", JSON.stringify(y27.early) === JSON.stringify(["2027-11-26"]));
ok("New Year's on a Saturday is not moved to Friday (2028)", !y28.closed.includes("2027-12-31") && !y28.closed.some((d) => d.endsWith("-01-01")));

// Market sessions (New York time, whatever the reader's zone).
ok("a weekday at 10am New York is open", X.marketSession(new Date("2026-12-15T10:00:00-05:00")) === "open");
ok("8am New York is pre-market", X.marketSession(new Date("2026-12-15T08:00:00-05:00")) === "pre");
ok("5pm New York is after hours", X.marketSession(new Date("2026-12-15T17:00:00-05:00")) === "after");
ok("9pm New York is closed", X.marketSession(new Date("2026-12-15T21:00:00-05:00")) === "closed");
ok("Saturday is closed", X.marketSession(new Date("2026-12-12T11:00:00-05:00")) === "closed");
ok("Good Friday is closed", X.marketSession(new Date("2026-04-03T11:00:00-04:00")) === "closed");
ok("the day after Thanksgiving closes at 1pm", X.marketSession(new Date("2026-11-27T12:30:00-05:00")) === "open" && X.marketSession(new Date("2026-11-27T13:30:00-05:00")) === "after");

// What shows, in order.
const pick = (when, page = "news", set = "gnu", override = null) => X.pick({ now: when, page, set, override });
ok("Christmas Day: the hat, on every page", pick(at("2026-12-25T12:00:00")) === "christmas" && pick(at("2026-12-25T12:00:00"), "markets") === "christmas");
ok("Christmas Eve counts too", pick(at("2026-12-24T12:00:00")) === "christmas");
ok("Thanksgiving is the 4th Thursday", pick(at("2026-11-26T12:00:00")) === "thanksgiving" && pick(at("2026-11-19T12:00:00")) !== "thanksgiving");
ok("a holiday is the reader's date, not New York's", pick(at("2026-10-31T23:30:00", "-05:00")) === "halloween");
ok("an ordinary midday shows the season", pick(at("2026-12-15T12:00:00")) === "fall" && pick(at("2026-12-22T12:00:00")) === "winter");
ok("evening shows dusk, late night shows night, early morning dawn", pick(at("2026-12-15T19:00:00")) === "dusk" && pick(at("2026-12-15T23:00:00")) === "night" && pick(at("2026-12-15T06:00:00")) === "dawn");
ok("Markets shows the market pill instead", pick(at("2026-12-15T10:00:00"), "markets") === "open");
ok("Sunrise gets no hat, no season, only the market pill", pick(at("2026-12-25T12:00:00"), "news", "sunrise") === null
  && pick(at("2026-12-15T12:00:00"), "news", "sunrise") === null && pick(at("2026-12-15T10:00:00"), "markets", "sunrise") === "open");
ok("a set without fittings gets no hat but still the season", pick(at("2026-12-25T12:00:00"), "news", "newset") === "winter");
ok("the admin override wins for its day", pick(at("2026-12-15T12:00:00"), "news", "gnu", { date: "2026-12-15", extra: "halloween" }) === "halloween");
ok("'no extras' clears the day", pick(at("2026-12-25T12:00:00"), "news", "gnu", { date: "2026-12-25", extra: "none" }) === null);
ok("an override for another day is ignored", pick(at("2026-12-15T12:00:00"), "news", "gnu", { date: "2026-12-14", extra: "halloween" }) === "fall");

// Drawing
ok("a hat draws clipped to the picture's corners", /<svg class="pageExtra"[\s\S]*clip-path[\s\S]*rotate\(/.test(X.svg("bluebird", "news", "christmas")));
ok("every hat fits every set's three pictures", ["bluebird", "cardinal", "vixen", "wolf", "gnu", "on-air", "classic"].every((s) => ["news", "weather", "markets"].every((p) => X.svg(s, p, "july4").includes("rotate("))));
ok("nothing to draw gives nothing", X.svg("gnu", "news", "nope") === "");
const up = X.upcoming(at("2026-12-13T12:00:00"), 4);
ok("coming up lists the next dated extras", up.map((u) => u.key).join() === "winter,christmas,newyear,valentine" && up[1].date === "2026-12-24");

console.log(failures ? `\n${failures} check(s) failed` : "\nall passed");
process.exit(failures ? 1 : 0);
