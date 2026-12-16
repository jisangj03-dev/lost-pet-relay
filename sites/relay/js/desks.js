// Written by kit/make-relay.mjs from desks.local.json.
export const DESKS = {
  "king_county": {
    "name": "King County Pet Desk",
    "page": "http://localhost:8081/",
    "tool": "king_county_pet_desk",
    "covers": "the cities and areas of King County, Washington served by Regional Animal Services of King County",
    "origin": "http://localhost:8081",
    "url": "http://localhost:8081/king_county_pet_desk",
    "bridge": "http://localhost:8081/bridge/action-bridge.html",
    "custody": true
  },
  "austin_shelter": {
    "name": "Austin Shelter Intake Desk",
    "page": "http://localhost:8082/",
    "tool": "austin_shelter_desk",
    "covers": "animals taken in by Austin Animal Center (Austin and Travis County, Texas)",
    "origin": "http://localhost:8082",
    "url": "http://localhost:8082/austin_shelter_desk",
    "bridge": "http://localhost:8082/bridge/action-bridge.html",
    "custody": true
  },
  "austin_311": {
    "name": "Austin 311 Loose Animal Desk",
    "page": "http://[::1]:8083/",
    "tool": "austin_311_sightings_desk",
    "covers": "loose and found animal reports that Austin residents filed with 311",
    "origin": "http://[::1]:8083",
    "url": "http://[::1]:8083/austin_311_sightings_desk",
    "bridge": "http://[::1]:8083/bridge/action-bridge.html",
    "custody": false
  }
};
