// Retrieval check on real outcomes. node kit/eval.mjs [days]
// Austin publishes which animals were "Reclaimed" (went home to their owner). For each reclaimed
// stray or officer-picked-up dog or cat taken in during the window, we search the Austin desk with
// species, an area, a date two days before intake, and a description.
// The record that went home is the right answer; we report where it ranks.
// Runs per animal:
//   zip   none:    the ZIP where it was found, no words (newest first, the baseline)
//   zip   agency:  the ZIP, the agency's own breed and colors (best case)
//   zip   rules:   the ZIP, a paraphrase by the fixed rules below (nicknames, colors in another order)
//   city  rules:   the same paraphrase, but only "Austin" as the area: an owner does not know where it was found
//   city  colors:  only "Austin" and the colors in plain words, no breed (the hardest)
//   check rules:   what Check now sends: no area (all of the desk's records), strays and officer pickups,
//                  near = the ZIP (standing in for the owner's home ZIP: it only sorts), sex, the paraphrase
//   check colors:  the same, with only the colors in plain words
//   check no ZIP:  check rules without near, for an owner whose ZIP is not where the animal was found
//   check name:    check colors plus the name it went home under (standing in for the name the owner knows),
//                  only for animals that went home with a name; it measures how much a name helps
// The rules are ours. Their nicknames are also in the desk's synonym table (desk.js), so the "rules" runs test
// that table, not real owner language; Austin publishes no owners' lost reports to test against.
import { Desk } from "../sites/austin-shelter/js/desk.js";
const hasName = (n) => !/^(unknown|none|no name|n\/a)?$/i.test(String(n || "").replace(/^\*/, "").trim());

const days = Number(process.argv[2]) || 30;
const from = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
const get = async (u) => (await fetch(u)).json();
// One read of the feed per since date, shared by all runs (the desk itself reads it on every search).
const cache = new Map();
const fetchSince = Desk.fetchSince.bind(Desk);
Desk.fetchSince = (since) => { if (!cache.has(since)) cache.set(since, fetchSince(since)); return cache.get(since).then((rows) => rows.map((r) => ({ ...r }))); };

const outs = await get(`https://datahub.austintexas.gov/resource/gsvs-ypi7.json?$where=${encodeURIComponent(`outcome_status='Reclaimed' and intake_date >= '${from}T00:00:00' and type in('Dog','Cat')`)}&$limit=500`);
const ids = [...new Set(outs.map((o) => o.animal_id))];
// The name the animal went home under: it stands in for the name its owner knows.
const homeName = Object.fromEntries(outs.filter((o) => hasName(o.name)).map((o) => [o.animal_id, o.name.replace(/^\*/, "")]));
const intakes = [];
for (let i = 0; i < ids.length; i += 100) {
  const list = ids.slice(i, i + 100).map((id) => `'${id}'`).join(",");
  intakes.push(...(await get(`https://datahub.austintexas.gov/resource/pyqf-r2dc.json?$where=${encodeURIComponent(`animal_id in(${list})`)}&$order=source_date%20DESC&$limit=1000`)));
}
const latest = {};
for (const r of intakes) latest[r.animal_id] ||= r;

const NICK = [[/pit bull|staffordshire/i, "pittie"], [/labrador/i, "lab"], [/german shepherd/i, "shepherd"], [/siberian husky/i, "husky"], [/domestic (short|medium|long)hair/i, "house cat"], [/chihuahua/i, "chi"]];
const COLOR = { brown: "chocolate", gray: "grey", tan: "fawn", cream: "white", orange: "ginger" };
const ownerWords = (r) => {
  const nick = NICK.find(([re]) => re.test(r.primary_breed || ""));
  const breed = nick ? nick[1] : (r.primary_breed || "").toLowerCase().replace(/\bmix\b/, "");
  const colors = [...new Set([r.secondary_color, r.primary_color].filter(Boolean))].map((c) => c.toLowerCase().split(" ").map((w) => COLOR[w] || w).join(" "));
  return `${colors.join(" and ")} ${breed} mix`;
};
const agencyWords = (r) => `${r.primary_breed || ""} ${r.primary_color || ""} ${r.secondary_color || ""}`;

const plainColors = (r) => [...new Set([r.primary_color, r.secondary_color].filter(Boolean))].map((c) => c.toLowerCase()).join(" and ");
const runs = { "zip none": [], "zip agency": [], "zip rules": [], "city rules": [], "city colors": [], "check rules": [], "check colors": [], "check no ZIP": [], "check name": [] };
let sameName = 0, named = 0;
let skipped = 0;
for (const id of ids) {
  const r = latest[id];
  const zip = r && (r.found_address || "").match(/\b(\d{5})\b(?!.*\b\d{5}\b)/)?.[1];
  if (!r || !zip || !["Stray", "ACO - Impound"].includes(r.source_name)) { skipped++; continue; }
  const since = new Date(Date.parse(String(r.source_date).slice(0, 19) + "Z") - 2 * 86400000).toISOString().slice(0, 10);
  const check = { kind: "stray, aco - impound", near: zip, sex: (r.sex || "").match(/\b(male|female)\b/i)?.[1]?.toLowerCase() };
  for (const [run, area, words, extra] of [["zip none", zip, ""], ["zip agency", zip, agencyWords(r)], ["zip rules", zip, ownerWords(r)], ["city rules", "Austin", ownerWords(r)], ["city colors", "Austin", plainColors(r)], ["check rules", "", ownerWords(r), check], ["check colors", "", plainColors(r), check], ["check no ZIP", "", ownerWords(r), { ...check, near: "" }]]) {
    const res = await Desk.search({ since, species: r.type, area, words, limit: 50, ...extra });
    const rank = res.ok ? res.records.findIndex((x) => x.id === id) + 1 : 0;
    runs[run].push({ id, rank, of: res.pass_filters, words });
  }
  const name = homeName[id];
  if (name) {
    named++;
    if ((r.name_at_intake || "").replace(/^\*/, "").trim().toLowerCase() === name.trim().toLowerCase()) sameName++;
    const res = await Desk.search({ since, species: r.type, words: `${name} ${plainColors(r)}`, limit: 50, ...check });
    runs["check name"].push({ id, rank: res.ok ? res.records.findIndex((x) => x.id === id) + 1 : 0, of: res.pass_filters, words: `${name} ${plainColors(r)}` });
  }
}
const pct = (a, n) => (a.length ? `${Math.round((100 * a.filter((x) => x.rank && x.rank <= n).length) / a.length)}%` : "-");
console.log(`Austin, reclaimed strays and officer pickups taken in since ${from}: ${runs["zip none"].length} animals (${skipped} skipped: no ZIP, or not a stray or officer pickup).`);
for (const [run, a] of Object.entries(runs)) {
  const ranks = a.filter((x) => x.rank).map((x) => x.rank).sort((p, q) => p - q);
  console.log(`${run.padEnd(12)}: top 1 ${pct(a, 1)}, top 5 ${pct(a, 5)}, not in first 50 ${a.filter((x) => !x.rank).length}; median rank ${ranks[Math.floor(ranks.length / 2)] || "-"}; median candidates ${a.map((x) => x.of).sort((p, q) => p - q)[Math.floor(a.length / 2)] || "-"}`);
}
console.log(`check name: the name it went home under plus its colors, for the ${named} that went home with a name; the intake already carried that name for ${sameName} of them.`);
console.log("Examples of rule paraphrases:", runs["zip rules"].slice(0, 3).map((x) => `${x.id}: "${x.words}" -> rank ${x.rank || ">50"}`).join("; "));

// How often a name is there in time: strays and officer pickups taken in since the 1st of this month with
// no outcome yet. The feed updates intake rows after intake, so a name can be added later in the stay.
const month = new Date().toISOString().slice(0, 8) + "01";
const held = await get(`https://datahub.austintexas.gov/resource/pyqf-r2dc.json?$where=${encodeURIComponent(`source_date >= '${month}T00:00:00' and source_name in('Stray','ACO - Impound') and type in('Dog','Cat')`)}&$limit=3000`);
const gone = new Set();
const heldIds = [...new Set(held.map((r) => r.animal_id))];
for (let i = 0; i < heldIds.length; i += 100) {
  const list = heldIds.slice(i, i + 100).map((id) => `'${id}'`).join(",");
  (await get(`https://datahub.austintexas.gov/resource/gsvs-ypi7.json?$where=${encodeURIComponent(`animal_id in(${list}) and outcome_date >= '${month}T00:00:00'`)}&$limit=1000`)).forEach((o) => gone.add(o.animal_id));
}
const still = held.filter((r) => !gone.has(r.animal_id));
// Feed times are Austin local time with no zone: compare them with Austin's clock, not this machine's.
const austinNow = Date.parse(new Date().toLocaleString("sv-SE", { timeZone: "America/Chicago" }).replace(" ", "T") + "Z");
const recent = still.filter((r) => austinNow - Date.parse(String(r.source_date).slice(0, 19) + "Z") < 3 * 86400000);
console.log(`Names in custody: of strays and officer pickups taken in since ${month} with no outcome yet, ${still.filter((r) => hasName(r.name_at_intake)).length} of ${still.length} carry a name; of the ${recent.length} taken in during the last 72 hours, ${recent.filter((r) => hasName(r.name_at_intake)).length}.`);
