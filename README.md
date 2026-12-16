# Lost Pet Relay and the Shelter Desk Kit

Austin Animal Center holds a stray pet for 72 hours, then releases it for adoption or transfer. In King County, an animal nobody can identify is held for three days. The records that could bring it home are public, but each agency publishes them in its own place, in its own words.

This repository builds five [open agentic websites](https://github.com/cognizant-ai-labs/agentic-web), each on its own origin. None is run by an agency.

| Site | What its agent can do |
|---|---|
| **King County Pet Desk** | Search Regional Animal Services of King County's lost, found and adoptable records, read live. |
| **Austin Shelter Intake Desk** | Search Austin Animal Center intakes, with each animal's outcome from the center's outcomes feed and the end of a stray's 72-hour hold. |
| **Austin 311 Loose Animal Desk** | Search loose-animal reports Austin residents filed with 311. These are sightings, not animals in custody. |
| **Sonoma County Shelter Desk** | Search Sonoma County Animal Services intakes and their outcomes. Built last, from the kit, to test it. |
| **Lost Pet Relay** | Keep one report in your browser and ask the desks of your region, each after you allow it, which records fit and why. |

Each desk shares two read actions through its action bridge (`search_records`, `get_record`), so any site can call it, not only the relay. Nothing on any site asks for a name, phone number, address or microchip number.

## Two ways to ask

- **Check now** needs no AI key. The relay shows the exact request for each desk, and after you allow it, calls each desk's bridge and lists the five closest records per desk, with why each was ranked, its outcome or hold, and a labelled link.
- **The assistant** uses your own AI key. It asks each desk's agent, reads every candidate against your description, and gives each a confidence (high, medium or low) with the reason. What you type to it goes to the AI provider you choose.

Either way, the relay refuses in code (not only in the prompt) any request to a desk that is over 140 characters, contains an email, a phone number, a long number such as a microchip, or a street address, or goes to a desk outside the report's region. The two runtime changes this needed are listed in `kit/runtime/README.md`.

Saved records can be checked again later: **Check my watched records again** reads each one and says whether its outcome changed since you last looked.

## The Shelter Desk Kit

A desk is a config file plus, when the agency's columns are new, one adapter:

```
node kit/make-desk.mjs kit/configs/<agency>.json sites/<agency>
```

The script copies the desk page and the browser runtime, writes the agent network, manifest and bridge, and runs the specification's build check. Adapters live in `kit/desk/js/desk.js`; the four there are 26 (King County), 38 (Austin intakes, including the outcome lookup), 26 (Austin 311) and 26 (Sonoma) lines. The Sonoma desk took one adapter, one 24-line config and one line in `kit/desks.local.json`; the relay then needed its region in three places (the form, the region list, the `save_report` schema) and its tool name in the relay's instructions.

Then build the relay against the desks' origins:

```
node kit/make-relay.mjs kit/desks.local.json sites/relay
```

## Run it locally

```
node kit/scripts/serve_site.mjs sites/relay --port 8080
node kit/scripts/serve_site.mjs sites/king-county --port 8081 --open-as localhost
node kit/scripts/serve_site.mjs sites/austin-shelter --port 8082 --open-as localhost
node kit/scripts/serve_site.mjs sites/austin-311 --host ::1 --port 8083
node kit/scripts/serve_site.mjs sites/sonoma --port 8084 --open-as localhost
```

Open http://127.0.0.1:8080/. Each desk passes the specification's partner check from the relay's origin:

```
$ node kit/scripts/check_partner.mjs http://localhost:8084/sonoma_shelter_desk --origin http://127.0.0.1:8080
OK: http://localhost:8084/sonoma_shelter_desk can be called from http://127.0.0.1:8080.
```

(the same line for `localhost:8081/king_county_pet_desk`, `localhost:8082/austin_shelter_desk` and `[::1]:8083/austin_311_sightings_desk`).

## Checks you can run

- `node kit/smoke.mjs` searches all four desks against the live feeds without a model and checks that species filters are strict and outcomes are attached.
- `node kit/eval.mjs 55` measures ranking on real outcomes. Austin publishes which animals were "Reclaimed" by their owners. For each reclaimed stray or officer pickup, it searches the Austin desk with the species, the ZIP where the animal was found and a date two days before intake, and records where the animal that went home ranks. Run on 2026-12-16 over 72 animals (intakes since 2026-10-22):

  | Description used | In top 5 | First |
  |---|---|---|
  | none (newest first) | 32% | 11% |
  | the agency's own words | 100% | 82% |
  | an owner's paraphrase (nicknames, colors reordered) | 97% | 81% |

  The paraphrases come from fixed rules in the script, not from real owners: Austin publishes no owners' lost reports. The ZIP filter leaves a median of 18 candidates, so this shows the ranking within an area, not a search of the whole city. Output: `kit/eval-result.txt`.
- `node kit/counts.mjs` prints the Socrata queries behind the numbers in our write-up. For 2026-11-16 to 2026-12-15, read 2026-12-16: 711 Austin 311 "Loose Dog" reports; 315 dogs and puppies taken in by Austin Animal Center as strays or by officers; King County 120 found, 52 lost, 17 adoptable; Sonoma County 110 stray dogs. Agencies add records late, so later runs can differ.

## Data and licenses

- King County: [Lost, found, adoptable pets](https://data.kingcounty.gov/d/yaai-7frk), Public Domain (King County Open Data). Records link to the county's public animal search; photos are the county's.
- Austin: [Austin Animal Center Intakes](https://data.austintexas.gov/d/pyqf-r2dc) and [Outcomes](https://data.austintexas.gov/d/gsvs-ypi7), public domain unless noted (City of Austin Open Data terms); [Austin 311 Public Data](https://data.austintexas.gov/d/xwdj-i9he), Public Domain. Austin has no public page per animal or per 311 request, so those links go to the agency's general page and say which ID to give.
- Sonoma County: [Animal Shelter Intake and Outcome](https://data.sonomacounty.ca.gov/d/924a-vesw), County of Sonoma Department of Health Services. The dataset names no license; use is under the SoCo Data terms of use, which provide the data as is. The feed gives the city, not a street or ZIP.

A record that fits is a lead, not a match. Always confirm with the shelter, in person or by phone.

## License

The browser runtime, templates and scripts in `kit/runtime`, `kit/templates` and `kit/scripts` come from [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web) under the Apache License 2.0 (`kit/LICENSE-agentic-web`), with the two changes listed in `kit/runtime/README.md`. Everything else is released under the same license.
