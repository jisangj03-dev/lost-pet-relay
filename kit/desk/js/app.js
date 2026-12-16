// The desk's page: a search form over the agency's records. The assistant's actions
// (site-actions.js) call the same App.page methods, so people and agents see one result.
import { CONFIG } from "./desk-config.js";
import { Desk } from "./desk.js";

const DAY = 86400000;

function el(tag, attrs = {}, text = "") {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text) node.textContent = text;
  return node;
}

class DeskPage {
  constructor() {
    this.form = document.querySelector("#search");
    this.summary = document.querySelector("#summary");
    this.list = document.querySelector("#results");
    const kind = document.querySelector("#kind");
    for (const k of CONFIG.kinds) kind.append(el("option", { value: k }, k));
    const since = document.querySelector("#since");
    since.value = new Date(Date.now() - 14 * DAY).toISOString().slice(0, 10);
    since.min = new Date(Date.now() - CONFIG.maxDays * DAY).toISOString().slice(0, 10);
    if (CONFIG.holdRule) {
      const hold = document.querySelector("#hold-rule");
      hold.textContent = CONFIG.holdRule;
      hold.hidden = false;
    }
    this.form.addEventListener("submit", (event) => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(this.form));
      this.search(data);
    });
  }

  /** Search the records and show them on the page. */
  async search(args = {}) {
    this.summary.textContent = "Reading the agency's feed…";
    let result;
    try {
      result = await Desk.search(args);
    } catch (error) {
      this.summary.textContent = `Could not read the feed: ${error.message}`;
      throw error;
    }
    if (!result.ok) {
      this.summary.textContent = result.reason;
      return result;
    }
    this.render(result);
    return result;
  }

  /** One record by id, with its latest outcome when the feed has one. */
  async getRecord(args = {}) {
    return Desk.getRecord(args);
  }

  render(result) {
    const s = result.searched;
    this.summary.textContent = `${result.matching} of ${result.records_in_window} records since ${s.since} match (animal: ${s.species}, type: ${s.kind}, area: ${s.area}${s.words ? `, words: ${s.words}` : ""}). Read ${new Date(result.read_at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}.`;
    this.list.replaceChildren(...result.records.map((r) => {
      const item = el("li", { class: `rec kind-${r.kind.replace(/[^a-z]+/g, "-")}` });
      const head = el("p", { class: "rec-head" });
      head.append(el("span", { class: "tag" }, r.kind || "record"), el("strong", {}, [r.species, r.breed].filter(Boolean).join(" · ") || "Animal"));
      item.append(head);
      const facts = [
        r.color && `Color: ${r.color}`,
        r.sex && `Sex: ${r.sex}`,
        r.age && `Age: ${r.age}`,
        `${r.date_label}: ${r.date}${r.time ? ` ${r.time}` : ""}`,
        r.area && `Where: ${r.area}`,
        r.now_at && `Now at: ${r.now_at}`,
      ].filter(Boolean);
      item.append(el("p", { class: "facts" }, facts.join(" · ")));
      if (r.description) item.append(el("p", { class: "desc" }, r.description));
      const foot = el("p", { class: "rec-foot" }, `ID ${r.id} `);
      if (r.link) foot.append(el("a", { href: r.link, rel: "noopener" }, "Official page"));
      item.append(foot);
      return item;
    }));
    if (result.note) this.list.append(el("li", { class: "more" }, result.note));
  }
}

export class App {
  static page = null;
}

if (typeof document !== "undefined" && document.querySelector("#search")) {
  App.page = new DeskPage();
  App.page.search({ since: document.querySelector("#since").value }).catch(() => {});
}
