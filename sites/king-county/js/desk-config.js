// Written by kit/make-desk.mjs from king_county.json.
export const CONFIG = {
  "name": "King County Pet Desk",
  "adapter": "king_county",
  "feed": "https://data.kingcounty.gov/resource/yaai-7frk.json",
  "sourceName": "Regional Animal Services of King County, \"Lost, found, adoptable pets\" (King County Open Data)",
  "sourcePage": "https://data.kingcounty.gov/Pets/Lost-found-adoptable-pets/yaai-7frk",
  "recordPage": "https://kingcounty.gov/en/dept/executive-services/animals-pets-pests/regional-animal-services/lost-pet",
  "maxDays": 90,
  "covers": "the cities and areas of King County, Washington served by Regional Animal Services of King County",
  "kinds": [
    "lost",
    "found",
    "adoptable"
  ],
  "kindHelp": "lost = an owner's report of a missing pet; found = an animal the agency took in or is holding; adoptable = past its holding period and up for adoption",
  "holdRule": "Found animals that cannot be identified are held for three days, pets with a registered microchip for five days, pets with a current King County license for 15 days (kingcounty.gov, read 2026-12-16).",
  "license": "Public Domain (King County Open Data)",
  "cityOnly": false
};
