/* Výběr zařízení s vyhledáváním.
 *
 * Běžná domácnost má stovky entit. Rozbalovací seznam je v takové situaci
 * k ničemu - než se v něm člověk doscrolluje, zapomene, co hledal.
 * Proto se píše a filtruje.
 *
 * U každé položky je vidět, co to je a kde to je, protože samotný název
 * často nestačí: "Světlo" může být v každé místnosti jiné.
 */

import { t } from "./i18n.js";
import { deviceAccent, iconFor } from "./icons.js";
import { h, closeDialog, dialog, emptyState, textInput } from "./ui.js";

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

  const mistnosti = new Map(
    (ctx.model.rooms || []).flatMap((room) =>
      (room.entities || []).map((entity) => [entity.id, room.name]),
    ),
  );

  const hledani = textInput("", t.picker.search);
  const seznam = h("div", { class: "stack" });

  hledani.type = "search";
  hledani.setAttribute("aria-label", t.studio.search);
  const normalize = value => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const index = vse.map(e => normalize([e.name, e.id, mistnosti.get(e.id),
    t.editor.kinds[e.capability?.kind]].join(" ")));
  function vykreslit(dotaz) {
    const words = normalize(dotaz).trim().split(/\s+/);
    const nalezene = vse.filter((_, i) => words.every(word => index[i].includes(word)));
    if (!nalezene.length) {
      seznam.replaceChildren(emptyState(t.picker.nothing));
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
    const entityRef = entity.ref || entity.id;
    const mistnost = mistnosti.get(entity.id);
    const typ = entity.capability?.fromLight && !entity.overridden
      ? t.editor.kinds.light : t.editor.kinds[entity.capability?.kind] || "";
    const popis = [typ, mistnost].filter(Boolean).join(" · ");

    return h(
      "button",
      {
        title: entity.id,
        class: `tile tile--volba${
          entityRef === vybrane || entity.id === vybrane ? " tile--active" : ""
        }`,
        type: "button",
        onclick: () => {
          onVyber(entityRef);
        },
      },
      [
        h("span", { class: "tile__glyph accent-" + deviceAccent(entity) }, iconFor(entity)),
        h("span", { class: "tile__body" }, [
          h("span", { class: "tile__name", text: entity.name }),
          h("span", { class: "tile__state", text: popis }),
        ]),
      ],
    );
  }

  hledani.addEventListener("input", () => vykreslit(hledani.value));
  vykreslit("");

  return h("div", { class: "stack device-picker" }, [
    hledani, h("div", { class: "picker__seznam" }, seznam),
  ]);
}
