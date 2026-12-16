// Smoke check: each desk's feed answers and the search filters work. node kit/smoke.mjs
import assert from "node:assert/strict";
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
  if (args.species) for (const rec of r.records) assert.ok(["dog", "puppy"].includes(rec.species.toLowerCase()), `${site} species is strict`);
  if (site === "austin-shelter" || site === "sonoma") assert.ok(r.records.every((x) => x.status), "outcomes attached");
  if (site === "austin-311") assert.equal((await Desk.search({ species: "dog" })).records.some((x) => x.species !== "Dog"), false, "311 dog search has only dogs");
  console.log(site, r.records_in_window, r.pass_filters, r.share_a_word, JSON.stringify(r.records[0]).slice(0, 300), one?.record?.status ? JSON.stringify(one.record.status) : "");
}
