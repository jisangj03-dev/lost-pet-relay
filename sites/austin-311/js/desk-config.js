// Written by kit/make-desk.mjs from austin_311.json.
export const CONFIG = {
  "name": "Austin 311 Loose Animal Desk",
  "adapter": "austin_311",
  "feed": "https://datahub.austintexas.gov/resource/xwdj-i9he.json",
  "sourceName": "Austin 311 Public Data, loose and found animal requests (City of Austin Open Data)",
  "sourcePage": "https://datahub.austintexas.gov/Utilities-and-City-Services/Austin-311-Public-Data/xwdj-i9he",
  "recordPage": "https://311.austintexas.gov/",
  "maxDays": 30,
  "covers": "loose and found animal reports that Austin residents filed with 311",
  "kinds": [
    "loose dog",
    "loose animal not dog",
    "found animal assistance"
  ],
  "kindHelp": "loose dog and loose animal not dog = a resident saw an animal running loose at a place and time; found animal assistance = a resident has found an animal. The reports carry no description of the animal.",
  "holdRule": "",
  "license": "Public Domain (City of Austin Open Data)",
  "cityOnly": false
};
