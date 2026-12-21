import { t, describeState } from "./i18n.js";
import { h } from "./ui.js";
import { deviceAccent, icon, iconFor } from "./icons.js";
import { watch, openControls, bindTileActions } from "./controls.js";
import { api } from "./api.js";

const memory = new Map();
const key = model => "sh4u.easy." + JSON.stringify([model.user?.id, model.preset]);
export function isEasy(model) {
  if (!model?.dashboards?.length) return false;
  const id = key(model);
  if (memory.has(id)) return memory.get(id);
  try {
    const value = localStorage.getItem(id);
    if (value !== null) return value === "true";
  } catch { /* Soukromé okno. */ }
  return model.preset === "overview" && !model.board?.blocks;
}

export function rememberEasy(model, mode) {
  memory.set(key(model), mode);
  try { localStorage.setItem(key(model), String(mode)); } catch { /* Jen pro toto okno. */ }
}

const normalize = text => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const kind = e => e.capability?.kind;
const nameOf = room => room?.name || t.rooms.unassigned;
const active = e => e.available && e.state === "on";
const warning = e => (active(e) && kind(e) === "binary_sensor" && e.capability.safety)
  || (e.available && kind(e) === "lock" && e.state === "unlocked");
const textNode = (tag, text) => h(tag, { text });
const grid = nodes => h("div", { class: "easy-grid" }, nodes);
const groups = [
  ["light", t.easy.lights], ["switch", t.easy.switches], ["climate", t.easy.climate],
  ["cover", t.easy.covers], ["media_player", t.easy.media],
];
// Pořadí skupin v detailu místnosti. Co se ovládá, je nahoře; čidla dole.
const roomGroups = [
  [["light"], t.easy.lights], [["switch", "fan"], t.easy.switches],
  [["cover"], t.easy.covers], [["climate"], t.easy.climate],
  [["media_player", "camera"], t.easy.media],
  [["sensor", "binary_sensor", "presence"], t.easy.sensors],
];

export function renderEasy(root, ctx, roomsOnly = false) {
  const { rooms = [], favorites = [] } = ctx.model;
  const entries = rooms.flatMap(room => (room.entities || []).map(e => ({
    e, room, index: normalize([nameOf(room), room.floorName, e.name].join(" ")),
  })));
  const byId = new Map(entries.map(item => [item.e.id, item]));
  const saved = favorites.map(e => byId.get(e.id) || { e });
  const content = h("div", { class: "easy-content" });
  const search = h("input", { type: "search", placeholder: t.easy.search,
    "aria-label": t.easy.search, oninput: find });
  const clear = h("button", { type: "button", text: "×", hidden: true,
    "aria-label": t.easy.clear, onclick: () => { search.value = ""; find(); search.focus(); } });
  const field = h("div", { class: "easy-search" }, [icon("search"), search, clear]);
  const wrap = h("section", { class: "easy" }, [field, content]);
  root.append(wrap);

  // Každý seznam má vlastní odběry. Psaní do vyhledávání nesmí hromadit posluchače.
  let subscriptions = [];
  function track(items, paint) {
    for (const { e } of items) subscriptions.push(watch(e.id, paint));
    paint();
  }
  function reset() {
    subscriptions.forEach(stop => stop());
    subscriptions = [];
    content.replaceChildren();
  }
  function find() {
    const query = normalize(search.value.trim());
    clear.hidden = !search.value;
    if (!query) return home();
    list(t.easy.results, entries.filter(item => query.split(/\s+/).every(word => item.index.includes(word))), true);
  }
  function list(title, items, searching = false, opener) {
    reset();
    field.hidden = !searching;
    const back = h("button", { type: "button", class: "easy-back", text: "‹  " + t.easy.back,
      onclick: () => {
        search.value = "";
        clear.hidden = true;
        home();
        (content.querySelector('[data-return="' + opener + '"]:not([hidden])') || search).focus();
      } });
    content.append(h("div", { class: "easy-heading" }, [
      !searching && back, h("h2", { text: title, "aria-live": "polite" }),
    ]));
    const inRoom = !searching && String(opener || "").startsWith("room");
    const show = ({ e, room }) => device({ e, room: inRoom ? null : room });
    // Nedostupná zařízení nepřekážejí funkčním, jsou sbalená na konci.
    const offline = searching ? [] : items.filter(({ e }) => !e.available);
    const online = searching ? items : items.filter(({ e }) => e.available);
    if (!items.length) content.append(textNode("p", searching ? t.easy.empty : t.easy.noDevices));
    else if (inRoom) {
      const known = new Set(roomGroups.flatMap(([kinds]) => kinds));
      const sections = [...roomGroups, [null, t.easy.other]].map(([kinds, label]) => [label,
        online.filter(({ e }) => kinds ? kinds.includes(kind(e)) : !known.has(kind(e)))]);
      for (const [label, part] of sections) {
        if (!part.length) continue;
        content.append(h("h3", { class: "easy-subheading", text: label }), grid(part.map(show)));
      }
    } else if (online.length) content.append(grid(online.map(show)));
    if (offline.length) {
      content.append(h("details", { class: "easy-offline" }, [
        h("summary", { text: t.easy.offlineGroup(offline.length) }),
        grid(offline.map(show)),
      ]));
    }
    if (!searching) {
      back.focus();
      wrap.scrollIntoView({ block: "start" });
    }
  }

  function device({ e, room }) {
    const name = textNode("strong", e.name);
    const status = h("span");
    const detail = h("button", { type: "button", class: "easy-detail" }, [
      h("span", { class: "easy-icon" }, iconFor(e)),
      h("span", { class: "easy-copy" }, [room && textNode("small", nameOf(room)), name, status]),
    ]);
    bindTileActions(detail, () => e, {}, ["sensor", "binary_sensor"].includes(kind(e))
      ? undefined : openControls);
    const direct = e.canControl !== false && ["light", "switch", "fan"].includes(kind(e));
    const action = h("button", { type: "button", class: "easy-action", onclick: async () => {
      if (!direct) return openControls(e);
      if (!e.available || !["on", "off"].includes(e.state)) return;
      pending = true;
      paint();
      try { await api.action(e.id, active(e) ? "turn_off" : "turn_on"); }
      finally { pending = false; paint(); }
    } });
    let pending = false;
    const row = h("div", { class: "easy-device accent-" + deviceAccent(e) }, [detail, action]);
    row.dataset.kind = kind(e);
    function paint() {
      const state = describeState(e);
      const unknown = e.available && e.state === "unknown";
      name.textContent = e.name;
      status.textContent = unknown ? t.easy.unknown : state.text || t.easy.detail;
      row.dataset.tone = unknown ? "offline" : state.tone;
      action.disabled = pending || !e.available || (direct && !["on", "off"].includes(e.state));
      action.textContent = pending ? t.easy.working : !direct ? t.easy.detail
        : action.disabled ? "—" : kind(e) === "light"
          ? (active(e) ? t.easy.lightOff : t.easy.lightOn) : (active(e) ? t.easy.off : t.easy.on);
      action.setAttribute("aria-label", [action.textContent, e.name, room?.name].filter(Boolean).join(", "));
    }
    track([{ e }], paint);
    return row;
  }

  function shortcut(title, items, symbol, id, summary, roomIcon) {
    const status = h("span");
    const tile = h("button", { type: "button", class: "easy-tile", dataset: { return: id },
      onclick: () => {
        if (id === "light") items.sort((a, b) => Number(active(b.e)) - Number(active(a.e)));
        list(title, items, false, id);
      } }, [
      h("span", { class: "easy-icon" },
        /^mdi:[a-z0-9-]+$/.test(roomIcon) && window.customElements?.get("ha-icon")
          ? h("ha-icon", { icon: roomIcon, "aria-hidden": "true" }) : icon(symbol)),
      h("span", { class: "easy-copy" }, [textNode("strong", title), status]),
      h("span", { class: "easy-arrow", text: "›", "aria-hidden": "true" }),
    ]);
    track(items, () => {
      const on = items.filter(({ e }) => kind(e) === "light" && active(e)).length;
      const lights = items.filter(({ e }) => kind(e) === "light");
      const allOff = lights.length > 0 && lights.every(({ e }) => e.available && e.state === "off");
      const offline = items.filter(({ e }) => !e.available).length;
      const alert = items.some(({ e }) => warning(e));
      const temp = items.find(({ e }) => e.deviceClass === "temperature" && e.available && kind(e) === "sensor")?.e;
      const notes = [alert && t.easy.alert, summary, temp && String(describeState(temp).text || "").replace(
        /^-?\d+[.,]\d+/, value => String(Math.round(Number(value.replace(",", ".")) * 10) / 10).replace(".", ",")),
        on ? t.easy.lit(on) : allOff && t.easy.allOff,
        offline > 0 && t.easy.unavailable(offline)].filter(Boolean);
      status.textContent = notes.join(" · ") || t.easy.count(items.length);
      tile.dataset.tone = alert ? "alert" : on ? "on" : "off";
    });
    return tile;
  }

  function home() {
    reset();
    field.hidden = false;
    if (!roomsOnly) {
      const monitored = entries.filter(({ e }) => kind(e) === "lock" || e.capability?.safety);
      if (monitored.length) {
        const alerts = () => monitored.filter(({ e }) => warning(e));
        const message = h("span", { class: "easy-copy", role: "status" });
        const notice = h("button", { class: "easy-tile", type: "button",
          dataset: { return: "alerts", tone: "alert" },
          onclick: () => list(t.easy.alert, alerts(), false, "alerts") },
          [icon("security"), message, h("span", { class: "easy-arrow", text: "›" })]);
        track(monitored, () => {
          const problems = alerts();
          notice.hidden = !problems.length;
          message.replaceChildren(textNode("strong", t.easy.alert),
            textNode("span", problems.map(({ e }) => e.name + " – " + describeState(e).text).join(", ")));
        });
        content.append(notice);
      }
      const shortcuts = groups.map(([type, label]) => {
        const items = entries.filter(({ e }) => kind(e) === type);
        if (!items.length) return null;
        return shortcut(label, items, type === "media_player" ? "media" : type, type);
      }).filter(Boolean);
      if (shortcuts.length) content.append(h("div", { class: "easy-groups" }, shortcuts));
      if (saved.length) content.append(textNode("h2", t.easy.favorites), grid(saved.map(device)));
    }
    if (rooms.length) {
      if (!roomsOnly) content.append(textNode("h2", t.rooms.title));
      content.append(h("div", { class: "easy-rooms" }, rooms.map((room, i) => shortcut(nameOf(room),
        entries.filter(item => item.room === room), "rooms", "room" + i, room.floorName, room.icon))));
      if (!saved.length && !roomsOnly) content.append(textNode("p", t.easy.hint));
    } else if (roomsOnly || !saved.length) content.append(textNode("p", t.rooms.empty));
  }
  home();
}
