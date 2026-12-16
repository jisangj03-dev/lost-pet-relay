// Written by kit/make-desk.mjs from austin_shelter.json.
export const CONFIG = {
  "name": "Austin Shelter Intake Desk",
  "adapter": "austin_intake",
  "feed": "https://datahub.austintexas.gov/resource/pyqf-r2dc.json",
  "sourceName": "Austin Animal Center Intakes and Outcomes (City of Austin Open Data)",
  "sourcePage": "https://datahub.austintexas.gov/Health-and-Community-Services/Austin-Animal-Center-Intakes/pyqf-r2dc",
  "recordPage": "https://www.austintexas.gov/animal-services/lost-and-found-pets",
  "maxDays": 60,
  "covers": "animals taken in by Austin Animal Center (Austin and Travis County, Texas)",
  "kinds": [
    "stray",
    "aco - impound",
    "owner surrender",
    "returns"
  ],
  "kindHelp": "stray = brought in by a finder; aco - impound = picked up by an animal protection officer; owner surrender; returns = returned after adoption",
  "holdRule": "Stray pets are held for 72 hours and then are released for adoption or transfer (austintexas.gov, read 2026-12-16).",
  "license": "Public domain unless noted (City of Austin Open Data terms)",
  "cityOnly": false
};
