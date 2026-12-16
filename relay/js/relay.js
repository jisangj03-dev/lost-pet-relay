// Lost Pet Relay page: the visitor's report and watch list live only in this browser
// (localStorage). The assistant reads the report with get_report and asks the shelter
// desks of the report's region, each after the visitor agrees on a consent card.
import { DESKS } from "./desks.js";

const KEY = "lost-pet-relay:v1";
const REGIONS = {
  austin: { label: "Austin and Travis County, Texas", desks: ["austin_shelter", "austin_311"] },
  king_county: { label: "King County, Washington (outside the City of Seattle)", desks: ["king_county"] },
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
      document.querySelector("#report-status").textContent = result.ok ? "Saved in this browser. Ask the assistant below to check the shelters." : result.reason;
    });
    document.querySelector("#clear").addEventListener("click", () => {
      if (confirm("Delete your report and watch list from this browser? This cannot be undone.")) this.clearMyData();
    });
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
      watch_list: this.state.watch,
      version: this.state.version,
      note: r ? "" : "No report saved yet. Ask the visitor for: lost or found, dog or cat, what it looks like, the date, the ZIP or city, and the region (Austin or King County).",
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
    this.state.watch.push({ desk: args.desk, id: args.id, summary: args.summary, link: args.link || desk.page, saved: new Date().toISOString().slice(0, 10) });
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
    list.replaceChildren(...this.state.watch.map((w) => {
      const li = el("li");
      const a = el("a", { href: w.link, rel: "noopener" }, `${w.desk} · ${w.id}`);
      const remove = el("button", { type: "button", class: "link" }, "Remove");
      remove.addEventListener("click", () => this.removeCandidate(w));
      li.append(a, el("p", {}, w.summary), remove);
      return li;
    }));
  }
}

export class App {
  static page = null;
}

if (typeof document !== "undefined" && document.querySelector("#report")) {
  App.page = new RelayPage();
}
