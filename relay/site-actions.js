// The relay page's actions. The report and the watch list stay in this browser.
import { App } from "./js/relay.js";

export function registerActions(actions) {
  actions.register({
    name: "get_report",
    description: "Read the visitor's saved report (lost or found, species, sex, looks, date, ZIP or city, region), the shelter desks for that region with their network tool names and pages, every desk's page, and the watch list. Call it first in each turn: the visitor can change the form at any time. Changes nothing.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => App.page.getReport(),
  });
  actions.register({
    name: "save_report",
    description: "Save the visitor's report when they describe their pet in the chat instead of the form. Only with what they said. Replaces the saved report; the visitor can edit it in the form.",
    effect: "write",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["mode", "species", "looks", "date", "area", "region"],
      properties: {
        mode: { type: "string", enum: ["lost", "found"] },
        species: { type: "string", enum: ["dog", "cat"] },
        sex: { type: "string", enum: ["Male", "Female", ""] },
        looks: { type: "string", maxLength: 300 },
        date: { type: "string", format: "date" },
        area: { type: "string", maxLength: 80, description: "ZIP code or city only, never a street address." },
        region: { type: "string", enum: ["austin", "king_county", "sonoma"] },
      },
    },
    execute: (args) => {
      const result = App.page.saveReport(args);
      if (result.ok) App.page.fill();
      return result.ok ? App.page.getReport() : result;
    },
  });
  actions.register({
    name: "save_candidate",
    description: "Add one record a desk returned to the visitor's watch list, when they ask. Give the desk's name exactly as in get_report, the record id, a one-line summary (what it is, where, when, why it may fit) and the record's https link from the desk's answer. Removable on the page.",
    effect: "write",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["desk", "id", "summary"],
      properties: {
        desk: { type: "string", maxLength: 60 },
        id: { type: "string", minLength: 3, maxLength: 20 },
        summary: { type: "string", maxLength: 200 },
        link: { type: "string", maxLength: 300 },
      },
    },
    execute: (args) => App.page.saveCandidate(args),
  });
  actions.register({
    name: "remove_candidate",
    description: "Remove one record from the watch list, when the visitor asks. Give the desk and id as listed in get_report's watch_list.",
    effect: "write",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["desk", "id"],
      properties: { desk: { type: "string", maxLength: 60 }, id: { type: "string", minLength: 3, maxLength: 20 } },
    },
    execute: (args) => App.page.removeCandidate(args),
  });
  actions.register({
    name: "clear_my_data",
    description: "Delete the visitor's report and watch list from this browser, only when they ask. It cannot be undone. The browser asks the visitor to confirm first.",
    effect: "irreversible",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => App.page.clearMyData(),
  });
}
