/* Dlaždice zařízení a panel s ovládáním.
 *
 * Co se dá s entitou dělat, určuje Capability Engine na backendu.
 * Frontend si nikdy nic nedomýšlí podle názvu.
 */

import { api } from "./api.js";
import { t, describeState } from "./i18n.js";
import { deviceAccent, icon, iconFor } from "./icons.js";
import {
  h,
  button,
  closeDialog,
  dialog,
  field,
  moreInfo,
  numberInput,
  selectInput,
  slider,
  textInput,
  toast,
} from "./ui.js";

/* ------------------------------------------------------------------ */
/* Sledování změn stavu                                                */
/* ------------------------------------------------------------------ */

const watchers = new Map();

/* Kdo je správce a co je mezi oblíbenými. Nastavuje app.js po načtení
   modelu, aby ovládací panel mohl nabídnout hvězdičku. */
let stav = { favorites: [], admin: false, refresh: null };

export function nastavitOblibene(favorites, admin, refresh, context) {
  stav = { favorites: favorites || [], admin: Boolean(admin), refresh, context };
}

export function watch(entityId, update) {
  if (!watchers.has(entityId)) watchers.set(entityId, new Set());
  const updates = watchers.get(entityId);
  updates.add(update);
  return () => updates.delete(update);
}

export function isWatched(entityId) {
  return Boolean(watchers.get(entityId)?.size);
}

export function clearWatchers() {
  watchers.clear();
}

export function applyStates(entities) {
  for (const entity of entities) {
    const set = watchers.get(entity.id);
    if (set) set.forEach((update) => update(entity));
  }
}

/* ------------------------------------------------------------------ */
/* Co dlaždice udělá po klepnutí                                       */
/* ------------------------------------------------------------------ */

const PRIMARY = {
  light: (e) => ["toggle"],
  switch: () => ["toggle"],
  fan: () => ["toggle"],
  automation: () => ["toggle"],
  scene: () => ["activate"],
  script: () => ["run"],
  button: () => ["press"],
  lock: (e) => [e.state === "locked" ? "unlock" : "lock"],
  // Odpočet: podle toho, co zrovna dělá, dává smysl jiné tlačítko.
  timer: (e) => [e.state === "active" ? "pause" : "start"],
};

const MOMENTARY_LABELS = {
  scene: t.builder.actions.scene,
  script: t.builder.actions.script,
  button: t.control.press,
};

const HAS_DETAIL = new Set([
  "light",
  "cover",
  "climate",
  "fan",
  "lock",
  "number",
  "select",
  "text",
  "datetime",
  "counter",
  "timer",
  "media_player",
  "camera",
]);

function hasExtraControls(entity) {
  const c = entity.capability || {};
  if (!HAS_DETAIL.has(c.kind)) return false;
  if (c.kind === "light") return Boolean(c.dimmable || c.colorTemp || c.color);
  if (c.kind === "fan") return Boolean(c.speed);
  return true;
}

async function send(entity, action, value) {
  if (entity.canControl === false) return openControls(entity);
  try {
    await api.action(entity.id, action, value);
  } catch (error) {
    toast(error.message, true);
  }
}

/* ------------------------------------------------------------------ */
/* Dlaždice                                                            */
/* ------------------------------------------------------------------ */

const gestures = [
  ["tapAction", "single"], ["doubleTapAction", "double"], ["holdAction", "hold"],
];

function tileActions(entity, settings, customTap = false) {
  const kind = entity?.capability?.kind;
  if (!entity) {
    const choices = ["none", "perform-action", "navigate"];
    const actions = Object.fromEntries(gestures.map(([key]) => {
      const mode = settings[key]?.action;
      return [key, choices.includes(mode) ? mode : "none"];
    }));
    return { actions, choices };
  }
  const primary = customTap || PRIMARY[kind] || hasExtraControls(entity || {});
  const direct = ["light", "switch", "fan", "automation"].includes(kind);
  const choices = [
    ...(primary ? ["default"] : []), "more-info", "details",
    ...(direct ? ["toggle", "turn_on", "turn_off"] : []), "perform-action", "navigate", "none",
  ];
  const defaults = { tapAction: primary ? "default" : "more-info",
    doubleTapAction: "details", holdAction: "more-info" };
  const actions = {};
  for (const [key] of gestures) {
    const value = settings[key]?.action ?? settings[key] ?? defaults[key];
    actions[key] = choices.includes(value) ? value : value === "default" ? defaults[key] : "none";
  }
  return { actions, choices };
}

function commandsFor(entity) {
  const cap = entity?.capability || {};
  const power = ["toggle", "turn_on", "turn_off"];
  return ({
    light: [...power, ...(cap.dimmable ? ["brightness"] : [])],
    switch: power, automation: [...power, "run"],
    fan: [...power, ...(cap.speed ? ["speed"] : [])],
    cover: ["open", "close", "stop", ...(cap.position ? ["position"] : [])],
    climate: ["temperature"], number: ["set"], button: ["press"],
    media_player: ["play", "pause", "stop"], timer: ["start", "pause", "cancel"],
    scene: ["activate"], script: ["run", "stop"],
  })[cap.kind] || [];
}

function actionTargets() {
  const ctx = stav.context;
  if (!ctx) return [];
  return [...new Map([...ctx.allEntities(), ...(ctx.model.scenes || []),
    ...(ctx.model.sceneChoices || [])].filter(e => e.id && e.canControl !== false && commandsFor(e).length)
    .map(e => [ctx.entityRef(e), e])).values()];
}

export function gestureFields(entity, settings, change) {
  const { actions, choices } = tileActions(entity, settings);
  const labels = { ...t.floorplan.actionModes, default: t.editor.gestureDefault,
    "perform-action": t.editor.customAction, navigate: t.editor.dashboardAction,
    "more-info": t.editor.moreInfo, details: t.editor.localDetail };
  const fields = h("div", { class: "stack tile-gestures" }, h("h3", { text: t.editor.gestureTitle }));
  const values = {};
  const ctx = stav.context;
  for (const [key, name] of gestures) {
    const input = selectInput(choices.map(value => ({ value, label: labels[value] })), actions[key]);
    input.dataset.gesture = key;
    const sub = h("div", { class: "stack gesture-settings" });
    let config = typeof settings[key] === "object" && settings[key]
      ? { ...settings[key], action: actions[key] } : { action: actions[key] };
    const read = () => config.confirmation || ["perform-action", "navigate"].includes(config.action)
      ? { ...config } : config.action;
    values[key] = read();
    const commit = () => {
      values[key] = read();
      change?.({ [key]: values[key] });
    };
    function populate() {
      sub.replaceChildren();
      if (config.action === "none") return;
      if (config.action === "navigate") {
        const boards = selectInput([{ value: "", label: t.editor.chooseTarget },
          ...(ctx?.model.dashboards || []).map(b => ({ value: b.id, label: b.name }))], config.dashboard || "");
        boards.onchange = () => { config.dashboard = boards.value; commit(); };
        sub.append(field(t.editor.dashboardAction, boards));
      }
      if (config.action === "perform-action") {
        const targets = actionTargets();
        const target = targets.find(e => ctx.entityRef(e) === config.entityRef);
        const picker = selectInput([{ value: "", label: t.editor.chooseTarget },
          ...targets.map(e => ({ value: ctx.entityRef(e), label: e.name + " · " + e.id }))], target ? config.entityRef : "");
        picker.onchange = () => {
          config = { action: "perform-action", entityRef: picker.value, confirmation: true };
          populate(); commit();
        };
        if (targets.length > 10) {
          const search = textInput("", t.editor.findTarget);
          search.type = "search";
          search.setAttribute("aria-label", t.editor.findTarget);
          const fold = text => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
          search.oninput = () => {
            const query = fold(search.value.trim());
            for (const option of picker.options) {
              option.hidden = Boolean(option.value && !option.selected && !fold(option.textContent).includes(query));
            }
          };
          sub.append(search);
        }
        sub.append(field(t.editor.targetEntity, picker));
        if (target) {
          const commands = commandsFor(target);
          const command = selectInput([{ value: "", label: t.editor.chooseAction },
            ...commands.map(value => ({ value, label: t.editor.commandNames[value] }))], config.command || "");
          command.onchange = () => {
            config.command = command.value;
            delete config.value;
            if (["brightness", "position", "speed"].includes(config.command)) config.value = 50;
            if (["temperature", "set"].includes(config.command)) {
              const initial = config.command === "temperature"
                ? target.attributes?.temperature ?? target.attributes?.current_temperature ?? 21
                : target.state;
              config.value = Number.isFinite(Number(initial)) ? Number(initial) : 0;
            }
            populate(); commit();
          };
          sub.append(field(t.editor.command, command));
          if (config.value != null) {
            const percent = ["brightness", "position", "speed"].includes(config.command);
            const value = h("input", { type: "number", class: "input", value: config.value,
              min: percent ? 0 : -1000000, max: percent ? 100 : 1000000, step: percent ? 1 : "any", required: true });
            value.onchange = () => {
              if (!value.reportValidity()) return;
              config.value = Number(value.value); commit();
            };
            sub.append(field(t.editor.commandValue, value));
          }
        }
      }
      const confirm = h("input", { type: "checkbox", checked: config.confirmation });
      confirm.onchange = () => { config.confirmation = confirm.checked; commit(); };
      sub.append(h("label", { class: "row" }, [confirm, t.editor.confirmGesture]));
    }
    input.onchange = () => {
      config = { action: input.value, confirmation: input.value === "perform-action" };
      populate(); commit();
    };
    populate();
    fields.append(field(t.floorplan.gestures[name], input), sub);
  }
  return { fields, read: () => ({ ...values }) };
}

function customGesture(config) {
  const ctx = stav.context;
  const missing = () => toast(t.editor.unavailableTarget, true);
  if (config?.action === "navigate") {
    const board = ctx?.model.dashboards?.find(b => b.id === config.dashboard);
    if (!board) return missing();
    if (!config.confirmation || window.confirm(t.editor.confirmRun(board.name, t.editor.dashboardAction))) {
      ctx.selectDashboard(board.id);
    }
    return;
  }
  const target = ctx?.entityByRef(config?.entityRef);
  if (!target || target.canControl === false || !target.available ||
      !commandsFor(target).includes(config.command)) return missing();
  const label = t.editor.commandNames[config.command] + (config.value != null ? " · " + config.value : "");
  if (config.confirmation && !window.confirm(t.editor.confirmRun(target.name + " · " + target.id, label))) return;
  return send(target, config.command, config.value);
}

export function bindTileActions(hit, current, settings = {}, customTap) {
  const { actions } = tileActions(current(), settings, Boolean(customTap));
  // Gestures on a panel must never fire a second command behind a native control.
  const nested = event => !current() && event.target !== hit &&
    event.target.closest("button, a, input, select, textarea, [role=button], .card, summary, video, [contenteditable]");
  let tap, hold, origin, suppress = false, second = false;
  const run = key => {
    const entity = current();
    const action = actions[key];
    if (hit.disabled || action === "none") return;
    if (action === "perform-action" || action === "navigate") return customGesture(settings[key]);
    if (settings[key]?.confirmation && !window.confirm(t.editor.confirmRun(entity.name,
      t.editor.commandNames[action] || t.floorplan.actionModes[action] || t.editor.gestureDefault))) return;
    if (action === "more-info") return moreInfo(entity);
    if (action === "details" || entity.canControl === false) return openControls(entity);
    if (!entity.available) return;
    if (action === "default") {
      if (customTap) return customTap(entity);
      const primary = PRIMARY[entity.capability?.kind];
      return primary ? send(entity, ...primary(entity)) : openControls(entity);
    }
    send(entity, action);
  };
  const cancel = () => {
    clearTimeout(hold);
    origin = null;
  };
  hit.addEventListener("pointerdown", e => {
    if (nested(e) || e.button !== 0 || e.isPrimary === false) return;
    cancel();
    suppress = false;
    second = Boolean(tap);
    clearTimeout(tap);
    tap = null;
    origin = { x: e.clientX, y: e.clientY, id: e.pointerId };
    hold = setTimeout(() => {
      if (!hit.isConnected || !origin) return;
      clearTimeout(tap);
      tap = null;
      suppress = true;
      run("holdAction");
    }, 550);
  });
  hit.addEventListener("pointermove", e => {
    if (origin && origin.id === e.pointerId &&
        Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > 10) {
      suppress = true;
      cancel();
    }
  });
  hit.addEventListener("pointerup", cancel);
  for (const name of ["pointercancel", "pointerleave"]) hit.addEventListener(name, () => {
    if (origin) suppress = true;
    cancel();
  });
  hit.addEventListener("contextmenu", e => {
    e.preventDefault();
  });
  hit.addEventListener("click", e => {
    if (nested(e)) return;
    if (!e.detail) return run("tapAction");
    if (suppress) return;
    if (actions.doubleTapAction === "none") return run("tapAction");
    if (second || tap) {
      second = false;
      clearTimeout(tap);
      tap = null;
      run("doubleTapAction");
    } else tap = setTimeout(() => {
      tap = null;
      if (hit.isConnected) run("tapAction");
    }, 300);
  });
}

/** Kolik procent ukázat na proužku pod dlaždicí. Null = bez proužku. */
function levelOf(entity) {
  const c = entity.capability || {};
  const a = entity.attributes || {};

  if (c.kind === "light" && c.dimmable && entity.state === "on") {
    return a.brightness ? Math.round((a.brightness / 255) * 100) : 100;
  }
  if (c.kind === "cover" && typeof a.current_position === "number") {
    return a.current_position;
  }
  if (c.kind === "fan" && typeof a.percentage === "number") return a.percentage;
  return null;
}

/* Velikosti dlaždice. Velká nemá jen víc místa - ukazuje rovnou ovládání,
   takže se stmívá nebo nastavuje teplota bez otevírání detailu. */
export const VELIKOSTI_DLAZDIC = ["s", "m", "l", "xl"];

/**
 * Dlaždice do mřížky. Ikona, název, stav a případný proužek úrovně.
 *
 * @param {object} entity
 * @param {object} [volby]
 * @param {"s"|"m"|"l"} [volby.size] velikost; velká má ovládání uvnitř
 */
export function card(entity, volby = {}) {
  const kind = entity.capability?.kind;
  const primary = PRIMARY[kind];
  const detail = hasExtraControls(entity);
  const sensor = kind === "sensor" || kind === "binary_sensor";
  const velikost = VELIKOSTI_DLAZDIC.includes(volby.size) ? volby.size : "m";
  const appearance = volby.appearance || {};
  const editing = Boolean(volby.editing);
  const color = ["mint", "blue", "violet", "amber", "rose"].includes(appearance.color)
    ? appearance.color : "default";
  // Velká dlaždice s ovládáním má smysl jen tam, kde je co ovládat.
  const sOvladanim = ["l", "xl"].includes(velikost) && detail && kind !== "camera";

  const glyph = h("span", { class: "card__icon" },
    appearance.icon ? icon(appearance.icon, "icon icon--lg") : iconFor(entity, "icon icon--lg"));

  // U kamery se místo ikony ukáže obrázek z Home Assistantu.
  const nahled =
    kind === "camera" && entity.attributes?.entity_picture
      ? h("img", {
          class: "card__nahled",
          src: entity.attributes.entity_picture,
          alt: entity.name,
          loading: "lazy",
        })
      : null;
  // Rozbitý obrázek s alt textem vypadá jako chyba aplikace.
  if (nahled) nahled.addEventListener("error", () => {
    const misto = h("span", { class: "card__nahled card__nahled--missing", text: t.state.cameraMissing });
    nahled.replaceWith(misto);
  }, { once: true });
  const name = h("span", { class: "card__name", text: appearance.label || entity.name });
  const state = h("span", { class: "card__state" });
  const mediaTitle = kind === "media_player"
    ? h("span", { class: "card__media-title" }) : null;
  const level = h("span", { class: "card__level" });

  let current = entity;

  const hit = h("button", { class: "card__hit", type: "button" },
    [nahled || glyph, name, state, mediaTitle]);
  if (!editing) bindTileActions(hit, () => current, volby.gestures || appearance, volby.onClick);

  const children = [hit, level];

  // Ovládání přímo v dlaždici. Překresluje se se změnou stavu.
  const ovladani = sOvladanim ? h("div", { class: "card__ovladani" }) : null;
  if (ovladani) children.push(ovladani);

  if (!editing && (volby.gestures || (!sOvladanim && ((detail && primary) || volby.detailLabel)))) {
    children.push(
      h("button", {
        class: "card__more",
        type: "button",
        "aria-label": volby.detailLabel ? `${entity.name} – ${volby.detailLabel}`
          : `${t.control.more}: ${entity.name}`,
        text: "⋯",
        onclick: () => openControls(current),
      }),
    );
  }

  const accent = "accent-" + deviceAccent(entity);
  function trida(stav, stara) {
    // Velikost dlaždice si volí správce v režimu úprav. Stará velikost
    // (wide, tall, big) z rozvržení místností se drží vedle nové.
    return [
      "card",
      "card--" + stav,
      "card--" + velikost,
      "card--tone-" + color, accent, kind === "sensor" ? "card--reading" : "",
      editing ? "card--edit" : "",
      stara && !volby.overrideSize ? "card--" + stara : "",
    ]
      .filter(Boolean)
      .join(" ");
  }

  const root = h("div", { class: trida("off", entity.size), dataset: {
    kind: entity.capability?.fromLight && !entity.overridden ? "light" : kind || entity.domain,
    toggle: ["switch", "light", "fan"].includes(kind) ? "yes" : "no",
  } }, children);

  function paint(next) {
    current = next;
    const { text, tone } = describeState(next);

    name.textContent = appearance.label || next.name;
    state.textContent = text || (volby.detailLabel && MOMENTARY_LABELS[kind]
      ? (volby.onClick ? t.editor.kinds[kind] : MOMENTARY_LABELS[kind]) : "");
    if (mediaTitle) {
      mediaTitle.textContent = next.attributes?.media_title || "";
      mediaTitle.hidden = !mediaTitle.textContent;
    }
    root.className = trida(tone, next.size);
    if (nahled && next.attributes?.entity_picture) {
      nahled.src = next.attributes.entity_picture;
    }

    const pct = levelOf(next);
    level.style.width = pct === null ? "0" : `${pct}%`;
    level.hidden = pct === null;

    if (hit.tagName === "BUTTON") {
      hit.disabled = !sensor && !next.available;
      if (primary && !MOMENTARY_LABELS[kind]) hit.setAttribute("aria-pressed", String(next.state === "on"));
    }

    if (ovladani) {
      ovladani.replaceChildren(...buildControls(next, { jenOvladani: true }));
    }
    if (editing) {
      for (const control of root.querySelectorAll(
        ".card__hit, .card__more, .card__ovladani button, .card__ovladani input, .card__ovladani select",
      )) {
        control.disabled = true;
        control.tabIndex = -1;
      }
    }
  }

  paint(entity);
  if (!editing) watch(entity.id, paint);
  return root;
}

/** Řádek do seznamu. Používají ho scény, automatizace a správa. */
export function row(entity, extras = [], volby = {}) {
  const kind = entity.capability?.kind;
  const primary = volby.onOpen ? null : PRIMARY[kind];
  const onMain = volby.onOpen || (primary ? () => send(current, ...primary(current)) : null);

  const name = h("span", { class: "tile__name", text: entity.name });
  const state = h("span", { class: "tile__state" });

  let current = entity;

  const main = h(
    onMain ? "button" : "div",
    {
      class: "tile__main",
      type: onMain ? "button" : null,
      onclick: onMain,
    },
    [
      h("span", { class: "tile__glyph accent-" + deviceAccent(entity) }, iconFor(entity)),
      h("span", { class: "tile__body" }, [name, state]),
    ],
  );

  const root = h("div", { class: "tile" }, [main, ...extras]);

  function paint(next) {
    current = next;
    const { text, tone } = describeState(next);
    name.textContent = next.name;
    state.textContent = text;
    state.className = `tile__state tile__state--${tone}`;
    root.classList.toggle("tile--active", tone === "on");
    if (main.tagName === "BUTTON" && !volby.onOpen) main.disabled = !next.available;
    volby.onPaint?.(next);
  }

  paint(entity);
  watch(entity.id, paint);
  return root;
}

/* ------------------------------------------------------------------ */
/* Panel s ovládáním                                                   */
/* ------------------------------------------------------------------ */

export function openControls(entity, preview = false) {
  const body = h("div", { class: "controls" });
  function render(current) {
    body.replaceChildren(...(current.available ? buildControls(current)
      : [h("p", { class: "controls__state", text: t.state.unavailable })]));
  }

  render(entity);
  if (preview) {
    body.inert = true;
    dialog(entity.name, body);
    return;
  }
  const unwatch = watch(entity.id, render);
  dialog(entity.name, body, h("div", { class: "stack" }, [
    (entity.available || ["sensor", "binary_sensor"].includes(entity.capability?.kind)) &&
      button(t.editor.moreInfo, () => moreInfo(entity), "button--ghost"),
    paticka(entity),
  ]), unwatch);
}

/** Hvězdička přidá zařízení na domovskou obrazovku. */
function paticka(entity) {
  if (!stav.admin) return null;

  const entityRef = entity.ref || entity.id;
  const jeOblibene = stav.favorites.includes(entityRef);

  return h("div", { class: "row" }, [
    button(
      jeOblibene ? t.control.removeFavorite : t.control.addFavorite,
      async () => {
        try {
          await api.toggleFavorite(entity.id);
          closeDialog();
          await stav.refresh?.();
        } catch (error) {
          toast(error.message, true);
        }
      },
      jeOblibene ? "button--ghost" : "",
    ),
  ]);
}

/**
 * Ovládací prvky pro dané zařízení.
 *
 * Používá je dialog i velká dlaždice. Dlaždice už má stav a zapínání
 * v hlavičce, takže si je nechá vynechat - jinak by tam byly dvakrát.
 */
function buildControls(entity, volby = {}) {
  const c = entity.capability || {};
  const attrs = entity.attributes || {};
  const { text } = describeState(entity);
  const { jenOvladani = false } = volby;

  const parts = !jenOvladani && text ? [h("p", { class: "controls__state", text })] : [];
  if (entity.canControl === false) return parts;
  const zapinani = (e) => (jenOvladani ? null : onOffRow(e));

  switch (c.kind) {
    case "scene":
    case "script":
    case "button":
      if (!jenOvladani) parts.push(h("div", { class: "row" },
        button(MOMENTARY_LABELS[c.kind], () => send(entity, ...PRIMARY[c.kind](entity)))));
      break;

    case "light":
      parts.push(zapinani(entity));
      if (c.dimmable) {
        const pct = attrs.brightness ? Math.round((attrs.brightness / 255) * 100) : 0;
        parts.push(
          labelled(
            t.control.brightness,
            `${pct} %`,
            slider(pct, 1, 100, 1, (v) => send(entity, "brightness", v)),
          ),
        );
      }
      if (c.colorTemp && c.minKelvin && c.maxKelvin) {
        parts.push(
          labelled(
            t.control.colorTemp,
            attrs.color_temp_kelvin ? `${attrs.color_temp_kelvin} K` : "",
            slider(
              attrs.color_temp_kelvin || c.minKelvin,
              c.minKelvin,
              c.maxKelvin,
              50,
              (v) => send(entity, "color_temp", v),
            ),
          ),
        );
      }
      if (c.color) parts.push(colorRow(entity));
      break;

    case "switch":
    case "fan":
      parts.push(zapinani(entity));
      if (c.speed) {
        parts.push(
          labelled(
            t.control.speed,
            `${attrs.percentage ?? 0} %`,
            slider(attrs.percentage ?? 0, 0, 100, 1, (v) => send(entity, "speed", v)),
          ),
        );
      }
      break;

    case "cover":
      parts.push(
        h("div", { class: "row" }, [
          c.open && button(t.control.open, () => send(entity, "open")),
          c.stop && button(t.control.stop, () => send(entity, "stop"), "button--ghost"),
          c.close && button(t.control.close, () => send(entity, "close")),
        ]),
      );
      if (c.position) {
        parts.push(
          labelled(
            t.control.position,
            `${attrs.current_position ?? 0} %`,
            slider(attrs.current_position ?? 0, 0, 100, 1, (v) =>
              send(entity, "position", v),
            ),
          ),
        );
      }
      if (c.tilt) {
        parts.push(
          labelled(
            t.control.tilt,
            `${attrs.current_tilt_position ?? 0} %`,
            slider(attrs.current_tilt_position ?? 0, 0, 100, 1, (v) =>
              send(entity, "tilt", v),
            ),
          ),
        );
      }
      break;

    case "climate":
      if (c.targetTemperature) parts.push(climateRow(entity));
      if (c.hvacModes?.length) {
        const select = selectInput(
          c.hvacModes.map((m) => ({ value: m, label: t.hvac[m] || m })),
          entity.state,
        );
        select.addEventListener("change", () =>
          send(entity, "hvac_mode", select.value),
        );
        parts.push(field(t.control.mode, select));
      }
      if (c.presets?.length) {
        const select = selectInput(
          c.presets.map((p) => ({ value: p, label: p })),
          attrs.preset_mode || "",
        );
        select.addEventListener("change", () => send(entity, "preset", select.value));
        parts.push(field(t.control.preset, select));
      }
      break;

    case "lock":
      parts.push(
        h("div", { class: "row" }, [
          button(t.control.lock, () => send(entity, "lock")),
          button(t.control.unlock, () => send(entity, "unlock"), "button--ghost"),
          c.canOpen &&
            button(t.control.unlatch, () => send(entity, "open"), "button--ghost"),
        ]),
      );
      break;

    case "number": {
      const input = numberInput(
        Number(entity.state) || 0,
        c.min ?? 0,
        c.max ?? 100,
        c.step ?? 1,
      );
      input.addEventListener("change", () =>
        send(entity, "set", Number(input.value)),
      );
      parts.push(field(t.control.value, input));
      break;
    }

    case "select": {
      const select = selectInput(
        (c.options || []).map((o) => ({ value: o, label: o })),
        entity.state,
      );
      select.addEventListener("change", () => send(entity, "set", select.value));
      parts.push(field(t.control.option, select));
      break;
    }

    case "text": {
      const vstup = textInput(entity.state === "unknown" ? "" : entity.state);
      if (c.password) vstup.type = "password";
      if (c.max) vstup.maxLength = c.max;
      vstup.addEventListener("change", () => send(entity, "set", vstup.value));
      parts.push(field(t.control.value, vstup));
      break;
    }

    case "datetime": {
      // Vlastní pole pro datum a pro čas. Pomocník může mít jen jedno
      // z toho - pak se druhé nenabízí a hodnota se neskládá.
      const [datum = "", cas = ""] = rozlozitDatumCas(entity.state, c);

      const poleDatum = c.date ? textInput(datum) : null;
      const poleCas = c.time ? textInput(cas) : null;
      if (poleDatum) poleDatum.type = "date";
      if (poleCas) poleCas.type = "time";

      const odeslat = () => {
        const hodnota = [poleDatum?.value, poleCas?.value]
          .filter(Boolean)
          .join(" ");
        if (hodnota) send(entity, "set", hodnota);
      };

      if (poleDatum) {
        poleDatum.addEventListener("change", odeslat);
        parts.push(field(t.control.date, poleDatum));
      }
      if (poleCas) {
        poleCas.addEventListener("change", odeslat);
        parts.push(field(t.control.time, poleCas));
      }
      break;
    }

    case "counter":
      parts.push(
        h("div", { class: "row" }, [
          button(t.control.minus, () => send(entity, "decrement"), "button--ghost"),
          button(t.control.plus, () => send(entity, "increment")),
          button(t.control.reset, () => send(entity, "reset"), "button--ghost"),
        ]),
      );
      break;

    case "timer":
      parts.push(
        h("div", { class: "row" }, [
          entity.state !== "active" && button(t.control.start, () => send(entity, "start")),
          entity.state === "active" &&
            button(t.control.pause, () => send(entity, "pause")),
          entity.state !== "idle" &&
            button(t.control.cancel, () => send(entity, "cancel"), "button--ghost"),
        ]),
      );
      break;

    case "media_player":
      parts.push(
        h("div", { class: "row" }, [
          entity.state === "off"
            ? c.canTurnOn && button(t.control.turnOn, () => send(entity, "turn_on"))
            : c.canTurnOff && button(t.control.turnOff, () => send(entity, "turn_off"), "button--ghost"),
          entity.state !== "off" && c.canPrevious
            && button(t.control.previous, () => send(entity, "previous"), "button--ghost"),
          entity.state === "playing"
            ? c.canPause && button(t.control.pause, () => send(entity, "pause"))
            : entity.state !== "off" && c.canPlay
              && button(t.control.play, () => send(entity, "play")),
          entity.state !== "off" && c.canStop
            && button(t.control.stop, () => send(entity, "stop"), "button--ghost"),
          entity.state !== "off" && c.canNext
            && button(t.control.next, () => send(entity, "next"), "button--ghost"),
        ]),
      );
      if (c.volume && entity.state !== "off") {
        parts.push(
          labelled(
            t.control.volume,
            `${Math.round((attrs.volume_level ?? 0) * 100)} %`,
            slider(Math.round((attrs.volume_level ?? 0) * 100), 0, 100, 1, (v) =>
              send(entity, "volume", v / 100),
            ),
          ),
        );
      }
      if (entity.state === "off" ? !c.canTurnOn
        : !((entity.state === "playing" ? c.canPause : c.canPlay)
          || c.canStop || c.canPrevious || c.canNext
          || c.canTurnOff || c.volume)) {
        parts.push(h("p", { class: "muted", text: t.control.noMediaActions }));
      }
      break;

    case "camera":
      if (!jenOvladani && attrs.entity_picture) {
        parts.push(h("img", {
          class: "controls__camera", src: attrs.entity_picture,
          alt: entity.name, loading: "lazy",
        }));
      }
      break;

    default:
      break;
  }

  const visibleParts = parts.filter(Boolean);
  if (!entity.available) {
    for (const part of visibleParts) {
      for (const control of part?.querySelectorAll?.("button, input, select") || []) {
        control.disabled = true;
      }
    }
  }
  return visibleParts;
}

/* Home Assistant posílá "2026-09-21 18:30:00", "2026-09-21" nebo "18:30:00"
   podle toho, co pomocník umí. Rozebereme to podle mezery, ne podle formátu -
   tvar se může mezi verzemi lišit a hádat ho nemá smysl. */
function rozlozitDatumCas(stav, schopnosti) {
  if (!stav || stav === "unknown" || stav === "unavailable") return ["", ""];

  const casti = String(stav).split(/[ T]/);
  if (schopnosti.date && schopnosti.time) {
    return [casti[0] || "", (casti[1] || "").slice(0, 5)];
  }
  if (schopnosti.date) return [casti[0] || "", ""];
  return ["", (casti[0] || "").slice(0, 5)];
}

function onOffRow(entity) {
  return h("div", { class: "row" }, [
    button(t.state.on, () => send(entity, "turn_on")),
    button(t.state.off, () => send(entity, "turn_off"), "button--ghost"),
  ]);
}

function climateRow(entity) {
  const c = entity.capability;
  const step = c.step || 0.5;
  const target = entity.attributes?.temperature;
  let value = typeof target === "number" ? target : (c.minTemp ?? 20);

  const readout = h("span", { class: "stepper__value", text: `${value} °C` });

  const change = (delta) => {
    const next = Math.min(
      c.maxTemp ?? 35,
      Math.max(c.minTemp ?? 5, Number((value + delta).toFixed(1))),
    );
    value = next;
    readout.textContent = `${next} °C`;
    send(entity, "temperature", next);
  };

  return h("div", { class: "stepper" }, [
    button("−", () => change(-step), "button--round"),
    readout,
    button("+", () => change(step), "button--round"),
  ]);
}

const PALETTE = [
  [255, 255, 255],
  [255, 214, 170],
  [255, 170, 100],
  [255, 90, 90],
  [255, 170, 220],
  [150, 120, 255],
  [110, 190, 255],
  [120, 230, 170],
];

function colorRow(entity) {
  return h(
    "div",
    { class: "swatches" },
    PALETTE.map((rgb) =>
      h("button", {
        class: "swatch",
        type: "button",
        style: `background: rgb(${rgb.join(",")})`,
        "aria-label": t.control.color,
        onclick: () => send(entity, "color", rgb),
      }),
    ),
  );
}

function labelled(label, value, control) {
  return h("div", { class: "field" }, [
    h("div", { class: "field__row" }, [
      h("span", { class: "field__label", text: label }),
      h("span", { class: "field__value", text: value }),
    ]),
    control,
  ]);
}
