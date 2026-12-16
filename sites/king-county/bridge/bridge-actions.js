// The reads this desk shares with every other agent site. They return only what the
// agency already publishes on its open-data feed, so any site may ask ("*").
import { Desk } from "../js/desk.js";
import { deskActions } from "../js/action-defs.js";

export function registerActions(actions) {
  for (const def of deskActions({
    search: (args) => Desk.search(args),
    getRecord: (args) => Desk.getRecord(args),
  })) actions.register({ ...def, availability: "bridge", callerOrigins: ["*"] });
}
