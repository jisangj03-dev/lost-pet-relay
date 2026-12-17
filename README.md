# Lost Pet Relay and the Shelter Desk Kit

Austin Animal Center holds a stray pet for 72 hours, then releases it for adoption or transfer ([Austin Animal Services](https://www.austintexas.gov/animal-services/lost-and-found-pets)). In King County, an animal nobody can identify is held for three days ([Regional Animal Services of King County](https://kingcounty.gov/en/dept/executive-services/animals-pets-pests/regional-animal-services/lost-pet)). The records that could bring it home are public, but each agency publishes them in its own place, in its own words.

This repository builds five [open agentic websites](https://github.com/cognizant-ai-labs/agentic-web), each on its own origin. None is run by an agency.

| Site | What its agent can do |
|---|---|
| **King County Pet Desk** | Search Regional Animal Services of King County's lost, found and adoptable records, read live. |
| **Austin Shelter Intake Desk** | Search Austin Animal Center intakes (with the name and birth date the center recorded, when it did), with the outcome that ended each stay in the center's outcomes feed (the first recorded on or after the intake), and the end of the 72-hour stray hold (for officer pickups, "if this was a loose pet"); while that hold runs, the card, on the desk's page and in the relay, opens with the hours left and the center to call with the ID. |
| **Austin 311 Loose Animal Desk** | Search loose-animal and found-animal requests Austin residents filed with 311. These are sightings, not animals in custody. |
| **Sonoma County Shelter Desk** | Search Sonoma County Animal Services intakes and their outcomes. Built last, from the kit, to test it. |
| **Lost Pet Relay** | Keep one report in your browser and ask the desks of your region, only after you allow it, which records fit and why. |

Each desk's `agent-manifest.json` also carries a `data_source` block (dataset, page, API, license, the record id field, the agency's office, who runs the desk and where to send corrections), and every record it returns carries `agency_data`, the agency's own JSON for that record. The relay links that JSON only when its host is the feed host it knows for that desk.

Each desk shares two read actions (`search_records`, `get_record`) through the reference runtime's cross-site action bridge, an extension of the specification outside its minimum profile, so any site can call it, not only the relay. **Hold Board** (`board/`, built with `node kit/make-board.mjs kit/desks.local.json sites/hold-board`) is such a site: a plain page with no AI and no agent that calls the Austin desk's `search_records` through its bridge, once for dogs and once for cats, oldest first (`oldest_first`), and lists those taken in as strays or by officers whose 72-hour hold has not ended, soonest end first. A desk answers at most 50 records, so when more exist, the holds that end last are the ones left out, and the page says so. Its read time is in Austin time, like the hold times. Nothing on any site asks for your name, phone number, address or microchip number.

## Two ways to ask

- **Check now** needs no AI key and uses no agent. The relay writes each desk's request as the same one line it hands the assistant, checks that line with the guard, shows it in one dialog, and after you allow it calls each desk's bridge and lists the first five records per desk: the most of your words shared (whole words, so "chest" does not match "Chestnut"; a word found in the breed counts twice), one up if its place contains your ZIP or city, one down if listed as the other sex, then the newest, with why, its outcome or hold, a labelled link and, for King County, the county's photo; the five stay in that order, with a line above them naming the holds still running among them, soonest end first. It sends no area filter, so a dog found one ZIP over still shows. Your description gets the room the 140-character limit leaves after the other fields, cut at a whole word, and the dialog lists any words left out. An owner's search asks Austin's shelter only for strays and officer pickups, and King County for found and adoptable animals; these per-desk rules live in the relay's code. It then joins the desks' answers (`relay/js/join.js`): a 311 report and an intake on the same hundred block and street (and direction, when both give one), the intake within 72 hours after, are listed together as a lead, from all records each desk returned (up to 25), not only the five shown. Over the 217 dog strays and officer pickups taken in from 2026-11-16 to 2026-12-15 whose place gives a block, 30 had a 311 report of any of its three animal types on that block in the 72 hours before (`kit/counts.mjs`, over the whole feeds; Check now reads at most 25 records per desk, so it can find fewer).
- **The assistant** uses your own AI key. It is instructed to ask each desk's agent, read every candidate against your description and give each a confidence (high, medium or low) with the reason. We ran it on three free local models through Ollama on a laptop CPU (qwen2.5 3B and 7B, qwen3 4B; every run is logged in `kit/assistant-runs/README.md`). In ten turns none got an answer from a desk: most answered from the watch list instead; in run 6 the relay's own guard refused a desk request because the model had copied a street address into it; and the 7B model said it had checked desks it never asked (runs 4 and 7b) and named records that do not exist (runs 6 and 7b). So the relay now checks the final answer in code: a record ID that no desk's search action returned in the conversation (the bridge's own output, not a desk agent's words) and that is not on the watch list gets a line under the answer saying so, and in run 7b that line named all three invented IDs. Then `get_report` was changed to list the watch list by ID only and to hand the model each desk's tool with its request ready to send. In run 8 the 7B model copied both requests word for word and invented nothing, but wrote the two calls out as text instead of making them, so it still got no answer. In run 9 qwen3 4B made real calls to the Austin desk: the guard refused the first, 6 characters over the limit, and the reference runtime's 90-second deadline for a message ran out before the second, because each model call took one to two minutes on the laptop's CPU; it said so and invented nothing. Check now needs no model at all. On the public site with a free hosted model through OpenRouter (nvidia/nemotron-3.5-super-vl:free, run 11) it asked the Austin shelter and 311 desks, each after the visitor allowed it, put 39113 first with its reasons and named only records the desks returned; its answer had one error, which we found by checking it against the source records: a dog born 2024-12-10 it called about 1 year 2 months old. That model is now the one "Connect with OpenRouter" sets; the earlier default, google/gemma-4-31b-it:free, was rate-limited by its provider both times we tried it that day (HTTP 429, run 10), and OpenRouter now falls back to it only when the default is rate-limited. Run 12 used that new default on the public relay: both desk calls, no rate limit, every shelter record as the source gives it, and one unsupported claim, again found by checking: it said the 311 reports match on sex, which the 311 feed does not record. Your messages, your saved report and the desks' answers go to the AI provider you choose.

On both paths, the relay refuses in code (not only in the prompt) any request to a desk that is over 140 characters, contains an email, a phone number, a long number such as a microchip (run together or in groups of three), or a street address in its common forms (a house number followed by a street type, a compass direction or "block of"; `relay/js/guard.js`, tested in `kit/smoke.mjs`), or is made with no saved report or to a desk outside the report's region. Check now runs the guard itself before its dialog, on the same one-line request the assistant is handed; the assistant's calls go through it from the runtime. The six runtime changes this needed (the guard, the full request on the consent card, two hooks for the answer check, and the OpenRouter default model and its fallback) are listed in `kit/runtime/README.md`. The relay page holds your AI key, so `make-relay.mjs` writes a strict Content-Security-Policy into it: its own scripts only, Trusted Types with the runtime's policy, and frames and connections only to the desks' origins, every AI provider the runtime's settings panel offers and local model servers on localhost (Ollama, LiteLLM, LM Studio) (`ROUTERS`; a router on any other origin, such as your own gateway, needs its origin added there and a rebuild), images only from itself, inline data and King County's photo host. Browsers reject an IPv6 literal in a policy, so for the local `[::1]` desk the local build also allows plain `http:`. The relay's `partner_rules` are the specification template's, copied unchanged as `build_network.mjs` requires; their lines on bookings and orders never apply here, and their "card that shows the first 140 characters" is the whole request, because longer ones are refused.

Saved records can be checked again later: **Check my watched records again** reads each one again. On the desks with an outcome feed (Austin intakes, Sonoma) it says whether the outcome changed since you last looked; on King County and Austin 311, whose feeds record no outcomes, it says the record is still listed, with the time.

## The Shelter Desk Kit

A desk is a config file plus, when the agency's columns are new, one adapter:

```
node kit/make-desk.mjs kit/configs/<agency>.json sites/<agency>
```

The script copies the desk page and the browser runtime, writes the agent network, manifest and bridge, and runs the specification's build check. Adapters live in `kit/desk/js/desk.js`; the four there are 26 (King County), 41 (Austin intakes, including the outcome lookup), 26 (Austin 311) and 26 (Sonoma) lines. The Sonoma desk took one adapter, one 24-line config and one line in `kit/desks.local.json`; the relay then needed its region in the form, the region list and the `save_report` schema, its time zone, its tool name in the relay's instructions, and, because Sonoma's feed gives no ZIP for where an animal was found, a rule that sends a city-only desk the city.

Then build the relay against the desks' origins:

```
node kit/make-relay.mjs kit/desks.local.json sites/relay
```

## Live sites

Each site is a Cloudflare Workers static-assets project on its own origin: the [relay](https://lostpet-relay.musunsai.workers.dev/), the [King County](https://lostpet-king-county.musunsai.workers.dev/), [Austin shelter](https://lostpet-austin-shelter.musunsai.workers.dev/), [Austin 311](https://lostpet-austin-311.musunsai.workers.dev/) and [Sonoma](https://lostpet-sonoma.musunsai.workers.dev/) desks, and the [Hold Board](https://lostpet-hold-board.musunsai.workers.dev/). The builders write a `_headers` file with the CORS and worker Content-Security-Policy headers the runtime needs (`kit/pages-headers.mjs`). The relay and the Hold Board are built against `kit/desks.prod.json` and deployed from that build, for example:

```
node kit/make-relay.mjs kit/desks.prod.json <out>/relay
npx wrangler deploy --name lostpet-relay --assets <out>/relay --compatibility-date 2026-12-10
```

From the relay's public origin, each desk passes the specification's partner check:

```
$ node kit/scripts/check_partner.mjs https://lostpet-sonoma.musunsai.workers.dev/sonoma_shelter_desk --origin https://lostpet-relay.musunsai.workers.dev
OK: https://lostpet-sonoma.musunsai.workers.dev/sonoma_shelter_desk can be called from https://lostpet-relay.musunsai.workers.dev.
```

(the same line for the other three desks; it also warns that Cloudflare redirects `bridge/action-bridge.html` to `bridge/action-bridge`, which the runtime follows).

## Run it locally

```
node kit/scripts/serve_site.mjs sites/relay --port 8080
node kit/scripts/serve_site.mjs sites/king-county --port 8081 --open-as localhost
node kit/scripts/serve_site.mjs sites/austin-shelter --port 8082 --open-as localhost
node kit/scripts/serve_site.mjs sites/austin-311 --host ::1 --port 8083
node kit/scripts/serve_site.mjs sites/sonoma --port 8084 --open-as localhost
node kit/scripts/serve_site.mjs sites/hold-board --port 8085
```

Open http://127.0.0.1:8080/ (the relay) and http://127.0.0.1:8085/ (the Hold Board). On this machine, each desk passes the specification's partner check from the relay's local origin:

```
$ node kit/scripts/check_partner.mjs http://localhost:8084/sonoma_shelter_desk --origin http://127.0.0.1:8080
OK: http://localhost:8084/sonoma_shelter_desk can be called from http://127.0.0.1:8080.
```

(the same line for `localhost:8081/king_county_pet_desk`, `localhost:8082/austin_shelter_desk` and `[::1]:8083/austin_311_sightings_desk`).

## Checks you can run

- `node kit/smoke.mjs` searches all four desks against the live feeds without a model and checks that species filters are strict (a 311 found-animal request, whose species the feed leaves blank, is kept), that outcomes are attached and that `oldest_first` sorts oldest first; it checks that the guard refuses each form it claims to and passes ordinary descriptions, and that a long description is cut at whole words with the rest reported.
- `node kit/eval.mjs 55` (55 days back) measures ranking on real outcomes. Austin publishes which animals were "Reclaimed" by their owners. For each reclaimed stray or officer pickup, it searches the Austin desk with the species and a date two days before intake (the first five rows also with an area; the rest as Check now sends it), and records where the animal that went home ranks. Run on 2026-12-16 over 72 animals (intakes since 2026-10-22):

  | Search | Description used | Median candidates | In top 5 | First |
  |---|---|---|---|---|
  | area = ZIP where found | none (newest first) | 17 | 33% | 11% |
  | area = ZIP where found | the agency's own breed and colors | 17 | 100% | 82% |
  | area = ZIP where found | rule paraphrase (nicknames, colors reordered) | 17 | 99% | 81% |
  | area = Austin | rule paraphrase | 279 | 63% | 40% |
  | area = Austin | colors only (species set; no sex or kind) | 279 | 17% | 8% |
  | **as Check now sends it**: no area, strays and officer pickups, sex, ZIP as a sorting signal | rule paraphrase | 282 | 100% | 83% |
  | as Check now sends it | colors only (species, sex and kind still set) | 282 | 90% | 54% |
  | as Check now sends it, but the ZIP matches nothing | rule paraphrase | 282 | 79% | 46% |
  | as Check now sends it, 68 animals that went home with a name | the name it went home under, plus colors | 270 | 100% | 99% |

  The paraphrases come from fixed rules in the script. Their nicknames ("pittie", "lab", "husky") are also in the desk's synonym table, so these rows test that table, not real owners' language: Austin publishes no owners' lost reports. Check now uses the report's own ZIP only to move records up; here the ZIP where the animal was found stands in for the owner's ZIP, which the feed does not give. A pet found outside its owner's ZIP gets no lift from it, and the second-to-last row measures that case. The last row is an upper bound: Austin's feed updates intake rows after intake, so the name may have been added when the owner came. Read the same day, only 9 of the 39 strays and officer pickups taken in during the previous 72 hours and still without an outcome carried a name, and 65 of 108 taken in since December 1. So the relay asks for the pet's name, but does not count on it in the hold that matters. Output: `kit/eval-result.txt`.
- `node kit/counts.mjs` prints the Socrata queries behind the counts in our write-up and computes the same-block figure; the ranking numbers come from `kit/eval.mjs`. For 2026-11-16 to 2026-12-15, read 2026-12-16 06:00 UTC: 711 Austin 311 "Loose Dog" reports; 316 intakes of dogs and puppies at Austin Animal Center as strays or by officers; King County 122 found, 52 lost, 21 adoptable; Sonoma County 110 stray dogs; of 217 of those Austin dog intakes whose place gives a block, 30 had a 311 animal report (any of the three types) on that block in the 72 hours before. Agencies add records late, so later runs can differ.

## Data and licenses

- King County: [Lost, found, adoptable pets](https://data.kingcounty.gov/d/yaai-7frk), Public Domain (King County Open Data). Records link to the county's public animal search; photos are the county's.
- Austin: [Austin Animal Center Intakes](https://datahub.austintexas.gov/d/pyqf-r2dc) and [Outcomes](https://datahub.austintexas.gov/d/gsvs-ypi7), public domain unless noted (City of Austin Open Data terms); [Austin 311 Public Data](https://datahub.austintexas.gov/d/xwdj-i9he), Public Domain. Austin's open feeds give no link per animal or per 311 request, so those links go to the agency's general page and say which ID to give.
- Sonoma County: [Animal Shelter Intake and Outcome](https://data.sonomacounty.ca.gov/d/924a-vesw), County of Sonoma Department of Health Services. The dataset names no license; use is under the SoCo Data terms of use, which provide the data as is. The feed gives the city responsible for each intake, not a street or ZIP for where the animal was found (its only ZIP column is where the animal went).

A record that fits is a lead, not a match. Always confirm with the shelter, in person or by phone.

## License

The browser runtime, templates and scripts in `kit/runtime`, `kit/templates` and `kit/scripts` come from [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web) under the Apache License 2.0 (`kit/LICENSE-agentic-web`), with the six changes listed in `kit/runtime/README.md`. Everything else is released under the same license.
