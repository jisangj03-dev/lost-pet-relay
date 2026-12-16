// Lost Pet Relay page: the visitor's report and watch list live only in this browser
// (localStorage). The assistant reads the report with get_report and asks the shelter
// desks of the report's region, each after the visitor agrees on a consent card.
import { DESKS } from "./desks.js";
import { sameBlockLinks } from "./join.js";
import { personalData, fitWords, unknownIds } from "./guard.js";

const KEY = "lost-pet-relay:v1";
// Each agency's clock: holds and read times are shown in the region's own time, not the visitor's.
const TIME_ZONE = { austin_shelter: "America/Chicago", austin_311: "America/Chicago", king_county: "America/Los_Angeles", sonoma: "America/Los_Angeles" };
const at = (date, id) => new Date(date).toLocaleString("en-US", { timeZone: TIME_ZONE[id], year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" });
// What each request field means, in plain words, next to the exact value the desk receives.
const PLAIN = { since: "records dated on or after", near: "sorts this place first; does not filter", words: "your description", sex: "", species: "",
  kind: { "stray, aco - impound": "strays and officer pickups", "lost": "owners' lost reports", "found, adoptable": "found and adoptable animals", "loose animal not dog, found animal assistance": "loose animals other than dogs, and found-animal calls" } };
const gloss = (k, v) => { const g = typeof PLAIN[k] === "object" ? PLAIN[k][v] : PLAIN[k]; return g ? ` (${g})` : ""; };
const REGIONS = {
  austin: { label: "Austin and Travis County, Texas", desks: ["austin_shelter", "austin_311"] },
  king_county: { label: "King County, Washington (outside the City of Seattle)", desks: ["king_county"] },
  sonoma: { label: "Sonoma County, California", desks: ["sonoma"] },
};

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || { report: null, watch: [], version: 0 };
  } catch {
    return { report: null, watch: [], version: 0 };
  }
}

function el(tag, attrs = {}, text = "") {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text) node.textContent = text;
  return node;
}

class RelayPage {
  constructor() {
    this.state = load();
    this.form = document.querySelector("#report");
    this.form.addEventListener("submit", (event) => {
      event.preventDefault();
      const result = this.saveReport(Object.fromEntries(new FormData(this.form)));
      document.querySelector("#report-status").textContent = result.ok ? "Saved in this browser. Press \"Check the shelters now\" to ask the desks for your region." : result.reason;
    });
    document.querySelector("#clear").addEventListener("click", () => {
      const r = this.state.report;
      const what = [r ? `your report (${r.mode} ${r.species}, ${r.area}, ${r.date})` : "", `${this.state.watch.length} record(s) on your watch list`].filter(Boolean).join(" and ");
      if (confirm(`Delete ${what} from this browser? This cannot be undone.`)) this.clearMyData();
    });
    document.querySelector("#check").addEventListener("click", () => this.checkNow());
    document.querySelector("#recheck").addEventListener("click", () => this.recheckWatch());
    this.fill();
    this.renderDesks();
    this.render();
  }

  persist() {
    this.state.version += 1;
    localStorage.setItem(KEY, JSON.stringify(this.state));
    this.render();
  }

  /** Check and store the report typed in the form. */
  saveReport(data) {
    const report = {
      mode: data.mode === "found" ? "found" : "lost",
      species: ["dog", "cat"].includes(data.species) ? data.species : "",
      sex: String(data.sex || "").slice(0, 20),
      looks: String(data.looks || "").trim().slice(0, 300),
      date: String(data.date || ""),
      area: String(data.area || "").trim().slice(0, 80),
      region: Object.hasOwn(REGIONS, data.region) ? data.region : "",
    };
    if (!report.species) return { ok: false, reason: "Pick dog or cat." };
    if (!report.looks) return { ok: false, reason: "Describe what the animal looks like." };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(report.date) || new Date(report.date) > new Date()) return { ok: false, reason: "Give the date it went missing or was found, not in the future." };
    if (!report.region) return { ok: false, reason: "Pick the region." };
    if (!report.area) return { ok: false, reason: "Give a ZIP code or city." };
    this.state.report = report;
    this.persist();
    return { ok: true };
  }

  fill() {
    const r = this.state.report;
    if (!r) return;
    for (const [k, v] of Object.entries(r)) {
      const field = this.form.elements[k];
      if (field && !(field instanceof RadioNodeList)) field.value = v;
      else if (field) for (const radio of field) radio.checked = radio.value === v;
    }
  }

  /** What the assistant may know: the report (no personal details are ever asked) and the watch list. */
  getReport() {
    const r = this.state.report;
    const region = r && REGIONS[r.region];
    return {
      report: r,
      region: region ? region.label : null,
      desks_for_region: region ? region.desks.map((id) => ({ name: DESKS[id].name, network_tool: DESKS[id].tool, page: DESKS[id].page, covers: DESKS[id].covers })) : [],
      all_desks: Object.values(DESKS).map((d) => ({ name: d.name, page: d.page })),
      // IDs only: small models answered from full watched records instead of asking the desks (kit/assistant-runs).
      watch_list: this.state.watch.map((w) => ({ desk: w.desk, id: w.id })),
      watch_list_is: "records the visitor saved earlier, not a search: do not present them as what a desk returned",
      // The same requests Check now sends, already under 140 characters and free of contacts and addresses.
      desk_requests: this.plannedSearches().map((p) => ({ network_tool: p.desk.tool, request: this.requestText(p.args) })),
      next_step: region ? "To check the shelters, call each network_tool in desk_requests now, with its request word for word as the request argument. Then answer only from what the desks return." : "",
      version: this.state.version,
      note: r ? "" : "No report saved yet. Ask the visitor for: lost or found, dog or cat, what it looks like, the date, the ZIP or city, and the region (Austin, King County or Sonoma County).",
    };
  }

  /** Add a record a desk returned to the watch list. */
  saveCandidate(args) {
    const desk = Object.values(DESKS).find((d) => d.name === args.desk);
    if (!desk) return { ok: false, reason: `Unknown desk. Use one of: ${Object.values(DESKS).map((d) => d.name).join(", ")}.` };
    if (!/^[A-Za-z0-9-]{3,20}$/.test(args.id || "")) return { ok: false, reason: "Give the record id exactly as the desk returned it." };
    if (this.state.watch.some((w) => w.desk === args.desk && w.id === args.id)) return { ok: false, reason: "Already on the watch list." };
    if (this.state.watch.length >= 20) return { ok: false, reason: "The watch list holds 20 records. Remove one first." };
    if (args.link && !/^https:\/\//.test(args.link)) return { ok: false, reason: "The link must be an https link the desk returned." };
    this.state.watch.push({ desk: args.desk, id: args.id, summary: String(args.summary || "").slice(0, 200), link: args.link || desk.page, saved: new Date().toISOString().slice(0, 10), last: "last" in args ? args.last : null });
    this.persist();
    return { ok: true, watch_list: this.state.watch };
  }

  removeCandidate(args) {
    const before = this.state.watch.length;
    this.state.watch = this.state.watch.filter((w) => !(w.desk === args.desk && w.id === args.id));
    if (this.state.watch.length === before) return { ok: false, reason: "That record is not on the watch list." };
    this.persist();
    return { ok: true, watch_list: this.state.watch };
  }

  /** Read-only check the dialog shows before clear_my_data. */
  checkClear() {
    if (!this.state.report && !this.state.watch.length) return { ok: false, reason: "There is nothing saved in this browser." };
    return { ok: true, report: this.state.report ? `${this.state.report.mode} ${this.state.report.species}, ${this.state.report.date}, ${this.state.report.area}` : "none", watched: this.state.watch.length };
  }

  /** Delete the report and the watch list from this browser. Cannot be undone. */
  clearMyData() {
    const check = this.checkClear();
    if (!check.ok) return check;
    localStorage.removeItem(KEY);
    this.state = { report: null, watch: [], version: this.state.version + 1 };
    this.form.reset();
    this.render();
    return { ok: true, deleted: check };
  }

  /**
   * Checked in code before any consent card, on both paths: the assistant's partner calls
   * (runtime/runner.js calls globalThis.agenticWebRequestGuard) and Check now. A string is a refusal.
   */
  guard(url, text) {
    const refused = personalData(text);
    if (refused) return refused;
    const region = REGIONS[this.state.report?.region];
    if (!region) return "there is no saved report, so no region to ask in; save the report first";
    let origin = "";
    try { origin = new URL(url).origin; } catch { return "the desk address is not valid"; }
    if (!region.desks.some((id) => DESKS[id].origin === origin)) return `that desk does not cover the report's region (${region.label})`;
    return "";
  }

  /** The searches the button sends: one per desk of the report's region, built from the report only. */
  plannedSearches() {
    const r = this.state.report;
    if (!r) return [];
    const since = new Date(Date.parse(r.date) - 2 * 86400000).toISOString().slice(0, 10);
    const parts = r.area.split(",").map((s) => s.trim()).filter(Boolean);
    const sex = (r.sex.match(/\b(male|female)\b/i) || [])[1];
    return REGIONS[r.region].desks.map((id) => {
      const desk = DESKS[id];
      // No area filter: the desk's whole coverage, with the report's place only moving records up.
      // A desk whose feed names only the city gets the city, not the ZIP.
      // The most specific place only: a city would lift every record of a one-city desk.
      const zip = parts.find((p) => /^\d{5}$/.test(p));
      const city = parts.find((p) => !/^\d/.test(p));
      const near = (desk.cityOnly ? city : zip || city) || parts[0];
      const extra = {};
      if (sex) extra.sex = sex.toLowerCase();
      if (desk.custody || r.species === "dog") extra.species = r.species;
      // 311 has no cat type: a cat may be under "Loose Animal Not Dog" or "Found Animal Assistance".
      else extra.kind = "loose animal not dog, found animal assistance";
      if (id === "king_county") extra.kind = r.mode === "found" ? "lost" : "found, adoptable";
      // An owner's search skips animals given up by their owners and returns after adoption.
      if (id === "austin_shelter" && r.mode === "lost") extra.kind = "stray, aco - impound";
      // The description gets what room is left in the request line (requestText) under the 140-character guard;
      // the rest stays here, and the dialog says so. Both paths send these same words.
      const head = Object.entries({ since, near, ...extra }).map(([k, v]) => `${k}: ${v}`).join("; ");
      const { words, dropped } = fitWords(r.looks, 140 - head.length - "; looks: ".length);
      return { id, desk, args: { since, near, words, ...extra }, dropped };
    });
  }

  /** The search as one line of text: what the guard checks on both paths and what the assistant is handed.
   *  plannedSearches already fitted the words to this line, so it is never over 140 characters. */
  requestText(args) {
    const { words, ...facts } = args;
    return Object.entries(facts).map(([k, v]) => `${k}: ${v}`).join("; ") + (words ? `; looks: ${words}` : "");
  }

  /** Ask a desk through its published action bridge (spec: cross-site actions), no AI involved. */
  async callDesk(desk, name, args) {
    const { ActionBridgeClient } = await import("../runtime/action-transport.js");
    const client = new ActionBridgeClient(desk.bridge, desk.name);
    try {
      await client.connect();
      return await client.request("execute", { name, args, requestId: crypto.randomUUID(), slyData: {} });
    } finally {
      client.dispose();
    }
  }

  /** Show exactly what goes to which site and wait for the visitor's yes. */
  askConsent(title, lines, note) {
    return new Promise((resolve) => {
      const dialog = el("dialog", { class: "consent" });
      dialog.append(el("h3", {}, title));
      const list = el("ul");
      for (const line of lines) list.append(el("li", {}, line));
      const yes = el("button", { type: "button" }, "Ask them");
      const no = el("button", { type: "button", class: "link" }, "Cancel");
      const done = (answer) => { dialog.close(); dialog.remove(); resolve(answer); };
      yes.addEventListener("click", () => done(true));
      no.addEventListener("click", () => done(false));
      dialog.addEventListener("cancel", () => done(false));
      dialog.append(list, el("p", { class: "muted" }, note), yes, no);
      document.body.append(dialog);
      dialog.showModal();
    });
  }

  async checkNow() {
    const out = document.querySelector("#results");
    const planned = this.plannedSearches();
    if (!planned.length) { out.replaceChildren(el("p", { class: "muted" }, "Save your report first.")); return; }
    // The same code guard on the same line of text as the assistant's partner calls: nothing is sent if any request fails it.
    const refused = planned.map((p) => [p.desk.name, this.guard(p.desk.bridge, this.requestText(p.args))]).filter(([, why]) => why);
    if (refused.length) {
      out.replaceChildren(el("p", { class: "error" }, `Nothing was sent: ${refused.map(([name, why]) => `the request to ${name} was refused because ${why}`).join("; ")}. Edit "Its name and what it looks like" and save again.`));
      return;
    }
    const lines = planned.map((p) => `${p.desk.name} (${p.desk.origin}) gets only: ${Object.entries(p.args).map(([k, v]) => `${k} "${v}"${gloss(k, v)}`).join(", ")}${p.dropped ? `. Left out to stay under 140 characters: "${p.dropped}"` : ""}`);
    const hosts = [...new Set(planned.map((p) => p.desk.feedHost))].join(" and ");
    if (!(await this.askConsent("Ask these desks?", lines, `Nothing else leaves this page. Each desk runs in your browser: it asks ${hosts} only for records since that date, then filters and sorts them by your report inside this browser, without sending the report on. These are static pages with no backend of ours: the request goes to each desk's frame in this browser, not to a server.`))) return;
    out.replaceChildren(el("p", { class: "muted" }, "Asking the desks…"));
    const answers = await Promise.all(planned.map(async (p) => {
      // One retry: a desk's bridge frame can still be loading right after the page opens.
      for (let attempt = 0; ; attempt++) {
        try { return { p, result: await this.callDesk(p.desk, "search_records", p.args) }; }
        catch (error) { if (attempt) return { p, error }; await new Promise((r) => setTimeout(r, 1500)); }
      }
    }));
    const links = sameBlockLinks(answers.filter((a) => a.result?.ok).map((a) => ({ desk: a.p.desk, records: a.result.records })));
    const blocks = answers.map((a) => a.error ? el("p", { class: "error" }, `${a.p.desk.name} did not answer: ${a.error.message}`) : this.renderDeskResult(a.p, a.result, links.notes));
    if (links.pairs.length) {
      // Cross-desk: a loose-animal report, then an animal taken in on the same block soon after, among all records returned (not only the first five).
      const box = el("div", { class: "desk-result" });
      box.append(el("h3", {}, "Seen loose, then taken in on the same block"));
      box.append(el("p", { class: "muted" }, "From the records the desks returned above, including ones not shown: a report and an intake on the same hundred block, the intake within 72 hours after. A lead, not proof that it is the same animal."));
      const list = el("ul", { class: "cands" });
      for (const { seen, taken, gap } of links.pairs.slice(0, 5)) list.append(el("li", {}, `${seen.desk.name} report ${seen.r.id} (${seen.r.kind_plain || seen.r.kind}, ${seen.r.date} ${seen.r.time || ""}), then ${gap} later ${taken.desk.name} ID ${taken.r.id}: ${[taken.r.species, taken.r.breed, taken.r.color].filter(Boolean).join(", ")} · ${taken.r.area}`));
      box.append(list);
      blocks.push(box);
    }
    out.replaceChildren(...blocks, el("p", { class: "muted" }, "A record that fits is a lead, not a match: confirm it with the agency, in person or by phone. Ask the assistant to compare each one with your description."));
  }

  renderDeskResult(p, result, links = new Map()) {
    const box = el("div", { class: "desk-result" });
    box.append(el("h3", {}, `${p.desk.name}${p.desk.custody ? "" : " · sightings, not animals in custody"}`));
    if (!result?.ok) { box.append(el("p", { class: "error" }, result?.reason || "No answer.")); return box; }
    const read = at(result.read_at, p.id);
    box.append(el("p", { class: "muted" }, `${result.pass_filters} of ${result.records_in_window} records since ${result.searched.since} fit; ${result.share_a_word} share a word with your description. Showing the 5 that fit best, in the desk's order. Source: ${result.source}. License: ${result.license}. Read ${read}.`));
    const list = el("ol", { class: "cands" });
    // The five that fit best stay in the desk's order; the holds still running among them are named first, soonest end on top.
    const first = result.records.slice(0, 5);
    const open = first.filter((r) => !r.status?.outcome_date && r.hold_hours_left > 0).sort((a, b) => a.hold_hours_left - b.hold_hours_left);
    if (open.length) box.append(el("p", { class: "urgent" }, `Holds still open among these: ${open.map((r) => `ID ${r.id}, about ${r.hold_hours_left} hour${r.hold_hours_left === 1 ? "" : "s"} left${/^If this was a loose pet/.test(r.hold_note || "") ? " if it was a loose pet" : ""}`).join("; ")}.`));
    for (const r of first) {
      const li = el("li");
      const outcome = r.status?.outcome_date ? `Outcome: ${r.status.outcome}, ${r.status.outcome_date}.` : r.status ? "No outcome recorded when read." : "";
      const summary = [r.kind_plain || r.kind, [r.species, r.breed, r.color].filter(Boolean).join(", "), r.name && `name "${r.name}"`, `${r.date_label} ${r.date}`, r.area].filter(Boolean).join(" · ");
      // The decision first: while the hold is still open, how long is left and what to do.
      if (!r.status?.outcome_date && r.hold_hours_left > 0) li.append(el("p", { class: "urgent" }, `${/^If this was a loose pet/.test(r.hold_note || "") ? "If this was a loose pet, the hold" : "Hold"} ends in about ${r.hold_hours_left} hour${r.hold_hours_left === 1 ? "" : "s"}: call or visit ${r.center || "the shelter"} and give ID ${r.id}.`));
      li.append(el("p", {}, summary));
      // King County publishes a photo for many records; it loads from the county's photo host, nothing is sent with it.
      let photo = null;
      try { photo = new URL(r.photo); } catch { /* no photo */ }
      if (photo?.protocol === "https:" && photo.host === "petharbor.com") li.append(el("img", { src: photo.href, alt: `Photo of ${r.id} from the county's record`, loading: "lazy", class: "photo" }));
      const why = [r.matched_words?.length ? `shares: ${r.matched_words.join(", ")}` : "", r.near ? "in your ZIP or city" : "", r.sex_differs ? "listed as the other sex" : ""].filter(Boolean).join(" · ");
      if (why) li.append(el("p", { class: "muted" }, why[0].toUpperCase() + why.slice(1)));
      const link = links.get(`${p.desk.name}|${r.id}`);
      if (link) li.append(el("p", { class: "link-note" }, link));
      if (outcome || r.hold_note) li.append(el("p", { class: "hold" }, [outcome, r.status?.outcome_date ? "" : r.hold_note].filter(Boolean).join(" ")));
      const foot = el("p", {}, `ID ${r.id} · `);
      foot.append(el("a", { href: r.link, rel: "noopener" }, r.link_label || "Agency page"));
      // Show the agency's own JSON for this record only when it is on the feed host this relay knows for the desk.
      let raw = null;
      try { raw = new URL(r.agency_data); } catch { /* no raw link */ }
      if (raw?.protocol === "https:" && raw.host === p.desk.feedHost) foot.append(" · ", el("a", { href: raw.href, rel: "noopener" }, `Raw record at ${raw.host}`));
      const watch = el("button", { type: "button", class: "link" }, "Watch");
      watch.addEventListener("click", () => {
        const res = this.saveCandidate({ desk: p.desk.name, id: r.id, summary, link: r.link, last: r.status?.outcome_date ? r.status.outcome : "" });
        watch.textContent = res.ok ? "Watching" : res.reason;
        watch.disabled = true;
      });
      foot.append(" · ", watch);
      li.append(foot);
      list.append(li);
    }
    box.append(list);
    return box;
  }

  /** Ask each watched record's desk for it again and say what changed since the last check. */
  async recheckWatch() {
    if (!this.state.watch.length) return;
    const byDesk = new Map(Object.values(DESKS).map((d) => [d.name, d]));
    const desks = [...new Set(this.state.watch.map((w) => w.desk))].map((n) => byDesk.get(n)).filter(Boolean);
    const lines = desks.map((d) => `${d.name} (${d.origin}) gets the ids: ${this.state.watch.filter((w) => w.desk === d.name).map((w) => w.id).join(", ")}`);
    const hosts = [...new Set(desks.map((d) => d.feedHost))].join(" and ");
    if (!(await this.askConsent("Check your watched records again?", lines, `Each desk looks these ids up at ${hosts}, from your browser. Nothing else leaves this page.`))) return;
    for (const w of this.state.watch) {
      const now = at(Date.now(), Object.keys(DESKS).find((k) => DESKS[k].name === w.desk));
      try {
        const res = await this.callDesk(byDesk.get(w.desk), "get_record", { id: w.id });
        if (!res?.ok) { w.note = `The desk said: ${res?.reason || "no answer"}. Checked ${now}.`; continue; }
        const st = res.record.status;
        const key = st?.outcome_date ? st.outcome : "";
        const shown = st?.outcome_date ? `${st.outcome}, ${st.outcome_date}` : "none recorded";
        // A desk with no outcome feed can only say the record is still listed; null means never checked yet.
        w.note = !st ? `Still listed as of ${now}. This desk's feed records no outcomes; call the agency to confirm.`
          : w.last === null || w.last === undefined ? `Outcome: ${shown}. First check, ${now}.`
          : key !== w.last ? `Changed since you last looked: ${shown} (was ${w.last || "none recorded"}). Checked ${now}.`
          : `Outcome: ${shown}. No change. Checked ${now}.`;
        w.last = key;
        w.checked = now;
      } catch (error) {
        w.note = `Could not reach the desk: ${error.message}`;
      }
    }
    this.persist();
  }

  renderDesks() {
    const list = document.querySelector("#desks");
    list.replaceChildren(...Object.values(DESKS).map((d) => {
      const li = el("li");
      li.append(el("a", { href: d.page, rel: "noopener" }, d.name), el("span", {}, ` — ${d.covers}`));
      return li;
    }));
  }

  render() {
    const list = document.querySelector("#watch");
    const empty = document.querySelector("#watch-empty");
    empty.hidden = this.state.watch.length > 0;
    document.querySelector("#recheck").hidden = !this.state.watch.length;
    list.replaceChildren(...this.state.watch.map((w) => {
      const li = el("li");
      const a = el("a", { href: w.link, rel: "noopener" }, `${w.desk} · ${w.id}`);
      const remove = el("button", { type: "button", class: "link" }, "Remove");
      remove.addEventListener("click", () => this.removeCandidate(w));
      li.append(a, el("p", {}, w.summary));
      if (w.note) li.append(el("p", { class: "hold" }, w.note));
      li.append(remove);
      return li;
    }));
  }
}

export class App {
  static page = null;
}

globalThis.agenticWebRequestGuard = ({ url, requestText }) => App.page?.guard(url, requestText) || "";
// What the desks' search actions returned in this page's life (their bridges' code output, not the desk agents'
// words), so the assistant's final answer can be checked in code: an ID no desk search returned, and not in the
// report or watch list, is marked as unverified.
const returned = [];
globalThis.agenticWebResponseSeen = ({ text }) => { returned.push(String(text || "")); };
globalThis.agenticWebAnswerCheck = (answer) => {
  const page = App.page;
  const ids = unknownIds(answer, [...returned, JSON.stringify(page?.state || {})].join("\n"));
  return ids.length ? `Checked in code: no desk search returned ${ids.length === 1 ? "ID" : "IDs"} ${ids.join(", ")} in this conversation, and ${ids.length === 1 ? "it is" : "they are"} not on your watch list. Treat ${ids.length === 1 ? "it" : "them"} as unverified until the desk's own page shows ${ids.length === 1 ? "it" : "them"}.` : "";
};

if (typeof document !== "undefined" && document.querySelector("#report")) {
  App.page = new RelayPage();
}
