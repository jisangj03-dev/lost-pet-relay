// Shelter desk: reads one agency's public animal records from its open-data feed
// (Socrata SODA API, CORS open) and gives the page, the agent and partner sites the
// same search. No server, no key. The adapter for this desk is named in desk-config.js.
import { CONFIG } from "./desk-config.js";

const DAY = 86400000;

/** Strip tags and collapse spaces in a feed's free-text field. */
function clean(text) {
  return String(text ?? "").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}

/** "6800 MC NEIL DR, AUSTIN, TX 78729" -> "6800 block of MC NEIL DR, AUSTIN, TX 78729" (hundred block). */
function block(address) {
  const a = clean(address);
  const m = a.match(/^(\d+)\s+(.*)$/);
  return m ? `${Math.floor(Number(m[1]) / 100) * 100} block of ${m[2]}` : a;
}

function day(iso) {
  return iso ? String(iso).slice(0, 10) : "";
}

function linkOf(value) {
  if (!value) return "";
  if (typeof value === "object") return value.url || "";
  const m = String(value).match(/https?:\/\/[^'"\s}]+/);
  return m ? m[0] : "";
}

/** Each adapter maps one agency feed to the desk's record shape. */
export const ADAPTERS = {
  // Regional Animal Services of King County: lost reports from owners, found and adoptable animals.
  king_county: {
    dateField: "date",
    normalize(r) {
      const memo = clean(r.memo);
      const description = (memo.match(/Description:\s*(.*?)(?:\s+(?:Age|Location Lost|Lost Date|Found Near|Received on):|$)/) || [])[1] || "";
      return {
        id: r.animal_id || r.impound_no,
        kind: (r.record_type || "").toLowerCase(),
        species: r.animal_type || "",
        name: r.record_type === "LOST" ? (r.animal_name || "") : "",
        breed: r.animal_breed || "",
        color: r.animal_color || "",
        sex: r.animal_gender || "",
        age: clean(r.age),
        date: day(r.date),
        date_label: r.date_type || "",
        area: clean([/^(US\s*)+$/.test(r.obfuscated_address || "") ? "" : r.obfuscated_address, r.city, r.zip && /^\d{5}$/.test(r.zip) ? r.zip : ""].filter(Boolean).join(", ")),
        description: description.slice(0, 400),
        now_at: r.record_type === "LOST" ? "" : clean(r.current_location),
        link: linkOf(r.link),
      };
    },
  },
  // Austin Animal Center intakes: every animal brought in, with where it was found.
  austin_intake: {
    dateField: "source_date",
    normalize(r) {
      return {
        id: r.animal_id,
        kind: (r.source_name || "").toLowerCase(),
        species: r.type || "",
        name: "",
        breed: r.primary_breed || "",
        color: [r.primary_color, r.secondary_color].filter(Boolean).join(" / "),
        sex: r.sex || "",
        age: "",
        date: day(r.source_date),
        date_label: "Taken in on",
        area: block(r.found_address).replace(/,\s*(United States|Un(known)?)$/i, ""),
        description: "",
        now_at: "Austin Animal Center, 7201 Levander Loop Bldg. A, Austin, TX 78702 (unless an outcome is shown)",
        link: CONFIG.recordPage || "",
      };
    },
    // The center's outcomes feed says whether an animal has already left, and how.
    async status(id) {
      const url = `https://datahub.austintexas.gov/resource/gsvs-ypi7.json?animal_id=${encodeURIComponent(id)}&$order=outcome_date%20DESC&$limit=1`;
      const rows = await getJson(url);
      if (!rows.length) return { outcome: "none recorded yet", note: "No outcome in the public feed: the animal may still be at the center. Call or visit to check." };
      const o = rows[0];
      return { outcome: o.outcome_status, outcome_date: day(o.outcome_date), name_given: o.name || "", days_in_shelter: o.days_in_shelter || "" };
    },
  },
  // Austin 311 service requests: where loose animals were reported by residents.
  austin_311: {
    dateField: "sr_created_date",
    baseWhere: "sr_type_desc in('Animal Protection - Loose Dog','Animal Protection - Loose Animal Not Dog','Animal Protection - Found Animal Assistance')",
    normalize(r) {
      const type = (r.sr_type_desc || "").replace("Animal Protection - ", "");
      return {
        id: r.sr_number,
        kind: type.toLowerCase(),
        species: /dog/i.test(type) && !/not dog/i.test(type) ? "Dog" : "",
        name: "",
        breed: "",
        color: "",
        sex: "",
        age: "",
        date: day(r.sr_created_date),
        time: String(r.sr_created_date || "").slice(11, 16),
        date_label: "Reported on",
        area: block(r.sr_location),
        description: `311 report "${type}", status ${r.sr_status_desc || "unknown"}`,
        now_at: "",
        link: CONFIG.recordPage || "",
      };
    },
  },
};

async function getJson(url) {
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`The open-data feed answered ${response.status}.`);
  return response.json();
}

const SPECIES = {
  dog: ["dog", "puppy"],
  cat: ["cat", "kitten"],
};

export class Desk {
  static get adapter() {
    return ADAPTERS[CONFIG.adapter];
  }

  /** Fetch the feed's records since a date, newest first, normalized. */
  static async fetchSince(since) {
    const a = Desk.adapter;
    const where = [`${a.dateField} >= '${since}T00:00:00'`, a.baseWhere].filter(Boolean).join(" and ");
    const url = `${CONFIG.feed}?$where=${encodeURIComponent(where)}&$order=${encodeURIComponent(a.dateField + " DESC")}&$limit=3000`;
    return (await getJson(url)).map((r) => a.normalize(r));
  }

  /**
   * Search the agency's records. Filters are strict for species, kind, dates and area,
   * and soft for words: records that share more of the words come first.
   */
  static async search(args = {}) {
    const today = new Date();
    const since = args.since || new Date(today - 30 * DAY).toISOString().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(since)) return { ok: false, reason: "since must be a date like 2026-12-01." };
    if (new Date(since) < new Date(today - (CONFIG.maxDays + 1) * DAY)) {
      return { ok: false, reason: `This desk searches at most the last ${CONFIG.maxDays} days. Use a later since date.` };
    }
    const limit = Math.min(Math.max(Number(args.limit) || 12, 1), 25);
    let rows = await Desk.fetchSince(since);
    const total = rows.length;
    if (args.species) {
      const want = SPECIES[String(args.species).toLowerCase()] || [String(args.species).toLowerCase()];
      rows = rows.filter((r) => !r.species || want.includes(r.species.toLowerCase()));
    }
    if (args.kind) rows = rows.filter((r) => r.kind.includes(String(args.kind).toLowerCase()));
    if (args.area) {
      const parts = String(args.area).toLowerCase().split(/[,;]+/).map((s) => s.trim()).filter(Boolean);
      rows = rows.filter((r) => parts.some((p) => r.area.toLowerCase().includes(p)));
    }
    const words = String(args.words || "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2);
    const scored = rows.map((r) => {
      const hay = `${r.breed} ${r.color} ${r.sex} ${r.description} ${r.name}`.toLowerCase();
      return { r, hits: words.filter((w) => hay.includes(w)) };
    });
    scored.sort((x, y) => y.hits.length - x.hits.length || (y.r.date > x.r.date ? 1 : -1));
    return {
      ok: true,
      desk: CONFIG.name,
      source: CONFIG.sourceName,
      source_url: CONFIG.sourcePage,
      read_at: new Date().toISOString(),
      searched: { since, species: args.species || "any", kind: args.kind || "any", area: args.area || "any", words: words.join(" ") },
      records_in_window: total,
      matching: scored.length,
      records: scored.slice(0, limit).map(({ r, hits }) => ({ ...r, matched_words: hits })),
      note: scored.length > limit ? `Showing the first ${limit} of ${scored.length}. Narrow the area or dates, or add words, to see others.` : "",
    };
  }

  /** One record by its id, with the latest outcome when the feed has one. */
  static async getRecord(args = {}) {
    const id = String(args.id || "").trim();
    if (!/^[A-Za-z0-9-]{3,20}$/.test(id)) return { ok: false, reason: "Give a record id exactly as a search returned it." };
    const rows = await Desk.fetchSince(new Date(Date.now() - CONFIG.maxDays * DAY).toISOString().slice(0, 10));
    const record = rows.find((r) => r.id === id);
    if (!record) return { ok: false, reason: `No record ${id} in the last ${CONFIG.maxDays} days of this desk's feed.` };
    const status = Desk.adapter.status ? await Desk.adapter.status(id) : null;
    return { ok: true, desk: CONFIG.name, source: CONFIG.sourceName, read_at: new Date().toISOString(), record, status };
  }
}
