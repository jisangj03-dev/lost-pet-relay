// Smoke check: each desk's feed answers and the search filters work. node kit/smoke.mjs
import assert from "node:assert/strict";
const sites = { "king-county": { species: "dog", words: "black white chest collar" }, "austin-shelter": { species: "dog", area: "78744" }, "austin-311": { area: "78744" } };
for (const [site, args] of Object.entries(sites)) {
  const { Desk } = await import(new URL(`../sites/${site}/js/desk.js`, import.meta.url));
  const r = await Desk.search(args);
  assert.equal(r.ok, true, site);
  assert.ok(r.records_in_window > 0, `${site} has records`);
  for (const rec of r.records) assert.ok(rec.id && rec.date, `${site} record shape`);
  const one = r.records[0] && await Desk.getRecord({ id: r.records[0].id });
  assert.ok(!one || one.ok, `${site} getRecord`);
  assert.equal((await Desk.search({ since: "2001-01-01" })).ok, false, "old since refused");
  console.log(site, r.records_in_window, r.matching, JSON.stringify(r.records[0]).slice(0, 260), one?.status ? JSON.stringify(one.status) : "");
}
