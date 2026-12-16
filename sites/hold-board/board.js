// Hold Board: a page that is not the relay and has no agent. It calls the Austin desk's
// search_records through the desk's action bridge, as any website can, and lists the animals
// whose 72-hour stray hold has not ended. It sends no visitor data: only a date, record types and a species.
// A desk returns at most 50 records, so it asks for dogs and cats separately, oldest first: if one answer
// cannot hold them all, the holds that end latest are the ones left out, never the most urgent.
import { DESK } from "./desk.js";
import { ActionBridgeClient } from "./runtime/action-transport.js";

const el = (tag, attrs = {}, text = "") => Object.assign(document.createElement(tag), attrs, text ? { textContent: text } : {});
// The Austin date 72 hours ago: every animal whose hold can still be open was taken in on or after it.
const since = new Date(Date.now() - 72 * 3600000).toLocaleDateString("sv-SE", { timeZone: "America/Chicago" });
const asks = ["dog", "cat"].map((species) => ({ since, kind: "stray, aco - impound", species, oldest_first: true, limit: 50 }));
document.getElementById("desk-link").href = DESK.page;
document.getElementById("request").textContent = `On Load, this page asks ${DESK.origin} for: ${asks.map((a) => `search_records ${JSON.stringify(a)}`).join(" and ")}. The desk reads the City of Austin's open data from your browser.`;

document.getElementById("load").addEventListener("click", async () => {
  const out = document.getElementById("out");
  out.replaceChildren(el("p", { className: "muted" }, "Asking the desk…"));
  const client = new ActionBridgeClient(DESK.bridge, DESK.name);
  const results = [];
  try {
    await client.connect();
    for (const args of asks) results.push(await client.request("execute", { name: "search_records", args, requestId: crypto.randomUUID(), slyData: {} }));
  } catch (error) {
    out.replaceChildren(el("p", { className: "error" }, `The desk did not answer: ${error.message}`));
    return;
  } finally {
    client.dispose();
  }
  const failed = results.find((r) => !r?.ok);
  if (failed) { out.replaceChildren(el("p", { className: "error" }, failed?.reason || "No answer.")); return; }
  const records = results.flatMap((r) => r.records);
  // Still in the hold: no outcome yet and the desk's hold note says the hold "runs to" a time.
  const open = records.filter((r) => !r.status?.outcome_date && /runs to/.test(r.hold_note || "")).sort((a, b) => (`${a.date} ${a.time}` < `${b.date} ${b.time}` ? -1 : 1));
  const read = new Date(results[0].read_at).toLocaleString("en-US", { timeZone: "America/Chicago", dateStyle: "medium", timeStyle: "short" });
  const cut = results.filter((r) => r.pass_filters > r.records.length).map((r) => r.searched.species);
  const head = el("p", { className: "muted" }, `${open.length} of ${records.length} dogs and cats taken in as strays or by officers since ${since} are still inside the hold with no outcome. Source: ${results[0].source}. License: ${results[0].license}. Read ${read}, Austin time.${cut.length ? ` More ${cut.join(" and ")} records exist than one answer holds (50); the newest, whose holds end last, are not listed.` : ""}`);
  const list = el("ol");
  for (const r of open) {
    const li = el("li");
    li.append(el("p", {}, [r.kind_plain, [r.species, r.breed, r.color].filter(Boolean).join(", "), r.name && `name "${r.name}"`, `taken in ${r.date} ${r.time}`, r.area].filter(Boolean).join(" · ")));
    li.append(el("p", { className: "ends" }, r.hold_note));
    const foot = el("p", {}, `ID ${r.id} · `);
    if (/^https:/.test(r.agency_data || "")) foot.append(el("a", { href: r.agency_data, rel: "noopener" }, "Raw record"));
    li.append(foot);
    list.append(li);
  }
  out.replaceChildren(head, open.length ? list : el("p", {}, "No animal in the window is still inside the hold."));
});
