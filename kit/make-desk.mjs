#!/usr/bin/env node
// Shelter desk kit: turns one agency's open animal-records feed into an open agentic
// website (page + agent network + bridge other agent sites can call).
//
//   node kit/make-desk.mjs kit/configs/<desk>.json <out folder>
//
// It copies the desk page and the browser runtime, writes the config, the manifest and
// the network, then runs the official build check. A new agency needs a config and, if
// its feed has new column names, one adapter in desk/js/desk.js.
import { pagesHeaders } from "./pages-headers.mjs";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const KIT = path.dirname(fileURLToPath(import.meta.url));
const [configPath, out] = process.argv.slice(2);
if (!configPath || !out) {
  console.error("usage: node kit/make-desk.mjs <config.json> <out folder>");
  process.exit(2);
}
const c = JSON.parse(await readFile(configPath, "utf8"));
for (const key of ["network", "name", "adapter", "feed", "sourceName", "sourcePage", "maxDays", "covers", "kinds", "kindHelp", "office", "color", "samples"]) {
  if (c[key] === undefined) throw new Error(`config is missing "${key}"`);
}

const template = (await readFile(path.join(KIT, "templates/network.hocon"), "utf8")).replace(/\r\n/g, "\n");
const block = (name) => {
  const m = template.match(new RegExp(`"${name}": """\\n([\\s\\S]*?)\\n"""`));
  if (!m) throw new Error(`templates/network.hocon has no ${name}`);
  return m[1];
};
const grounding = block("grounding_rules")
  .replace(/^TODO: .*$/m, `This desk cannot place holds, reserve or adopt animals, file or change reports, contact the agency for the visitor, show photos, or see records older than ${c.maxDays} days. It is not run by the agency.`)
  .replace("website_<read_action>", "website_search_records (its source_url)")
  .replace("Never invent prices, availability, times, IDs, order numbers or statuses.", "Never invent dates, IDs, outcomes or statuses.")
  .replace(/^Offer only what your tools can do\..*$/m, "Offer only what your tools can do: search records and read one record.");

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await cp(path.join(KIT, "desk"), out, { recursive: true });
await cp(path.join(KIT, "runtime"), path.join(out, "runtime"), { recursive: true });

const config = {
  name: c.name, adapter: c.adapter, feed: c.feed, sourceName: c.sourceName, sourcePage: c.sourcePage,
  recordPage: c.recordPage || "", maxDays: c.maxDays, covers: c.covers, kinds: c.kinds, kindHelp: c.kindHelp,
  holdRule: c.holdRule || "", license: c.license || "", cityOnly: Boolean(c.cityOnly),
};
await writeFile(path.join(out, "js/desk-config.js"), `// Written by kit/make-desk.mjs from ${path.basename(configPath)}.\nexport const CONFIG = ${JSON.stringify(config, null, 2)};\n`);

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
let page = await readFile(path.join(out, "index.html"), "utf8");
for (const [k, v] of Object.entries({ NAME: c.name, SOURCE_NAME: c.sourceName, SOURCE_PAGE: c.sourcePage, COVERS: c.covers, OFFICE: c.office, COLOR: c.color, AREA_EXAMPLE: c.areaExample || "" })) {
  page = page.replaceAll(`{{${k}}}`, esc(v));
}
await writeFile(path.join(out, "index.html"), page);

const front = `${c.network}_assistant`;
const description = `Searches ${c.sourceName}, read live, for ${c.covers}: ${c.kinds.join(", ")} records by species, date, area and description, with official links. Unofficial.`;
const hocon = `# ${c.name}. Written by kit/make-desk.mjs; the source of truth for ${c.network}.network.json.
{
    "metadata": {
        "description": ${JSON.stringify(description)},
        "sample_queries": ${JSON.stringify(c.samples)}
    },
    "llm_config": {
        "model_name": "alibaba/qwen3.8-flash"
    },
    "max_steps": 12,
    "cruse": {
        "version": 1
    },
    "commondefs": {
        "replacement_strings": {
            "site_name": ${JSON.stringify(c.name)},

            "grounding_rules": """
${grounding}
""",

            "cruse_rules": """
${block("cruse_rules")}
"""
        }
    },
    "tools": [
        {
            "name": "${front}",
            "function": {
                "description": ${JSON.stringify(`Finds ${c.kinds.join(", ")} animal records of ${c.covers}, from ${c.sourceName}, that match a description, an area and dates.`)},
                "parameters": {
                    "type": "object",
                    "properties": {
                        "request": {
                            "type": "string",
                            "description": "The request in plain language."
                        }
                    },
                    "required": ["request"]
                }
            },
            "instructions": """
You are the {site_name}, an unofficial desk that reads ${c.sourceName} live. It covers ${c.covers}. You help people who lost a pet, people who found an animal, and other agent websites find the records that fit a description.
{grounding_rules}
How to work:
- Call website_search_records first. Put species, area and dates from the request in its filters, and colors, breed and markings in words. When a pet was lost or found on a date, search from two days before it. If the request gives no date, search the last 30 days.
- Compare every returned record with the description yourself. A breed or color name can differ between people and agencies (black lab and Labrador Retriever, tabby and brown tabby), so judge the whole description, not single words. List the closest records first, at most five: id, record type, what matches, what does not, where and when, and its link with the link's label as given. Give each one a confidence, high, medium or low, with the reason, and name what the record cannot show (a 311 report has no breed or color; only King County's records carry a photo). Say how many records you checked and end with the source, its license and the time you read it.
- If none fits, say so, and say what you searched, so the visitor can widen the area or dates.
- For one record's details, call website_get_record.${c.adapter === "austin_intake" ? " Search results already carry each animal's latest outcome; an animal with an outcome has left the center." : ""}
- A possible match is not a confirmed one: tell the visitor to confirm it with the agency, in person or by phone. ${c.holdRule ? c.holdRule.replace(/\s*\(.*?\)\.?$/, ".") + " So act quickly." : ""}
- Never ask for or repeat a person's name, phone number, email or home address.
{cruse_rules}
""",
            "tools": [
                "website_search_records",
                "website_get_record"
            ]
        }
    ]
}
`;
await writeFile(path.join(out, `${c.network}.hocon`), hocon);

const ADAPTER_ID = { king_county: "animal_id", austin_intake: "animal_id", austin_311: "sr_number", sonoma: "id" };
const manifest = {
  brand: c.name,
  networks: [{ name: c.network, front_man: front, hocon: `./${c.network}.network.json`, description, tags: ["agentified-website", "lost-and-found-pets", "open-data"], sample_queries: c.samples }],
  llm_router: { base_url: "https://api.otari.ai/api/v1", mock: false, byok_router: "https://api.otari.ai/api/v1" },
  allowed_peers: [],
  peer_policy: { mode: "closed", deny_origins: [], note: "Calls no other sites. Other agent sites may run this network and use its two public reads." },
  agent_mcp: { protocol: "nsdeploy-agent-mcp/v1", network: c.network, front_man: front, available: false, reason: "This is a static bundle; a public MCP facade requires an application host." },
  theme: { primary: c.color },
  linking: { protocol: "nsdeploy-link/v1", exports: [{ network: c.network, front_man: front, aliases: [c.network, front], url: c.network }], imports: [], link_updates: { mode: "browser-local" } },
  deployment: { mode: "static", self_contained_runtime: true, browser_mock: false, direct_byok: true, direct_mcp_requires_cors: true, public_mcp_facade: false },
  actions: { version: 1, module: "./site-actions.js", bridge: "./bridge/action-bridge.html", agentTools: ["search_records", "get_record"] },
  // Provenance for callers and agents: a spec section 7 extension (licensing, attribution), ignored by runtimes that do not read it.
  data_source: {
    dataset: c.sourceName, dataset_page: c.sourcePage, api: c.feed, record_id_field: ADAPTER_ID[c.adapter], license: c.license || "",
    read: "Live from the visitor's browser on each request; this site keeps no copy and has no server.",
    operator: "Independent desk built with the lost-pet-relay kit; not run or endorsed by the agency.",
    agency_office: c.office, corrections: "https://github.com/jisangj03-dev/lost-pet-relay/issues",
  },
};
await writeFile(path.join(out, "agent-manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
await writeFile(path.join(out, "links.json"), JSON.stringify({ version: 1, networks: { [c.network]: {} } }, null, 2) + "\n");
await writeFile(path.join(out, "vercel.json"), JSON.stringify({
  headers: [
    { source: "/(agent-manifest.json|links.json|agent-mcp.json|.*\\.network\\.json|\\.well-known/.*)", headers: [{ key: "Access-Control-Allow-Origin", value: "*" }] },
    { source: "/runtime/sandbox-worker.js", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'" }] },
  ],
}, null, 2) + "\n");

await writeFile(path.join(out, "_headers"), pagesHeaders(c.network));
execFileSync(process.execPath, [path.join(KIT, "scripts/build_network.mjs"), path.join(out, `${c.network}.hocon`), "--manifest", path.join(out, "agent-manifest.json")], { stdio: "inherit" });
