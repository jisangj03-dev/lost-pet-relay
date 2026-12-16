// The counts in the README and story, from the agencies' own feeds. node kit/counts.mjs [from] [to]
// Default window: 2026-11-16 00:00 to 2026-12-16 00:00 (feed local time). Each line prints its query.
const from = process.argv[2] || "2026-11-16", to = process.argv[3] || "2026-12-16";
const q = async (feed, select, where, group) => {
  const url = `${feed}?$select=${encodeURIComponent(select)}&$where=${encodeURIComponent(where)}${group ? `&$group=${encodeURIComponent(group)}` : ""}`;
  console.log(`  ${decodeURIComponent(url)}`);
  return (await fetch(url)).json();
};
const win = (f) => `${f} >= '${from}T00:00:00' and ${f} < '${to}T00:00:00'`;

const loose = await q("https://datahub.austintexas.gov/resource/xwdj-i9he.json", "count(*)", `${win("sr_created_date")} and sr_type_desc = 'Animal Protection - Loose Dog'`);
console.log(`Austin 311 "Loose Dog" reports: ${loose[0].count}`);
const intake = await q("https://datahub.austintexas.gov/resource/pyqf-r2dc.json", "count(*)", `${win("source_date")} and type in('Dog','Puppy') and source_name in('Stray','ACO - Impound')`);
console.log(`Austin Animal Center dogs and puppies taken in as strays or by officers: ${intake[0].count}`);
const kc = await q("https://data.kingcounty.gov/resource/yaai-7frk.json", "record_type, count(*)", win("date"), "record_type");
console.log(`King County records by type: ${kc.map((r) => `${r.record_type} ${r.count}`).join(", ")}`);
const so = await q("https://data.sonomacounty.ca.gov/resource/924a-vesw.json", "count(*)", `${win("intake_date")} and type = 'DOG' and intake_type = 'STRAY'`);
console.log(`Sonoma County stray dogs taken in: ${so[0].count}`);

// Same block: of those dog intakes whose place gives a hundred block, how many had a 311 loose-animal report on
// that block in the 72 hours before intake (relay/js/join.js, the rule Check now uses on what the desks return).
const { ADAPTERS: A1 } = await import("../sites/austin-shelter/js/desk.js");
const { ADAPTERS: A2 } = await import("../sites/austin-311/js/desk.js");
const { blockKey, sameBlockLinks } = await import("../relay/js/join.js");
const before = new Date(Date.parse(`${from}T00:00:00Z`) - 3 * 86400000).toISOString().slice(0, 10);
const rows = async (feed, where) => (await fetch(`${feed}?$where=${encodeURIComponent(where)}&$limit=50000`)).json();
const dogs = (await rows("https://datahub.austintexas.gov/resource/pyqf-r2dc.json", `${win("source_date")} and type in('Dog','Puppy') and source_name in('Stray','ACO - Impound')`)).map((r) => A1.austin_intake.normalize(r)).filter((r) => blockKey(r.area));
const sightings = (await rows("https://datahub.austintexas.gov/resource/xwdj-i9he.json", `sr_created_date >= '${before}T00:00:00' and sr_created_date < '${to}T00:00:00' and ${A2.austin_311.baseWhere}`)).map((r) => A2.austin_311.normalize(r));
const { pairs } = sameBlockLinks([{ desk: { name: "311", custody: false }, records: sightings }, { desk: { name: "intake", custody: true }, records: dogs }]);
const linked = new Set(pairs.map((p) => p.taken.r.id));
console.log(`Same block: of ${dogs.length} of those dog intakes whose place gives a block, ${linked.size} had a 311 report on that block in the 72 hours before (${sightings.length} 311 reports read from ${before}).`);
for (const id of [...linked].sort().slice(-3)) console.log(`  e.g. intake ${id}: ${pairs.filter((p) => p.taken.r.id === id).map((p) => `${p.seen.r.id} ${p.gap} before`).join("; ")}`);
