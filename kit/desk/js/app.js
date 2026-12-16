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

export class DeskPage {
  constructor() {
    this.form = document.querySelector("#search");
    this.summary = document.querySelector("#summary");
    this.list = document.querySelector("#results");
    const kind = document.querySelector("#kind");
    for (const k of CONFIG.kinds) kind.append(el("option", { value: k }, k));
    const since = document.querySelector("#since");
    since.value = new Date(Date.now() - 14 * DAY).toISOString().slice(0, 10);
    since.min = new Date(Date.now() - CONFIG.maxDays * DAY).toISOString().slice(0, 10);
    if (CONFIG.cityOnly) document.querySelector("#area-label").textContent = "Area (city)";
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
    const filters =`animal: ${s.species}, type: ${s.kind}, area: ${s.area}`;
    const wordsPart = s.words ? ` ${result.share_a_word} of them share one of your words (${s.words}) and come first.` : "";
    this.summary.textContent = `${result.pass_filters} of ${result.records_in_window} records since ${s.since} fit ${filters}.${wordsPart} Read ${new Date(result.read_at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })} from ${result.source}.${result.license ? ` License: ${result.license}.` : ""}`;
    this.list.replaceChildren(...result.records.map((r) => {
      const item = el("li", { class: `rec kind-${r.kind.replace(/[^a-z]+/g, "-")}` });
      const head = el("p", { class: "rec-head" });
      head.append(el("span", { class: "tag" }, r.kind_plain || r.kind || "record"), el("strong", {}, [r.species, r.breed].filter(Boolean).join(" · ") || "Animal"));
      if (r.matched_words?.length) head.append(el("span", { class: "hits" }, `shares: ${r.matched_words.join(", ")}`));
      item.append(head);
      const facts = [
        r.name && `Name: ${r.name}`,
        r.color && `Color: ${r.color}`,
        r.sex && `Sex: ${r.sex}`,
        r.age && `Age: ${r.age}`,
        `${r.date_label}: ${r.date}${r.time ? ` ${r.time}` : ""}`,
        r.area && `Where: ${r.area}`,
        r.now_at && `Now: ${r.now_at}`,
      ].filter(Boolean);
      item.append(el("p", { class: "facts" }, facts.join(" · ")));
      if (r.status) {
        const left = r.status.outcome_date ? `Outcome: ${r.status.outcome} on ${r.status.outcome_date}` : `No outcome recorded when read. Brought to ${r.center}; call or visit to confirm.`;
        item.append(el("p", { class: "status" }, left));
      }
      // While the stray hold is still open, the decision first: about how long is left and what to do.
      if (!r.status?.outcome_date && r.hold_hours_left > 0) item.append(el("p", { class: "urgent" }, `${/^If this was a loose pet/.test(r.hold_note || "") ? "If this was a loose pet, the hold" : "Hold"} ends in about ${r.hold_hours_left} hour${r.hold_hours_left === 1 ? "" : "s"}: call or visit ${r.center || "the shelter"} and give ID ${r.id}.`));
      if (r.hold_note && !r.status?.outcome_date) item.append(el("p", { class: "hold" }, r.hold_note));
      if (r.description) item.append(el("p", { class: "desc" }, r.description));
      const foot = el("p", { class: "rec-foot" }, `ID ${r.id} · `);
      if (r.link) foot.append(el("a", { href: r.link, rel: "noopener" }, r.link_label || "Agency page"));
      if (r.photo) foot.append(" · ", el("a", { href: r.photo, rel: "noopener" }, "Photo (agency site)"));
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
