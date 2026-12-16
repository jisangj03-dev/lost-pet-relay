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
  // Unit numbers (Apt 4004, Unit B, #12) point at one home, so they are dropped too.
  const a = clean(address).replace(/,?\s*(?:\b(?:apt|apartment|unit|ste|suite|bldg)\b\.?\s*#?|#\s*)[\w-]+(?=,|\s|$)/gi, "");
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

const INTAKE_PLAIN = {
  "Stray": "Brought in as a stray",
  "ACO - Impound": "Picked up by an animal protection officer",
  "Returns": "Returned to the center after an adoption",
  "Owner Surrender": "Given up by its owner",
  "ACO - Owner Surrender": "Given up by its owner to an officer",
  "Community Animal - Program": "Community cat program",
  "Agency": "Transferred in from another agency",
};

/** Austin holds strays 72 hours from intake. Feed times are local, so add the hours without converting zones. */
function strayHold(iso) {
  const t = Date.parse(String(iso).slice(0, 19) + "Z");
  if (!t) return "";
  const end = new Date(t + 72 * 3600000).toLocaleString("en-US", { timeZone: "UTC", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  // Compare on the same local clock: Austin's time now, daylight saving included.
  const austinNow = Date.parse(new Date().toLocaleString("sv-SE", { timeZone: "America/Chicago" }).replace(" ", "T") + "Z");
  const past = t + 72 * 3600000 < austinNow;
  return past ? `Austin's 72-hour stray hold from intake ended about ${end}, Austin time; the animal may now be up for adoption or transfer` : `Austin's 72-hour stray hold from intake runs to about ${end}, Austin time`;
}

/** Hours from now until the 72-hour hold from intake ends, on Austin's clock (negative once it has ended). */
function holdHoursLeft(iso) {
  const t = Date.parse(String(iso).slice(0, 19) + "Z");
  if (!t) return null;
  const austinNow = Date.parse(new Date().toLocaleString("sv-SE", { timeZone: "America/Chicago" }).replace(" ", "T") + "Z");
  return Math.round((t + 72 * 3600000 - austinNow) / 3600000);
}

/** Owners and agencies name the same dog differently; each group counts as one word. */
const SYNONYMS = [
  ["pit", "pittie", "pitty", "pitbull", "staffordshire", "staffy", "amstaff", "bully"],
  ["lab", "labrador", "retriever"],
  ["shepherd", "gsd", "alsatian"],
  ["husky", "malamute"],
  ["chihuahua", "chi"],
  ["doodle", "poodle", "labradoodle", "goldendoodle"],
  ["white", "cream"],
  ["brown", "chocolate", "tan", "fawn", "liver"],
  ["grey", "gray", "blue", "silver"],
  ["black", "ebony"],
  ["tabby", "brown tabby", "orange tabby"],
  ["orange", "ginger", "red"],
  ["spotted", "merle", "tricolor", "tri"],
];
function variants(word) {
  const group = SYNONYMS.find((g) => g.includes(word));
  return group || [word];
}

/** Each adapter maps one agency feed to the desk's record shape. */
export const ADAPTERS = {
  // Regional Animal Services of King County: lost reports from owners, found and adoptable animals.
  king_county: {
    dateField: "date",
    idField: "animal_id",
    normalize(r) {
      const memo = clean(r.memo);
      const description = (memo.match(/Description:\s*(.*?)(?:\s+(?:Age|Location Lost|Lost Date|Found Near|Received on):|$)/) || [])[1] || "";
      return {
        id: r.animal_id || r.impound_no,
        kind: (r.record_type || "").toLowerCase(),
        species: r.animal_type || "",
        name: r.record_type === "LOST" ? realName(r.animal_name) : "",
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
        link_label: "This record on the county's public animal search",
        photo: linkOf(r.image),
      };
    },
  },
  // Austin Animal Center intakes: every animal brought in, with where it was found.
  austin_intake: {
    dateField: "source_date",
    idField: "animal_id",
    normalize(r) {
      return {
        id: r.animal_id,
        kind: (r.source_name || "").toLowerCase(),
        kind_plain: INTAKE_PLAIN[r.source_name] || r.source_name || "",
        species: r.type || "",
        name: realName(r.name_at_intake),
        breed: r.primary_breed || "",
        color: [r.primary_color, r.secondary_color].filter(Boolean).join(" / "),
        sex: r.sex || "",
        age: r.date_of_birth ? `born ${day(r.date_of_birth)} as the center recorded it` : "",
        date: day(r.source_date),
        time: String(r.source_date || "").slice(11, 16),
        date_label: "Taken in on",
        area: block(r.found_address).replace(/,\s*(United States|Un(known)?)$/i, ""),
        description: "",
        center: "Austin Animal Center, 7201 Levander Loop Bldg. A, Austin, TX 78702",
        hold_note: r.source_name === "Stray" ? strayHold(r.source_date) : r.source_name === "ACO - Impound" ? `If this was a loose pet: ${strayHold(r.source_date)}` : "",
        hold_hours_left: ["Stray", "ACO - Impound"].includes(r.source_name) ? holdHoursLeft(r.source_date) : null,
        link: CONFIG.recordPage || "",
        link_label: `Austin Animal Services lost-and-found page (the open feed has no link per animal; give the center ID ${r.animal_id})`,
      };
    },
    // The center's outcomes feed says whether an animal has already left, and how.
    // One query for a page of records; each record gets the first outcome dated on or after its own intake:
    // the one that ended this stay, never an earlier stay's or a later one's.
    async statusMany(records) {
      if (!records.length) return [];
      const list = [...new Set(records.map((r) => `'${r.id}'`))].join(",");
      const url = `https://datahub.austintexas.gov/resource/gsvs-ypi7.json?$where=${encodeURIComponent(`animal_id in(${list})`)}&$order=outcome_date%20ASC&$limit=500`;
      const outcomes = await getJson(url);
      return records.map((r) => {
        const o = outcomes.find((x) => x.animal_id === r.id && day(x.outcome_date) >= r.date);
        return o ? { outcome: o.outcome_status, outcome_date: day(o.outcome_date) }
          : { outcome: "none recorded", note: "No outcome after this intake in the public feed when read: the animal may still be at the center. Call or visit to confirm." };
      });
    },
  },
  // Austin 311 service requests: where loose animals were reported by residents.
  austin_311: {
    dateField: "sr_created_date",
    idField: "sr_number",
    baseWhere: "sr_type_desc in('Animal Protection - Loose Dog','Animal Protection - Loose Animal Not Dog','Animal Protection - Found Animal Assistance')",
    normalize(r) {
      const type = (r.sr_type_desc || "").replace("Animal Protection - ", "");
      return {
        id: r.sr_number,
        kind: type.toLowerCase(),
        kind_plain: `${type} reported to 311`,
        species: /not dog/i.test(type) ? "Other" : /dog/i.test(type) ? "Dog" : "",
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
        link: CONFIG.recordPage || "",
        link_label: `Austin 311 (no public page per report; quote request ${r.sr_number})`,
      };
    },
  },
  // Sonoma County Animal Services: one row per intake, with its outcome once the animal leaves.
  sonoma: {
    dateField: "intake_date",
    idField: "id",
    normalize(r) {
      const place = (r.intake_jurisdiction || "").replace(/^\*/, "").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
      return {
        id: r.id,
        kind: (r.intake_type || "").toLowerCase(),
        kind_plain: { STRAY: "Stray brought to the shelter", CONFISCATE: "Confiscated by an officer", QUARANTINE: "Held in quarantine", "OWNER SURRENDER": "Given up by its owner" }[r.intake_type] || (r.intake_type || "").toLowerCase(),
        species: r.type || "",
        name: "",
        breed: r.breed || "",
        color: r.color || "",
        sex: { SPAYED: "Female (spayed)", NEUTERED: "Male (neutered)" }[(r.sex || "").toUpperCase()] || r.sex || "",
        age: "",
        date: day(r.intake_date),
        date_label: "Taken in on",
        area: place === "County" ? "Unincorporated Sonoma County" : place,
        description: r.size ? `Size: ${r.size.toLowerCase()}` : "",
        center: "Sonoma County Animal Services, 1247 Century Ct, Santa Rosa, CA 95403",
        status: r.outcome_type ? { outcome: r.outcome_type.toLowerCase(), outcome_date: day(r.outcome_date) } : { outcome: "none recorded", note: "No outcome in the public feed when read: the animal may still be at the shelter. Call or visit to confirm." },
        link: CONFIG.recordPage || "",
        link_label: `Sonoma County Animal Services found-pets page (the open feed has no link per animal; give the shelter ID ${r.id})`,
      };
    },
  },
};

async function getJson(url) {
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`The open-data feed answered ${response.status}.`);
  return response.json();
}

// Words almost every record or description shares; they would only add noise to the order.
const STOP = new Set(["mix", "mixed", "and", "the", "with", "about", "year", "years", "old", "eyes"]);

/** A name the agency recorded, without placeholders such as "Unknown" or "Dog" and without a leading "*". */
const realName = (n) => { const t = String(n || "").replace(/^\*/, "").trim(); return /^(unknown|none|no name|n\/a|dog|cat|puppy|kitten)?$/i.test(t) ? "" : t; };

/** The agency's own JSON for one record, so anyone can check a result against the source. */
const rawUrl = (id) => `${CONFIG.feed}?${Desk.adapter.idField}=${encodeURIComponent(id)}`;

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
   * and soft for words, near and sex: they only change the order.
   */
  static async search(args = {}) {
    const today = new Date();
    const since = args.since || new Date(today - 30 * DAY).toISOString().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(since)) return { ok: false, reason: "since must be a date like 2026-12-01." };
    if (new Date(since) < new Date(today - (CONFIG.maxDays + 1) * DAY)) {
      return { ok: false, reason: `This desk searches at most the last ${CONFIG.maxDays} days. Use a later since date.` };
    }
    const limit = Math.min(Math.max(Number(args.limit) || 25, 1), 50);
    let rows = await Desk.fetchSince(since);
    const total = rows.length;
    if (args.species) {
      const want = SPECIES[String(args.species).toLowerCase()] || [String(args.species).toLowerCase()];
      // A record whose feed leaves the species blank (an Austin 311 found-animal request) is kept.
      rows = rows.filter((r) => !r.species || want.includes(r.species.toLowerCase()));
    }
    if (args.kind) {
      const kinds = String(args.kind).toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
      rows = rows.filter((r) => kinds.some((k) => r.kind.includes(k)));
    }
    if (args.area) {
      const parts = String(args.area).toLowerCase().split(/[,;]+/).map((s) => s.trim()).filter(Boolean);
      rows = rows.filter((r) => parts.some((p) => r.area.toLowerCase().includes(p)));
    }
    const words = [...new Set(String(args.words || "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w)))];
    // near and sex only sort, like words: a record whose place contains the ZIP or city gains one, a record of the other sex loses one.
    const near = String(args.near || "").toLowerCase().split(/[,;]+/).map((s) => s.trim()).filter(Boolean);
    const sex = /^(male|female)$/i.test(args.sex || "") ? args.sex.toLowerCase() : "";
    const scored = rows.map((r) => {
      const hay = `${r.breed} ${r.color} ${r.sex} ${r.description} ${r.name}`.toLowerCase();
      // Whole words only: "chest" does not match "Chestnut".
      const hits = words.filter((w) => variants(w).some((v) => new RegExp(`\\b${v}\\b`).test(hay)));
      const isNear = near.some((p) => r.area.toLowerCase().includes(p));
      const otherSex = Boolean(sex) && /\b(male|female)\b/i.test(r.sex) && !new RegExp(`\\b${sex}\\b`, "i").test(r.sex);
      // A word found in the breed counts twice, so a breed match outranks two colors.
      const score = hits.length + hits.filter((w) => variants(w).some((v) => new RegExp(`\\b${v}\\b`).test(r.breed.toLowerCase()))).length + (isNear ? 1 : 0) - (otherSex ? 1 : 0);
      return { r, hits, score, isNear, otherSex };
    });
    // Ties: newest first, or oldest first when asked (a list of holds that end soonest).
    const oldest = args.oldest_first === true;
    const when = (r) => `${r.date} ${r.time || ""}`;
    scored.sort((x, y) => y.score - x.score || (when(y.r) > when(x.r) ? 1 : -1) * (oldest ? -1 : 1));
    const page = scored.slice(0, limit).map(({ r, hits, isNear, otherSex }) => ({ ...r, matched_words: hits, ...(near.length ? { near: isNear } : {}), ...(otherSex ? { sex_differs: true } : {}), agency_data: rawUrl(r.id) }));
    if (Desk.adapter.statusMany) {
      const st = await Desk.adapter.statusMany(page);
      page.forEach((r, i) => { r.status = st[i]; });
    }
    return {
      ok: true,
      desk: CONFIG.name,
      source: CONFIG.sourceName,
      source_url: CONFIG.sourcePage,
      license: CONFIG.license || "",
      read_at: new Date().toISOString(),
      searched: { since, species: args.species || "any", kind: args.kind || "any", area: args.area || "any", near: near.join(", "), sex: sex || "any", words: words.join(" "), ties: oldest ? "oldest first" : "newest first" },
      records_in_window: total,
      pass_filters: scored.length,
      share_a_word: scored.filter((x) => x.hits.length).length,
      order: "Records that share more of the words (or a common name for them, like pittie for pit bull; a breed word counts twice) come first, one place higher if its place contains the near ZIP or city, one lower if of the other sex, then the newest (the oldest with oldest_first). Words are matched whole. Words, near and sex only sort; they never remove a record.",
      records: page,
      note: scored.length > limit ? `Showing the first ${limit} of ${scored.length}. Narrow the area or dates, or add words, to see others.` : "",
    };
  }

  /** One record by its id, with the latest outcome when the feed has one. */
  static async getRecord(args = {}) {
    const id = String(args.id || "").trim();
    if (!/^[A-Za-z0-9-]{3,20}$/.test(id)) return { ok: false, reason: "Give a record id exactly as a search returned it." };
    const a = Desk.adapter;
    const where = [`${a.idField} = '${id}'`, a.baseWhere].filter(Boolean).join(" and ");
    const rows = (await getJson(`${CONFIG.feed}?$where=${encodeURIComponent(where)}&$order=${encodeURIComponent(a.dateField + " DESC")}&$limit=1`)).map((r) => a.normalize(r));
    const record = rows[0];
    if (!record) return { ok: false, reason: `No record ${id} in this desk's feed.` };
    record.agency_data = rawUrl(record.id);
    if (a.statusMany) record.status = (await a.statusMany([record]))[0];
    return { ok: true, desk: CONFIG.name, source: CONFIG.sourceName, source_url: CONFIG.sourcePage, license: CONFIG.license || "", read_at: new Date().toISOString(), record };
  }
}
