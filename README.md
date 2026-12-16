# Lost Pet Relay and the Shelter Desk Kit

When a dog gets out in Austin, the shelter holds it for 72 hours before it can be adopted or transferred. In King County, an animal nobody can identify is held for three days. The records that could bring it home are public, but each agency publishes them in its own place, in its own words.

This repository builds four [open agentic websites](https://github.com/cognizant-ai-labs/agentic-web), each on its own origin:

| Site | What its agent can do |
|---|---|
| **King County Pet Desk** | Search Regional Animal Services of King County's lost, found and adoptable records, read live. |
| **Austin Shelter Intake Desk** | Search Austin Animal Center intakes, and check whether an animal has an outcome yet. |
| **Austin 311 Loose Animal Desk** | Search loose and found animal reports Austin residents filed with 311. These are sightings, not animals in custody. |
| **Lost Pet Relay** | Keep one report in your browser, ask the desks of your region (each after you agree on a consent card), and say which records fit and why. |

Each desk shares two read actions through its bridge (`search_records`, `get_record`), so any agentic website can call it, not only the relay. None of the sites is run by an agency, and none asks for a name, phone number or address.

## The Shelter Desk Kit

A desk is one config file. To stand up a desk for another agency's open data:

```
node kit/make-desk.mjs kit/configs/<agency>.json sites/<agency>
```

The script copies the desk page and the browser runtime, writes the agent network and manifest, and runs the specification's build check. If the agency's feed uses new column names, add one adapter to `kit/desk/js/desk.js` (each of the three adapters there is 25 to 30 lines).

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
```

Open http://127.0.0.1:8080/ and connect an AI provider in the assistant's settings (bring your own key). `node kit/smoke.mjs` checks the three desks against the live feeds without a model.

## Data

- King County: [Lost, found, adoptable pets](https://data.kingcounty.gov/d/yaai-7frk), King County Open Data.
- Austin: [Austin Animal Center Intakes](https://data.austintexas.gov/d/pyqf-r2dc) and [Outcomes](https://data.austintexas.gov/d/gsvs-ypi7), and [Austin 311 Public Data](https://data.austintexas.gov/d/xwdj-i9he), City of Austin Open Data.

A match is a lead, not a confirmation. Always confirm with the shelter.

## License

The browser runtime, templates and scripts in `kit/runtime`, `kit/templates` and `kit/scripts` come from [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web) under the Apache License 2.0 (`kit/LICENSE-agentic-web`). Everything else is released under the same license.
