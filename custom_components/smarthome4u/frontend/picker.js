/* Výběr zařízení s vyhledáváním.
 *
 * Běžná domácnost má stovky entit. Rozbalovací seznam je v takové situaci
 * k ničemu - než se v něm člověk doscrolluje, zapomene, co hledal.
 * Proto se píše a filtruje.
 *
 * U každé položky je vidět, co to je a kde to je, protože samotný název
 * často nestačí: "Světlo" může být v každé místnosti jiné.
 */

import { t, describeState } from "./i18n.js";
import { deviceAccent, iconFor } from "./icons.js";
import { h, closeDialog, dialog, emptyState, textInput, selectInput } from "./ui.js";

/* Kolik položek se vykreslí najednou. Víc stejně nikdo neprojde očima
   a na slabém tabletu by to zbytečně brzdilo. */
const MAX_VYSLEDKU = 60;

/**
 * Otevře výběr zařízení.
 *
 * @param {object} ctx kontext aplikace
 * @param {object} volby
 * @param {string} [volby.nadpis]
 * @param {string} [volby.vybrane] stabilní ref, který je vybraný teď
 * @param {(entity: object) => boolean} [volby.filtr] co se smí nabídnout
 * @param {(entityRef: string) => void} volby.onVyber
 */
export function vybratZarizeni(ctx, volby) {
  const picker = devicePicker(ctx, { ...volby, onVyber: ref => {
    closeDialog();
    volby.onVyber(ref);
  } });
  dialog(volby.nadpis || t.picker.title, picker);
  picker.querySelector("input").focus();
}

export function devicePicker(ctx, { entities, vybrane, filtr, onVyber }) {

  const vse = (entities || ctx.allEntities())
    .filter(filtr || ((entity) => entity.capability?.kind !== "unsupported"));

  const rooms = new Map(), membership = new Map();
  for (const [i, room] of (ctx.model.rooms || []).entries()) {
    const key = String(i + 1);
    rooms.set(key, room.name);
    for (const entity of room.entities || []) membership.set(entity.id, key);
  }
  const normalize = value => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const kind = entity => entity.capability?.fromLight && !entity.overridden
    ? "light" : entity.capability?.kind || entity.domain || entity.id.split(".")[0];
  const kindName = entity => t.editor.kinds[kind(entity)] || kind(entity);
  const typeNames = new Map(vse.map(e => [kind(e), kindName(e)]));
  const present = new Set(vse.map(e => membership.get(e.id)));
  function filterControl(entries, label) {
    const options = [...entries].map(([value, name]) => ({ value, label: name || value }))
      .sort((a,b) => a.label.localeCompare(b.label, "cs"));
    const control = selectInput([{ value: "", label }, ...options]);
    control.setAttribute("aria-label", label);
    control.addEventListener("change", vykreslit);
    return options.length > 1 ? control : null;
  }
  const roomFilter = filterControl([...rooms].filter(([key]) => present.has(key)), t.picker.rooms);
  const typeFilter = filterControl(typeNames, t.picker.types);
  const hledani = textInput("", t.picker.findDevice);
  const seznam = h("div", { class: "stack" });
  const scroller = h("div", { class: "picker__seznam" }, seznam);
  const count = h("span", { class: "muted", role: "status" });
  const reset = h("button", { class: "picker__clear", type: "button", text: t.picker.clear,
    onclick: () => {
      hledani.value = "";
      if (roomFilter) roomFilter.value = "";
      if (typeFilter) typeFilter.value = "";
      vykreslit();
      hledani.focus({ preventScroll: true });
    } });
  hledani.type = "search";
  hledani.setAttribute("aria-label", t.picker.search);
  const duplicates = new Map();
  const nameKey = e => JSON.stringify([membership.get(e.id), e.name, kind(e)]);
  const index = vse.map(e => {
    const room = membership.get(e.id);
    const key = nameKey(e);
    duplicates.set(key, (duplicates.get(key) || 0) + 1);
    const label = t.picker.sensorTypes[e.deviceClass || e.attributes?.device_class];
    return { e, room, words: normalize([e.name, e.deviceName, e.id, rooms.get(room), kindName(e),
      label, e.attributes?.unit_of_measurement].join(" ")) };
  }).sort((a,b) => Number(a.e.available === false) - Number(b.e.available === false));
  function vykreslit() {
    const query = normalize(hledani.value).trim();
    const words = query.split(/\s+/);
    const nalezene = index.filter(row =>
      (!roomFilter?.value || row.room === roomFilter.value)
      && (!typeFilter?.value || kind(row.e) === typeFilter.value)
      && words.every(word => row.words.includes(word))).map(row => row.e);
    reset.hidden = !(query || roomFilter?.value || typeFilter?.value);
    count.textContent = t.picker.results(nalezene.length);
    scroller.scrollTop = 0;
    if (!nalezene.length) {
      seznam.replaceChildren(emptyState(vse.length ? t.picker.nothing : t.picker.noDevices));
      return;
    }
    seznam.replaceChildren();
    let offset = 0;
    function nextPage() {
      const items = nalezene.slice(offset, offset + MAX_VYSLEDKU);
      seznam.append(...items.map(polozka));
      offset += items.length;
      if (offset < nalezene.length) {
        const more = h("button", { class: "button", type: "button",
          text: t.dashboardManager.showMore(nalezene.length - offset), onclick: () => {
            more.remove();
            const first = offset;
            nextPage();
            seznam.children[first]?.focus();
          } });
        seznam.append(more);
      }
    }
    nextPage();
  }

  function polozka(entity) {
    const entityRef = ctx.entityRef?.(entity) || entity.ref || entity.id;
    const mistnost = rooms.get(membership.get(entity.id));
    const typ = t.picker.sensorTypes[entity.deviceClass || entity.attributes?.device_class] || kindName(entity);
    const popis = [mistnost, typ !== entity.name && typ].filter(Boolean).join(" · ");
    const selected = entityRef === vybrane || entity.id === vybrane;
    const value = describeState(entity).text;
    return h(
      "button",
      {
        title: entity.id,
        class: "tile tile--volba accent-" + deviceAccent(entity) + (selected ? " tile--active" : ""),
        "aria-pressed": String(selected),
        type: "button",
        onclick: () => {
          onVyber(entityRef);
        },
      },
      [
        h("span", { class: "tile__glyph accent-" + deviceAccent(entity) }, iconFor(entity)),
        h("span", { class: "tile__body" }, [
          h("span", { class: "tile__name", text: entity.name || entity.id }),
          h("span", { class: "tile__state", text: popis }),
          duplicates.get(nameKey(entity)) > 1 && h("small", { text: entity.id }),
        ]),
        h("span", { class: "picker__value", text: selected ? t.picker.selected : value || t.picker.choose }),
        h("span", { class: "picker__arrow", "aria-hidden": "true", text: selected ? "✓" : "›" }),
      ],
    );
  }

  hledani.addEventListener("input", vykreslit);
  vykreslit();
  return h("div", { class: "stack device-picker" }, [
    hledani, (roomFilter || typeFilter) && h("div", { class: "picker__filters" }, [roomFilter,typeFilter]),
    h("div", { class: "picker__count" }, [count, reset]), scroller,
  ]);
}
