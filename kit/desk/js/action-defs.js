// One description of the desk's two reads, used by the page (site-actions.js) and by the
// bridge that other agent sites call (bridge/bridge-actions.js).
import { CONFIG } from "./desk-config.js";

export function deskActions(run) {
  return [
    {
      name: "search_records",
      description: `Search ${CONFIG.sourceName}, read live. Covers ${CONFIG.covers}. Record types: ${CONFIG.kindHelp}. Strict filters: species, kind, since (YYYY-MM-DD, at most ${CONFIG.maxDays} days back), area (${CONFIG.cityOnly ? "city name; this feed gives no ZIP or street for where the animal was found" : "ZIP, city or street words"}, comma-separated for several). Sort only, never remove: words (breed, color, markings; common names count, such as pittie for pit bull; a word found in the breed counts twice), near (${CONFIG.cityOnly ? "city" : "ZIP or city"} the owner lives in or the animal was last seen; a record there gains one place in the score) and sex (male or female; a record of the other sex loses one); then newest, or oldest with oldest_first. Words are matched whole. A record whose species the feed leaves blank is kept by the species filter. Returns up to 50 records with an id, facts, where, a labelled link${CONFIG.adapter === "austin_intake" ? ", the outcome after each intake and the stray hold time" : CONFIG.adapter === "sonoma" ? ", each animal's outcome" : ""}, the source, its license and the time read. Call it before saying anything about records. Changes nothing.`,
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          species: { type: "string", enum: ["dog", "cat"], description: "Leave out for any animal." },
          kind: { type: "string", description: `One record type, or several separated by commas: ${CONFIG.kinds.join(", ")}` },
          since: { type: "string", format: "date", description: "First day to include. Default: 30 days ago." },
          area: { type: "string", maxLength: 120 },
          words: { type: "string", maxLength: 200 },
          near: { type: "string", maxLength: 120 },
          sex: { type: "string", enum: ["male", "female"] },
          limit: { type: "integer", minimum: 1, maximum: 50 },
          oldest_first: { type: "boolean", description: "Break ties oldest first instead of newest first." },
        },
      },
      execute: run.search,
    },
    {
      name: "get_record",
      description: `Read one record by the id a search returned${CONFIG.adapter === "austin_intake" ? ", with its latest outcome from the center's outcomes feed (adopted, returned to owner, transferred, or none yet)" : ""}. Changes nothing.`,
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id"],
        properties: { id: { type: "string", minLength: 3, maxLength: 20 } },
      },
      execute: run.getRecord,
    },
  ];
}
