import assert from "node:assert/strict";
import { parseHTML } from "linkedom";
import { api } from "../custom_components/smarthome4u/frontend/api.js";
import { applyStates } from "../custom_components/smarthome4u/frontend/controls.js";
import { isEasy, rememberEasy, renderEasy } from "../custom_components/smarthome4u/frontend/easy.js";
import { setHost, closeDialog } from "../custom_components/smarthome4u/frontend/ui.js";

const { document, window } = parseHTML('<html><body><main class="shell"></main></body></html>');
Object.assign(globalThis, { document, window });
setHost(document);
const root = document.querySelector("main");
const lamp = { id: "light.test", name: "Lampička", available: true, state: "off",
  capability: { kind: "light" } };
const lock = { id: "lock.test", name: "Zámek", available: true, state: "locked",
  capability: { kind: "lock" } };
const model = { user: { id: "test" }, preset: "overview", dashboards: [{ id: "overview" }],
  rooms: [{ name: "Předsíň", entities: [lamp, lock] }], favorites: [lamp] };
assert.equal(isEasy(model), true);
assert.equal(isEasy({ ...model, board: { blocks: [] } }), false);
rememberEasy(model, false);
assert.equal(isEasy(model), false);
assert.equal(isEasy({ ...model, user: { id: "second" } }), true);
const actions = [];
api.action = async (...args) => actions.push(args);
renderEasy(root, { model });
const find = selector => root.querySelector(selector);
const update = (entity, values) => applyStates([Object.assign(entity, values)]);
find(".easy-action").click();
assert.deepEqual(actions, [["light.test", "turn_on"]]);
await Promise.resolve();
update(lamp, { state: "on" });
assert.equal(find(".easy-action").textContent, "Zhasnout");
update(lamp, { available: false });
assert.equal(find(".easy-action").disabled, true);
update(lock, { state: "unlocked" });
assert.equal(find("[data-return=alerts]").hidden, false);
const search = find("input");
search.value = "predsin zamek";
search.dispatchEvent(new window.Event("input"));
assert.equal(root.querySelectorAll(".easy-device").length, 1);
find(".easy-detail").click();
assert.ok(find(".dialog"));
assert.equal(actions.length, 1);
closeDialog();
console.log("Jednoduché ovládání, volba plochy, stavy a hledání: OK");
