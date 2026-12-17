// Written by kit/make-desk.mjs from sonoma.json.
export const CONFIG = {
  "name": "Sonoma County Shelter Desk",
  "adapter": "sonoma",
  "feed": "https://data.sonomacounty.ca.gov/resource/924a-vesw.json",
  "sourceName": "Animal Shelter Intake and Outcome, County of Sonoma Department of Health Services (SoCo Data)",
  "sourcePage": "https://data.sonomacounty.ca.gov/Government/Animal-Shelter-Intake-and-Outcome/924a-vesw",
  "recordPage": "https://sonomacounty.gov/health-and-human-services/health-services/divisions/public-health/animal-services/lost-and-found-animals/found-pets",
  "maxDays": 60,
  "covers": "animals taken in by Sonoma County Animal Services (Santa Rosa, Petaluma, Windsor, Healdsburg, other cities it serves and unincorporated Sonoma County, California); the feed gives the city responsible for each intake, not a street or ZIP for where the animal was found",
  "kinds": [
    "stray",
    "confiscate",
    "owner surrender",
    "quarantine",
    "adoption return",
    "born here"
  ],
  "kindHelp": "stray = found loose and brought in; confiscate = taken by an officer; quarantine = held in quarantine; owner surrender; adoption return; born here",
  "holdRule": "",
  "license": "No license named on the dataset; use is under the County of Sonoma SoCo Data terms of use (data as is, no warranty)",
  "cityOnly": true
};
