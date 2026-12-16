// Retrieval check on real outcomes. node kit/eval.mjs [days]
// Austin publishes which animals were "Reclaimed" (went home to their owner). For each reclaimed
// stray or officer-picked-up dog or cat taken in during the window, we search the Austin desk the way an owner would:
// species, the ZIP where it was found, a date two days before intake, and a description.
// The record that went home is the right answer; we report where it ranks.
// Three runs per animal: no words (newest first, the baseline), the agency's own words (best case), and an owner's paraphrase
// built by fixed rules below (nicknames, colors in another order). The rules are ours, written
// before the run; they are not real owner reports, which Austin does not publish.
import { Desk } from "../sites/austin-shelter/js/desk.js";

const days = Number(process.argv[2]) || 30;
const from = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
const get = async (u) => (await fetch(u)).json();

const outs = await get(`https://datahub.austintexas.gov/resource/gsvs-ypi7.json?$where=${encodeURIComponent(`outcome_status='Reclaimed' and intake_date >= '${from}T00:00:00' and type in('Dog','Cat')`)}&$limit=500`);
const ids = [...new Set(outs.map((o) => o.animal_id))];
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

const runs = { none: [], agency: [], owner: [] };
let skipped = 0;
for (const id of ids) {
  const r = latest[id];
  const zip = r && (r.found_address || "").match(/\b(\d{5})\b(?!.*\b\d{5}\b)/)?.[1];
  if (!r || !zip || !["Stray", "ACO - Impound"].includes(r.source_name)) { skipped++; continue; }
  const since = new Date(Date.parse(r.source_date) - 2 * 86400000).toISOString().slice(0, 10);
  for (const [run, words] of [["none", ""], ["agency", agencyWords(r)], ["owner", ownerWords(r)]]) {
    const res = await Desk.search({ since, species: r.type, area: zip, words, limit: 50 });
    const rank = res.ok ? res.records.findIndex((x) => x.id === id) + 1 : 0;
    runs[run].push({ id, rank, of: res.pass_filters, words });
  }
}
const pct = (a, n) => (a.length ? `${Math.round((100 * a.filter((x) => x.rank && x.rank <= n).length) / a.length)}%` : "-");
console.log(`Austin, reclaimed strays and officer pickups taken in since ${from}: ${runs.owner.length} animals (${skipped} skipped: no ZIP, or not a stray or officer pickup).`);
for (const [run, a] of Object.entries(runs)) {
  const ranks = a.filter((x) => x.rank).map((x) => x.rank).sort((p, q) => p - q);
  console.log(`${run.padEnd(6)} words: top 1 ${pct(a, 1)}, top 5 ${pct(a, 5)}, not in first 50 ${a.filter((x) => !x.rank).length}; median rank ${ranks[Math.floor(ranks.length / 2)] || "-"}; median candidates ${a.map((x) => x.of).sort((p, q) => p - q)[Math.floor(a.length / 2)] || "-"}`);
}
console.log("Examples of owner words:", runs.owner.slice(0, 3).map((x) => `${x.id}: "${x.words}" -> rank ${x.rank || ">50"}`).join("; "));
