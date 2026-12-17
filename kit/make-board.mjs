#!/usr/bin/env node
// Hold Board: a plain page on its own origin that calls the Austin desk's bridge, to show that any
// website can use a desk, not only the relay.
//
//   node kit/make-board.mjs <desks.json> <out folder>
import { pagesHeaders } from "./pages-headers.mjs";
import { cp, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const KIT = path.dirname(fileURLToPath(import.meta.url));
const [desksPath, out] = process.argv.slice(2);
if (!desksPath || !out) {
  console.error("usage: node kit/make-board.mjs <desks.json> <out folder>");
  process.exit(2);
}
const d = JSON.parse(await readFile(desksPath, "utf8")).austin_shelter;
const c = JSON.parse(await readFile(path.join(KIT, d.config), "utf8"));
const origin = new URL(d.origin).origin;
const desk = { name: c.name, origin, page: `${origin}/`, bridge: `${origin}/bridge/action-bridge.html` };

await rm(out, { recursive: true, force: true });
await cp(path.join(KIT, "../board"), out, { recursive: true });
await cp(path.join(KIT, "runtime"), path.join(out, "runtime"), { recursive: true });
await writeFile(path.join(out, "desk.js"), `// Written by kit/make-board.mjs from ${path.basename(desksPath)}.\nexport const DESK = ${JSON.stringify(desk, null, 2)};\n`);
// Browsers reject an IPv6 literal in a policy; for one (a local build only) allow its scheme.
const src = /^\w+:\/\/\[/.test(origin) ? origin.split("//")[0] : origin;
const csp = `default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self' ${src}; frame-src ${src}; object-src 'none'; base-uri 'none'; form-action 'none'`;
const index = path.join(out, "index.html");
await writeFile(index, (await readFile(index, "utf8")).replace('<meta charset="utf-8">', `<meta charset="utf-8">\n  <meta http-equiv="Content-Security-Policy" content="${csp}">`));
await writeFile(path.join(out, "_headers"), pagesHeaders());
console.log(`Hold Board written to ${out}; it calls ${desk.bridge}`);
