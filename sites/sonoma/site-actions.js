// The page's actions: the same reads as the search form, which also shows the result.
import { App } from "./js/app.js";
import { deskActions } from "./js/action-defs.js";

export function registerActions(actions) {
  for (const def of deskActions({
    search: (args) => App.page.search(args),
    getRecord: (args) => App.page.getRecord(args),
  })) actions.register(def);
}
