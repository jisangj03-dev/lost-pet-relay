// What the relay refuses to send to a desk, checked in code (relay.js guard; tested in kit/smoke.mjs).
// It catches common forms, not every possible one: a house number followed by a street type, a compass
// direction or "block of"; a phone number; an email; a long number such as a microchip, run together or in groups.
export function personalData(text) {
  if (text.length > 140) return `the request is ${text.length} characters; keep it to 140 or fewer`;
  if (/[\w.+-]+@[\w-]+\.[a-z]/i.test(text)) return "it contains an email address";
  if (/\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/.test(text)) return "it contains what looks like a phone number";
  if (/\b\d{9,15}\b/.test(text) || /\b\d{3}(?:[\s.-]\d{3}){2,4}\b/.test(text)) return "it contains what looks like a microchip or account number";
  if (/\b\d{1,6}\s+(?:[a-z0-9]+\.?\s+){0,3}(?:st|street|ave|avenue|rd|road|dr|drive|ln|lane|blvd|boulevard|ct|court|way|loop|pl|place|cir|circle|pkwy|parkway|trl|trail|hwy|highway)\b/i.test(text)
    || /\b\d{2,6}\s+block\s+of\b/i.test(text)
    || /\b\d{2,6}\s+(?:n|s|e|w|north|south|east|west)\.?\s+[a-z0-9]/i.test(text)) return "it contains a street address; use a ZIP code or city";
  return "";
}

/** As many whole words of the description as fit in room characters, and what was left out. */
export function fitWords(text, room) {
  const all = String(text || "").trim().split(/\s+/).filter(Boolean);
  const kept = [];
  for (const w of all) {
    if ([...kept, w].join(" ").length > room) break;
    kept.push(w);
  }
  return { words: kept.join(" "), dropped: all.slice(kept.length).join(" ") };
}

// Record IDs as the four desks write them: Austin intakes "39113" (older ones "7824"), Austin 311
// "26-00393868", King County and Sonoma "A757340". A five-digit number written after a state
// ("TX 78702", "WA, 98105") is a ZIP, not an ID, so it is left out before matching. A four-digit
// number counts only after "ID", "#", "record" or "intake", so years and street numbers are not IDs.
const ID = /\b(?:A\d{5,8}|\d{2}-\d{6,10}|\d{5,6})\b/g;
const SHORT_ID = /(?:\bID|#|\brecord|\bintake)\s*#?\s*(\d{4})\b/gi;

/** IDs named in an answer that appear nowhere in what the desks returned, the report or the watch list. */
export function unknownIds(answer, seenText) {
  const seen = new Set(String(seenText || "").match(/\b(?:A\d{5,8}|\d{2}-\d{6,10}|\d{4,6})\b/g) || []);
  const text = String(answer || "").replace(/\b[A-Z]{2},?\s+\d{5}(?:-\d{4})?\b/g, "");
  const named = [...(text.match(ID) || []), ...[...text.matchAll(SHORT_ID)].map((m) => m[1])];
  return [...new Set(named)].filter((id) => !seen.has(id));
}
