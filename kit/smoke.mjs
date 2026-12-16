// Smoke check: each desk's feed answers and the search filters work. node kit/smoke.mjs
import assert from "node:assert/strict";
import { personalData, fitWords } from "../relay/js/guard.js";
{
  // A long description is cut to whole words that fit, and the rest is reported, not sent.
  const long = "Rocky. Black lab mix, white patch on the chest, thin tail, green collar, about 1½ years old, ".repeat(3).trim();
  const f = fitWords(long, 80);
  assert.ok(f.words.length <= 80 && f.words.length > 60 && long.startsWith(f.words) && `${f.words} ${f.dropped}` === long, "fitWords keeps whole words and reports the rest");
}
for (const t of ["lost near 1200 E 7th St", "4500 S Congress", "1200 block of E 7th Street", "985 112 003 456 789", "chip 985112003456789", "call 512-555-0100", "me@example.com", "6800 MC NEIL DR"]) assert.ok(personalData(t), `guard refuses: ${t}`);
for (const t of ["Black and white pittie mix, white chest, about 2 years", "78702, Austin", "husky black tan", "20 lb, 3 legs, blue collar"]) assert.equal(personalData(t), "", `guard passes: ${t}`);
const sites = { "king-county": { species: "dog", words: "black white chest collar" }, "austin-shelter": { species: "dog", area: "78744", words: "pittie" }, "austin-311": { area: "78744" }, sonoma: { species: "dog", area: "Santa Rosa", words: "husky black tan" } };
for (const [site, args] of Object.entries(sites)) {
  const { Desk } = await import(new URL(`../sites/${site}/js/desk.js`, import.meta.url));
  const { DeskPage } = await import(new URL(`../sites/${site}/js/app.js`, import.meta.url));
  for (const m of ["search", "getRecord", "render"]) assert.equal(typeof DeskPage?.prototype[m], "function", `${site} page has ${m}`);
  const r = await Desk.search(args);
  assert.equal(r.ok, true, site);
  assert.ok(r.records_in_window > 0, `${site} has records`);
  for (const rec of r.records) assert.ok(rec.id && rec.date, `${site} record shape`);
  const one = r.records[0] && await Desk.getRecord({ id: r.records[0].id });
  assert.ok(!one || one.ok, `${site} getRecord`);
  assert.equal((await Desk.search({ since: "2001-01-01" })).ok, false, "old since refused");
  if (args.species) for (const rec of r.records) assert.ok(["dog", "puppy", ""].includes(rec.species.toLowerCase()), `${site} species is strict (blank kept)`);
  if (site === "austin-shelter" || site === "sonoma") assert.ok(r.records.every((x) => x.status), "outcomes attached");
  if (site === "austin-311") assert.equal((await Desk.search({ species: "dog" })).records.some((x) => !["Dog", ""].includes(x.species)), false, "311 dog search has only dogs and found-animal requests");
  if (site === "austin-311") { const fa = await Desk.search({ species: "cat", kind: "found animal assistance" }); assert.ok(fa.records.every((x) => x.kind === "found animal assistance"), "311 found-animal requests pass a cat search"); }
  if (site === "austin-shelter") { const o = (await Desk.search({ species: "dog", oldest_first: true, limit: 5 })).records; assert.ok(o.every((x, i) => !i || `${o[i - 1].date} ${o[i - 1].time}` <= `${x.date} ${x.time}`), "oldest_first sorts ties oldest first"); }
  console.log(site, r.records_in_window, r.pass_filters, r.share_a_word, JSON.stringify(r.records[0]).slice(0, 300), one?.record?.status ? JSON.stringify(one.record.status) : "");
}
