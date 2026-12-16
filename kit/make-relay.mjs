#!/usr/bin/env node
// Lost Pet Relay: the owner's and finder's site. Its assistant keeps the report in this
// browser and asks the shelter desks of the report's region, each a separate agentic
// site, after the visitor agrees on a consent card.
//
//   node kit/make-relay.mjs <desks.json> <out folder>
//
// desks.json maps a desk id to its config and the origin it is served from
// (kit/desks.local.json for local tests, kit/desks.prod.json for the live sites).
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const KIT = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(KIT, "../relay");
const NETWORK = "lost_pet_relay";
const FRONT = `${NETWORK}_assistant`;
const [desksPath, out] = process.argv.slice(2);
if (!desksPath || !out) {
  console.error("usage: node kit/make-relay.mjs <desks.json> <out folder>");
  process.exit(2);
}

const desks = {};
for (const [id, d] of Object.entries(JSON.parse(await readFile(desksPath, "utf8")))) {
  const c = JSON.parse(await readFile(path.join(KIT, d.config), "utf8"));
  const origin = new URL(d.origin).origin;
  // The runtime names a partner tool after the URL path: safeName(agentName).
  desks[id] = { name: c.name, page: `${origin}/`, url: `${origin}/${c.network}`, tool: c.network, covers: c.covers, origin, kinds: c.kinds, cityOnly: Boolean(c.cityOnly), feedHost: new URL(c.feed).host };
}

const template = (await readFile(path.join(KIT, "templates/network.hocon"), "utf8")).replace(/\r\n/g, "\n");
const block = (name) => {
  const m = template.match(new RegExp(`"${name}": """\\n([\\s\\S]*?)\\n"""`));
  if (!m) throw new Error(`templates/network.hocon has no ${name}`);
  return m[1];
};
const grounding = block("grounding_rules")
  .replace(/^TODO: .*$/m, "This site cannot hold, adopt or reclaim animals, file reports, contact anyone, or search outside Austin, King County and Sonoma County. No agency runs it.")
  .replace("website_<read_action>", "website_get_report (its desks_for_region and all_desks pages)")
  .replace("Never invent prices, availability, times, IDs, order numbers or statuses.", "Never invent dates, IDs, outcomes or statuses.")
  .replace(/^Offer only what your tools can do\..*$/m, "Offer only what your tools can do: keep the report and watch list, and ask the desks.");
// Copied unchanged, as build_network.mjs requires. Its generic lines on bookings and orders never apply here;
// its "first 140 characters" is the whole request, because the relay refuses longer ones in code (relay.js guard).
const partnerRules = block("partner_rules").replace("website_<read_action>", "website_get_report");

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
await cp(SRC, out, { recursive: true });
await cp(path.join(KIT, "runtime"), path.join(out, "runtime"), { recursive: true });

const pub = Object.fromEntries(Object.entries(desks).map(([id, d]) => [id, { name: d.name, page: d.page, tool: d.tool, covers: d.covers, origin: d.origin, url: d.url, bridge: `${d.origin}/bridge/action-bridge.html`, custody: !d.kinds.some((k) => k.startsWith("loose")), cityOnly: d.cityOnly, feedHost: d.feedHost }]));
// The page holds the visitor's AI key, so it gets a strict policy: its own scripts only, the desks' origins
// for their bridge frames, and only these AI providers. To allow another provider, add it to ROUTERS.
const ROUTERS = ["https://api.otari.ai", "https://eu.api.otari.ai", "https://otari.ai", "https://openrouter.ai", "https://api.openai.com", "https://generativelanguage.googleapis.com", "http://localhost:11434", "http://127.0.0.1:11434"];
// Browsers reject an IPv6 literal such as http://[::1]:8083 in a policy; for one (a local build only) allow its scheme.
const deskOrigins = [...new Set(Object.values(desks).map((d) => (/^\w+:\/\/\[/.test(d.origin) ? d.origin.split("//")[0] : d.origin)))];
const csp = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
  `connect-src 'self' ${[...deskOrigins, ...ROUTERS].join(" ")}`, `frame-src ${deskOrigins.join(" ")}`, "worker-src 'self' blob:",
  "object-src 'none'", "base-uri 'none'", "form-action 'self'", "require-trusted-types-for 'script'", "trusted-types agentify-website",
].join("; ");
const indexPath = path.join(out, "index.html");
await writeFile(indexPath, (await readFile(indexPath, "utf8")).replace('<meta charset="utf-8">', `<meta charset="utf-8">\n  <meta http-equiv="Content-Security-Policy" content="${csp}">`));
await writeFile(path.join(out, "js/desks.js"), `// Written by kit/make-relay.mjs from ${path.basename(desksPath)}.\nexport const DESKS = ${JSON.stringify(pub, null, 2)};\n`);

const deskLines = Object.values(desks).map((d) => `- ${d.tool} is the ${d.name}: ${d.covers} (${d.kinds.join(", ")}).`).join("\n");
const description = "Keeps one lost or found pet report in your browser and asks the public shelter desks for your area, each after you agree, which records fit it and why. Austin, King County and Sonoma County. Unofficial.";
const samples = [
  "I lost my dog in Austin 78745 on December 12. She is a black and white pit bull mix, female. Check the shelters.",
  "I found a gray tabby cat in Kent, King County, yesterday. Has anyone reported it lost?",
  "Check again for my saved report.",
];
const hocon = `# Lost Pet Relay. Written by kit/make-relay.mjs; the source of truth for ${NETWORK}.network.json.
{
    "metadata": {
        "description": ${JSON.stringify(description)},
        "sample_queries": ${JSON.stringify(samples)}
    },
    "llm_config": {
        "model_name": "alibaba/qwen3.8-flash"
    },
    "max_steps": 16,
    "cruse": {
        "version": 1
    },
    "link_labels": ${JSON.stringify(Object.fromEntries(Object.values(desks).map((d) => [d.url, d.name])), null, 8).replace(/\n\}$/, "\n    }")},
    "commondefs": {
        "replacement_strings": {
            "site_name": "Lost Pet Relay",

            "grounding_rules": """
${grounding}
""",

            "partner_rules": """
${partnerRules}
""",

            "cruse_rules": """
${block("cruse_rules")}
"""
        }
    },
    "tools": [
        {
            "name": "${FRONT}",
            "function": {
                "description": "Helps a person who lost or found a dog or cat check the public shelter desks of their area for matching records.",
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
You are the assistant of {site_name}, an unofficial site for people who lost or found a pet. You keep a report and watch list and ask its region's desks, separate sites over public agency records.
{grounding_rules}
How to work:
- First call website_get_report; if no report is saved, ask what is missing and save it with website_save_report. Never ask for names, contacts, addresses or chips.
- To check the shelters, always ask the desks in this turn: the watch list holds records seen earlier, not a new search, so never present a watched record as a search result.
- Ask only the region's desks, once each: Austin ${desks.austin_shelter.tool} and ${desks.austin_311.tool}; King County ${desks.king_county.tool}; Sonoma ${desks.sonoma.tool} (city only). Send species, sex, colors, breed, marks, ZIP or city, date.
- 311 records are sightings, not custody. A King County finder asks for LOST records. Austin publishes no owners' lost reports.
- If a 311 report and an Austin intake share a hundred block and the intake came within 72 hours after the report, say so: it may be the same animal, seen loose and then taken in. It is a lead, not proof.
- Count as a match only what the record shows. If it gives no age, size or marks, say it cannot show them; never say they match. Say a hold is still running only from the desk's own hold note.
- Merge, at most five records: desk, id, custody or sighting, confidence (high/medium/low) and why, matches, mismatches, what it cannot show, where, when, outcome or hold, link label. If none fits, say what you searched. End with each desk's source, license, read time.
- Desks only read records. The site refuses in code requests over 140 characters, with contacts or an address, or outside the region.
- The agency must confirm a match. Austin holds strays 72 hours; King County, animals without ID 3 days.
- website_save_candidate watches a record; website_remove_candidate drops one; website_clear_my_data only if asked.
{partner_rules}
{cruse_rules}
""",
            "tools": [
                "website_get_report",
                "website_save_report",
                "website_save_candidate",
                "website_remove_candidate",
                "website_clear_my_data",
${Object.values(desks).map((d) => `                ${JSON.stringify(d.url)}`).join(",\n")}
            ]
        }
    ]
}
`;
await writeFile(path.join(out, `${NETWORK}.hocon`), hocon);

const manifest = {
  brand: "Lost Pet Relay",
  networks: [{ name: NETWORK, front_man: FRONT, hocon: `./${NETWORK}.network.json`, description, tags: ["agentified-website", "lost-and-found-pets", "open-data"], sample_queries: samples }],
  llm_router: { base_url: "https://api.otari.ai/api/v1", mock: false, byok_router: "https://api.otari.ai/api/v1" },
  allowed_peers: Object.values(desks).map((d) => d.origin),
  peer_policy: { mode: "closed", deny_origins: [], note: "Calls only the shelter desks listed in allowed_peers, each after the visitor agrees." },
  agent_mcp: { protocol: "nsdeploy-agent-mcp/v1", network: NETWORK, front_man: FRONT, available: false, reason: "This is a static bundle; a public MCP facade requires an application host." },
  theme: { primary: "#b4472b" },
  linking: { protocol: "nsdeploy-link/v1", exports: [{ network: NETWORK, front_man: FRONT, aliases: [NETWORK, FRONT], url: NETWORK }], imports: [], link_updates: { mode: "browser-local" } },
  deployment: { mode: "static", self_contained_runtime: true, browser_mock: false, direct_byok: true, direct_mcp_requires_cors: true, public_mcp_facade: false },
  actions: { version: 1, module: "./site-actions.js", bridge: "./bridge/action-bridge.html", agentTools: ["get_report", "save_report", "save_candidate", "remove_candidate", "clear_my_data"] },
};
await writeFile(path.join(out, "agent-manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
await writeFile(path.join(out, "links.json"), JSON.stringify({ version: 1, networks: { [NETWORK]: {} } }, null, 2) + "\n");
await writeFile(path.join(out, "vercel.json"), JSON.stringify({
  headers: [
    { source: "/(agent-manifest.json|links.json|agent-mcp.json|.*\\.network\\.json|\\.well-known/.*)", headers: [{ key: "Access-Control-Allow-Origin", value: "*" }] },
    { source: "/runtime/sandbox-worker.js", headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'" }] },
  ],
}, null, 2) + "\n");

execFileSync(process.execPath, [path.join(KIT, "scripts/build_network.mjs"), path.join(out, `${NETWORK}.hocon`), "--manifest", path.join(out, "agent-manifest.json")], { stdio: "inherit" });
