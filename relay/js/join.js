// Same-block links between desks: a loose-animal report on a sightings desk (no custody) and an animal a
// custody desk took in on the same hundred block within 72 hours after it. Only records the desks already
// returned are compared; nothing is fetched. A shared block and a close time are a lead, not proof.

const SUFFIX = /\b(ROAD|RD|DRIVE|DR|STREET|ST|AVENUE|AVE|LANE|LN|BOULEVARD|BLVD|COURT|CT|WAY|LOOP|PLACE|PL|CIRCLE|CIR|PARKWAY|PKWY|TRAIL|TRL|HIGHWAY|HWY|COVE|CV|PASS|RUN|PATH|TERRACE|TER|BEND|BND)\b\.?/g;
const DIRECTION = { NORTH: "N", SOUTH: "S", EAST: "E", WEST: "W" };

/** "1200 block of E 7th Street, AUSTIN, TX, 78702" -> "1200 E 7TH"; "" when the place has no block. The direction stays
 *  (E 7th and W 7th are different streets); "East" and "E" are the same. */
export function blockKey(area) {
  const m = String(area || "").toUpperCase().match(/^(\d+) BLOCK OF ([^,]+)/);
  if (!m) return "";
  const street = m[2].replace(SUFFIX, "").replace(/\b(NORTH|SOUTH|EAST|WEST)\b/g, (d) => DIRECTION[d]).replace(/\s+/g, " ").trim();
  return street ? `${m[1]} ${street}` : "";
}

/** Same block: same number and street; the direction must match when both records give one. */
export function sameBlock(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  const dir = /\s[NSEW](?=\s|$)/g;
  if (dir.test(a) && (dir.lastIndex = 0, dir.test(b))) return false;
  return a.replace(dir, "") === b.replace(dir, "");
}

const when = (r) => Date.parse(`${r.date}T${r.time || "00:00"}:00Z`);

/** results: [{ desk: { name, custody }, records: [...] }]. Returns { notes: Map "<desk name>|<id>" -> note text, pairs: [{ seen, taken, gap }] }. */
export function sameBlockLinks(results) {
  const seen = [], taken = [];
  for (const { desk, records } of results) {
    for (const r of records || []) {
      const key = blockKey(r.area), t = when(r);
      if (!key || Number.isNaN(t)) continue;
      (desk.custody ? taken : seen).push({ desk, r, key, t });
    }
  }
  const notes = new Map(), pairs = [];
  const add = (k, text) => notes.set(k, notes.has(k) ? `${notes.get(k)} ${text}` : text);
  for (const s of seen) {
    for (const c of taken) {
      const hours = (c.t - s.t) / 3600000;
      if (!sameBlock(s.key, c.key) || hours < 0 || hours > 72) continue;
      const gap = hours < 1 ? "less than an hour" : `about ${Math.round(hours)} hour${Math.round(hours) === 1 ? "" : "s"}`;
      pairs.push({ seen: s, taken: c, gap });
      add(`${c.desk.name}|${c.r.id}`, `Same block: ${s.desk.name} report ${s.r.id} (${s.r.kind_plain || s.r.kind}), ${gap} before intake.`);
      add(`${s.desk.name}|${s.r.id}`, `Same block, ${gap} later: ${c.desk.name} took in ID ${c.r.id} (${[c.r.species, c.r.breed, c.r.color].filter(Boolean).join(", ")}).`);
    }
  }
  return { notes, pairs };
}
