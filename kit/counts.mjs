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
