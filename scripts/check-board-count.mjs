// Fails (exit 1) when the live market board is missing tiles: a count below
// `expected`, or a tile without a real price, usually means a dead symbol
// (the Bulgarian lev sat on the board for ten months after the euro switch).
// The Projects Dashboard runs this from MAINTENANCE.md's `run:`.
const url = "https://happening-now.net/v1/markets/snapshot";
const snap = await (await fetch(url)).json();
const unpriced = snap.items.filter((i) => !Number.isFinite(i.price)).map((i) => i.key);
console.log(`board: ${snap.count} of ${snap.expected} tiles, ${unpriced.length} without a price${unpriced.length ? ": " + unpriced.join(", ") : ""}`);
if (snap.count < snap.expected || unpriced.length) process.exit(1);
