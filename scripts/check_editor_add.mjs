import assert from "node:assert/strict";
import { parseHTML } from "linkedom";
import { api } from "../custom_components/smarthome4u/frontend/api.js";
import { renderHome } from "../custom_components/smarthome4u/frontend/view-home.js";
import { setHost } from "../custom_components/smarthome4u/frontend/ui.js";

const { document, window } = parseHTML("<html><body><main class='shell'></main></body></html>");
globalThis.document = document;
globalThis.window = window;
window.innerWidth = 1200;
setHost(document);

const saved = [];
api.dashboardHistory = async () => ({ undo: false, redo: false });
api.saveDashboard = async (...args) => { saved.push(args); };
const ctx = {
  editing: true,
  model: { preset: "test-board", dashboardTemplate: "blank",
    dashboards: [{ id: "test-board", name: "Test" }],
    board: { columns: 4, blocks: [] }, rooms: [], scenes: [] },
  allEntities: () => [],
  entityByRef: () => null,
  entityRef: (entity) => entity.ref,
  refresh: async () => {},
};

await renderHome(document.querySelector(".shell"), ctx);
assert.equal(document.querySelectorAll(".editbar__add, .dashboard-stage__add").length, 0,
  "editor must not show redundant add buttons");
assert.equal(document.querySelectorAll(".dashboard-studio__tab--active").length, 1);
assert.equal(document.querySelector(".dashboard-studio__tab--active").textContent, "Přidat");
assert.ok(document.querySelector(".dashboard-stage__empty")?.textContent.includes("Přidat"));
const type = [...document.querySelectorAll(".dashboard-studio__type")]
  .find((item) => item.textContent.includes("Úvod plochy"));
assert.ok(type, "card catalog must be visible on an empty dashboard");
type.click();
await new Promise((resolve) => setTimeout(resolve, 0));
assert.equal(saved.length, 1);
assert.equal(saved[0][0], "test-board");
assert.equal(saved[0][2][0].type, "headline");
assert.deepEqual(saved[0][2][0].position, { x: 0, y: 20, w: 400, h: 220 });

document.querySelector(".shell").replaceChildren();
window.innerWidth = 350;
await renderHome(document.querySelector(".shell"), { ...ctx, editing: false });
document.querySelector(".shell").replaceChildren();
await renderHome(document.querySelector(".shell"), ctx);
const panel = document.querySelector(".dashboard-editor__panel");
assert.ok(document.querySelector(".dashboard-stage--phone"));
const add = document.querySelector(".dashboard-editor__mobile-tools [data-tab='add']");
assert.equal(add.textContent, "+Přidat kartu");
assert.equal(panel.hidden, false);
add.click();
assert.ok(panel.querySelector(".dashboard-studio__type"),
  "phone editor must expose the same card catalog");
const typePhone = [...panel.querySelectorAll(".dashboard-studio__type")]
  .find((item) => item.textContent.includes("Úvod plochy"));
typePhone.click();
await new Promise((resolve) => setTimeout(resolve, 0));
assert.equal(saved.length, 1, "selecting a card must not save it yet on mobile");
const confirm = [...panel.querySelectorAll("button")].find((item) => item.textContent === "Přidat na plochu");
assert.ok(confirm, "mobile setup provides a separate confirmation");
confirm.click();
await new Promise((resolve) => setTimeout(resolve, 0));
assert.equal(saved.at(-1)[2][0].positionPhone.w, 1000,
  "new phone cards use the available width");
console.log("Editor add panel and dashboard save: OK");
