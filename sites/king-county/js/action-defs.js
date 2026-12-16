// One description of the desk's two reads, used by the page (site-actions.js) and by the
// bridge that other agent sites call (bridge/bridge-actions.js).
import { CONFIG } from "./desk-config.js";

export function deskActions(run) {
  return [
    {
      name: "search_records",
      description: `Search ${CONFIG.sourceName}, read live. Covers ${CONFIG.covers}. Record types: ${CONFIG.kindHelp}. Strict filters: species, kind, since (YYYY-MM-DD, at most ${CONFIG.maxDays} days back), area (${CONFIG.cityOnly ? "city name; this feed has no ZIP or street" : "ZIP, city or street words"}, comma-separated for several). words (breed, color, markings; common names count, such as pittie for pit bull) only sort: records sharing more come first (a word found in the breed counts twice), then newest; none is removed. Returns up to 50 records with an id, facts, where, a labelled link${CONFIG.adapter === "austin_intake" ? ", the outcome after each intake and the stray hold time" : CONFIG.adapter === "sonoma" ? ", each animal's outcome" : ""}, the source, its license and the time read. Call it before saying anything about records. Changes nothing.`,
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
          limit: { type: "integer", minimum: 1, maximum: 50 },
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
