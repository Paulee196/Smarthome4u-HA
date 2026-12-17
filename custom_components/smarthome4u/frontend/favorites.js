/* Mřížka zařízení, kterou si správce skládá sám.
 *
 * Používá ji každý blok, který drží vlastní seznam zařízení. Mimo režim
 * úprav se chová jako běžné dlaždice. V úpravách se z každé dlaždice
 * stane místo, se kterým jde něco udělat: vyměnit zařízení, změnit
 * velikost, odebrat. Přetažením se mění pořadí, poslední místo je
 * prázdné a přidá další. Knihovna zařízení je samostatně v panelu editoru.
 *
 * Velikost není jen kosmetika. Velká dlaždice ukazuje rovnou ovládání -
 * stmívání, polohu žaluzie, teplotu - bez otevírání detailu.
 */

import { t } from "./i18n.js";
import { card, gestureFields } from "./controls.js";
import { editAppearance } from "./appearance.js";
import { povolitPretahovani, ATRIBUT_KLICE } from "./dnd.js";
import { icon, iconFor } from "./icons.js";
import { vybratZarizeni } from "./picker.js";
import { h, button, field, dialog, closeDialog } from "./ui.js";

// The gap is part of the percentage track. Round down to keep the current row.
export function remainingWidth(node) {
  const parent = node?.parentElement;
  if (!parent?.clientWidth) return 100;
  const grid = parent.getBoundingClientRect();
  const gap = parseFloat(getComputedStyle(parent).columnGap) || 0;
  const free = grid.right - node.getBoundingClientRect().left;
  return Math.min(100, Math.floor(100 * (free + gap + 0.02) / (grid.width + gap)));
}

// A pair of devices can share a row even when the last device grows.
function tileLimits(node) {
  const grid = node.parentElement;
  if (grid.closest(".dashboard-editor__panel")) return { min: 10, max: 100 };
  const css = getComputedStyle(grid);
  const gap = parseFloat(css.columnGap) || 0;
  const tileMin = parseFloat(css.getPropertyValue("--device-min")) || 150;
  const width = grid.getBoundingClientRect().width + gap;
  const min = Math.max(10, Math.ceil(100 * (Math.min(tileMin, grid.clientWidth) + gap) / width));
  const pair = grid.matches(".auto-rooms--grid .auto-rooms__tiles .device-grid") && grid.children.length === 2
    && css.getPropertyValue("--pair-enabled").trim() === "1" && [...grid.children].every(child => child.matches(".card"));
  return { min, max: pair ? 100 - min : remainingWidth(node),
    other: pair ? node.previousElementSibling || node.nextElementSibling : null };
}

export function resizeNested(event, node, saved, canResizeWidth, commit, apply = applyTileSize) {
  if (event.button !== 0 || !event.isPrimary) return;
  event.preventDefault();
  event.stopPropagation();
  const grip = event.currentTarget;
  const grid = node.parentElement;
  const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
  const rect = node.getBoundingClientRect();
  const tile = apply === applyTileSize;
  const preview = tile && node.querySelector(".tile-preview");
  const contentHeight = preview ? preview.offsetHeight + (node.offsetHeight - node.clientHeight) : rect.height;
  const limits = tile ? tileLimits(node) : { min: 25, max: remainingWidth(node) };
  const maximum = limits.max;
  if (limits.other) node.setAttribute("data-sizing", "");
  const patch = {};
  const stage = node.closest(".dashboard-stage");
  stage?.classList.add("dashboard-stage--dragging");
  grip.setPointerCapture(event.pointerId);
  const move = next => {
    if (next.pointerId !== event.pointerId) return;
    const dx = next.clientX - event.clientX;
    const dy = next.clientY - event.clientY;
    if (canResizeWidth && Math.abs(dx) >= 4) {
      patch.widthPct = Math.max(limits.min, Math.min(maximum,
        Math.round((rect.width + gap + dx) * 100 / (grid.getBoundingClientRect().width + gap))));
    } else delete patch.widthPct;
    if (Math.abs(dy) >= 4) patch.heightPx = Math.max(preview ? 46 : tile ? 120 : 180, Math.min(2000, Math.round(contentHeight + dy)));
    else delete patch.heightPx;
    apply(node, { ...saved, ...patch });
  };
  const finish = next => {
    if (next.pointerId !== event.pointerId) return;
    grip.removeEventListener("pointermove", move);
    grip.removeEventListener("pointerup", finish);
    grip.removeEventListener("lostpointercapture", finish);
    stage?.classList.remove("dashboard-stage--dragging");
    node.removeAttribute("data-sizing");
    if (next.type === "pointerup" && Object.keys(patch).length) {
      grip.addEventListener("click", e => e.stopImmediatePropagation(), { capture: true, once: true });
      commit(patch, limits.other);
    } else apply(node, saved);
  };
  grip.addEventListener("pointermove", move);
  grip.addEventListener("pointerup", finish);
  grip.addEventListener("lostpointercapture", finish);
}

function applyTileSize(node, style) {
  if (style.widthPct) node.style.setProperty("--tile-width", String(style.widthPct / 100));
  else node.style.removeProperty("--tile-width");
  node.toggleAttribute("data-tile-custom", Boolean(style.widthPct));
  const preview = node.querySelector(".tile-preview");
  if (preview) preview.style.height = style.heightPx ? "calc(" + style.heightPx + "px - 2 * var(--sh-hairline))" : "";
  else node.style.height = style.heightPx ? style.heightPx + "px" : "";
  node.toggleAttribute("data-fixed-tile", Boolean(style.heightPx));
  return node;
}

function tileDimensions(node, style) {
  const limits = tileLimits(node);
  const width = h("input", { class: "input", type: "number", min: 10, max: 100,
    placeholder: t.editor.roomAuto, value: style.widthPct || "", "data-tile-width": "" });
  const height = h("input", { class: "input", type: "number", min: 46, max: 2000,
    placeholder: t.editor.roomAuto, value: style.heightPx || "", "data-tile-height": "" });
  const fields = h("div", { class: "dashboard-studio__dimensions" }, [
    field(t.editor.roomWidth, width),
    field(t.editor.positionH, height),
    h("small", { class: "muted", text: limits.other
      ? t.editor.pairHint(limits.min, limits.max) : t.editor.tileHint }),
  ]);
  return { fields, other: limits.other,
    reset: () => { width.value = ""; height.value = ""; },
    read: () => ({
      widthPct: width.value ? Math.max(limits.min, Math.min(width.valueAsNumber, limits.max)) : null,
      heightPx: height.value ? height.valueAsNumber : null,
    }),
    widthChanged: () => width.value !== String(style.widthPct || ""),
  };
}

function tileSizeForm(node, title, style, commit) {
  const dimensions = tileDimensions(node, style);
  const submit = patch => {
    closeDialog();
    commit(patch, dimensions.other);
  };
  dialog(title, h("form", { class: "dashboard-studio__dimensions", onsubmit: event => {
    event.preventDefault();
    submit(dimensions.read());
  } }, [
    dimensions.fields,
    h("button", { class: "button", type: "submit", text: t.editor.applySize }),
    button(t.editor.roomReset, () => submit({ widthPct: null, heightPx: null }), "button--ghost"),
  ]));
}

/**
 * @param {object} ctx kontext aplikace
 * @param {object} blok blok s poli entities (refs) a sizes (ref -> s|m|l)
 * @param {(blok: object) => void} ulozitBlok zavolá se s upraveným blokem
 */
export function mrizkaZarizeni(ctx, blok, ulozitBlok) {
  const seznam = blok.entities || [];
  const velikosti = blok.sizes || {};
  const styly = blok.tileStyles || {};

  const zarizeni = seznam
    .map((ref) => ctx.entityByRef(ref))
    .filter(Boolean);

  const velikost = (entity) => velikosti[ctx.entityRef(entity)] || "m";

  if (!ctx.editing) {
    return h(
      "div",
      { class: "cards device-grid" },
      zarizeni.map((e) => applyTileSize(card(e, {
        size: velikost(e), overrideSize: Boolean(velikosti[ctx.entityRef(e)]), appearance: styly[ctx.entityRef(e)] || {},
      }), styly[ctx.entityRef(e)] || {})),
    );
  }

  const uloz = (zmena) => ulozitBlok({ ...blok, ...zmena });

  const mrizka = h("div", { class: "cards cards--studio device-grid", "aria-label": t.studio.layout });
  for (const entity of zarizeni) {
    mrizka.append(misto(ctx, entity, velikost(entity), seznam, velikosti, styly, uloz));
  }
  if (blok.type !== "entities" && blok.type !== "room") {
    mrizka.append(prazdneMisto(ctx, seznam, uloz));
  }

  // Knihovna je použitelná i dotykem; na počítači lze zařízení pustit
  // přímo na vybranou dlaždici nebo na prázdné místo na konci mřížky.
  mrizka.addEventListener("dragover", (event) => {
    if (!Array.from(event.dataTransfer?.types || []).includes("application/x-smarthome4u-ref")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  });
  mrizka.addEventListener("drop", (event) => {
    const ref = event.dataTransfer?.getData("application/x-smarthome4u-ref");
    if (!ref || seznam.includes(ref)) return;
    event.preventDefault();
    const target = event.target.closest?.(`[${ATRIBUT_KLICE}]`);
    const position = target ? seznam.indexOf(target.getAttribute(ATRIBUT_KLICE)) : seznam.length;
    const next = [...seznam];
    next.splice(Math.max(0, position), 0, ref);
    uloz({ entities: next });
  });

  // Prázdné místo klíč nemá, takže se do pořadí nedostane.
  const lzePresunout = ctx.moveDashboardEntity
    && blok.id && (blok.type === "entities" || blok.type === "room");
  povolitPretahovani(mrizka, (poradi) => uloz({ entities: poradi }),
    lzePresunout ? {
      group: "dashboard-entities", id: blok.id,
      onTransfer: (targetId, ref, index) =>
        ctx.moveDashboardEntity(blok.id, targetId, ref, index),
    } : {});

  return mrizka;
}

export function knihovnaBloku(ctx, blok, ulozitBlok) {
  return knihovna(ctx, blok.entities || [], (zmena) =>
    ulozitBlok({ ...blok, ...zmena }));
}

/* ------------------------------------------------------------------ */
/* Jedno místo                                                         */
/* ------------------------------------------------------------------ */

function misto(ctx, entity, velikost, seznam, velikosti, styly, uloz) {
  const ref = ctx.entityRef(entity);
  const vzhled = styly[ref] || {};
  const obal = card(entity, { size: velikost, overrideSize: Boolean(velikosti[ref]), appearance: vzhled, editing: true });
  // Editor kreslí stejnou kartu jako ovládací režim. Během úprav jsou
  // skutečné akce zablokované, aby tažení nespouštělo zařízení.
  for (const control of obal.querySelectorAll("button, input, select")) {
    control.disabled = true;
    control.tabIndex = -1;
  }
  // Mobile edit tools sit below the preview, outside its saved height.
  const mobile = window.innerWidth < 700;
  if (mobile) obal.append(h("div", { class: "tile-preview" }, [...obal.children]));
  applyTileSize(obal, vzhled);
  const title = t.editor.roomResize(vzhled.label || entity.name);
  const commit = (patch, other, size) => {
    const styles = { ...styly, [ref]: { ...vzhled, ...patch } };
    const key = other?.getAttribute(ATRIBUT_KLICE);
    if (key && patch.widthPct && styles[key]?.widthPct > 100 - patch.widthPct) {
      styles[key] = { ...styles[key], widthPct: 100 - patch.widthPct };
    }
    uloz({ tileStyles: styles, ...(size ? { sizes: { ...velikosti, [ref]: size } } : {}) });
  };
  const openSize = () => tileSizeForm(obal, title, vzhled, commit);
  const resize = event => resizeNested(event, obal, vzhled, true, commit);
  const editLabel = (vzhled.label || entity.name) + " - " + t.editor.tileMenu;
  const openSettings = () => nabidka(ctx, entity, velikost, seznam, velikosti, styly, uloz, obal, commit);
  obal.addEventListener("click", event => {
    if (event.target.closest(".card__edit-actions, .tile-edit")) return;
    event.stopPropagation();
    openSettings();
  });
  obal.prepend(h("button", {
    class: "tile-edit", type: "button", title: editLabel,
    "aria-label": editLabel, "aria-haspopup": "dialog",
    onclick: event => { event.stopPropagation(); openSettings(); },
  }, icon("edit")));
  obal.append(h("div", { class: "card__edit-actions" }, [
    h("button", {
      class: "card__edit-button card__edit-button--drag", type: "button",
      "data-dnd-handle": "", "aria-label": `${t.editor.drag}: ${vzhled.label || entity.name}`,
      title: t.editor.drag, text: "⠿",
    }),
    h("button", {
      class: "card__edit-button tile-size", type: "button", text: t.editor.size,
      title, "aria-label": title,
      onclick: openSize, onpointerdown: resize,
    }),
    h("button", {
      class: "card__edit-button card__edit-button--danger", type: "button",
      "aria-label": t.favorites.remove, text: "✕",
      onclick: () => odebrat(ref, seznam, velikosti, styly, uloz),
    }),
    h("button", {
      class: "card__edit-button tile-grip", type: "button", text: "↘",
      title: t.editor.dragSize, "aria-label": t.editor.dragSize + " – " + (vzhled.label || entity.name),
      onclick: openSize, onpointerdown: resize,
    }),
  ]));

  if (mobile) obal.querySelector(".card__edit-actions").prepend(obal.querySelector(".tile-edit"));
  obal.setAttribute(ATRIBUT_KLICE, ref);
  return obal;
}

function knihovna(ctx, seznam, uloz) {
  const roomById = new Map((ctx.model.rooms || []).flatMap((room) =>
    (room.entities || []).map((entity) => [entity.id, room.name || ""])));
  const entities = [...ctx.allEntities(), ...(ctx.model.scenes || [])].filter((entity) =>
    entity.capability?.kind !== "unsupported" && !seznam.includes(ctx.entityRef(entity)));
  const search = h("input", { class: "studio__search", type: "search",
    placeholder: t.studio.search, "aria-label": t.studio.search });
  const kind = h("select", { class: "studio__filter", "aria-label": t.studio.filter });
  const kinds = [...new Set(entities.map((entity) => entity.capability?.kind || "other"))].sort();
  kind.append(h("option", { value: "", text: t.studio.allKinds }));
  for (const value of kinds) kind.append(h("option", { value,
    text: t.editor.kinds[value] || value }));
  const list = h("div", { class: "studio__library-list" });
  function draw() {
    const query = search.value.trim().toLocaleLowerCase("cs");
    const matched = entities.filter((entity) =>
      (!kind.value || (entity.capability?.kind || "other") === kind.value)
      && (!query || `${entity.name} ${roomById.get(entity.id) || ""}`
        .toLocaleLowerCase("cs").includes(query)));
    list.replaceChildren(...matched.slice(0, 40).map((entity) => {
      const ref = ctx.entityRef(entity);
      const item = h("button", { class: "studio__library-item", type: "button",
        draggable: "true", title: t.studio.dragHint,
        onclick: () => uloz({ entities: [...seznam, ref] }) }, [
        h("span", { class: "studio__library-icon" }, iconFor(entity)),
        h("span", { class: "studio__library-name", text: entity.name }),
        h("small", { text: roomById.get(entity.id) || "" }),
      ]);
      item.addEventListener("dragstart", (event) => {
        event.dataTransfer.setData("application/x-smarthome4u-ref", ref);
        event.dataTransfer.effectAllowed = "copy";
      });
      return item;
    }));
    if (!matched.length) list.append(h("p", { class: "muted", text: t.studio.empty }));
  }
  search.addEventListener("input", draw);
  kind.addEventListener("change", draw);
  draw();
  return h("aside", { class: "studio__library" }, [
    h("strong", { text: t.studio.library }),
    h("p", { class: "muted", text: t.studio.hint }),
    search, kind, list,
  ]);
}

function prazdneMisto(ctx, seznam, uloz) {
  return h(
    "button",
    {
      class: "card card--prazdne",
      type: "button",
      onclick: () => pridat(ctx, seznam, uloz),
    },
    [
      h("span", { class: "card__plus", text: "+" }),
      h("span", { class: "card__name", text: t.favorites.add }),
    ],
  );
}

/* ------------------------------------------------------------------ */
/* Nabídka nad dlaždicí                                                */
/* ------------------------------------------------------------------ */

function nabidka(ctx, entity, velikost, seznam, velikosti, styly, uloz, node, commit) {
  const dimensions = tileDimensions(node, styly[ctx.entityRef(entity)] || {});
  const ref = ctx.entityRef(entity);
  const vzhled = styly[ref] || {};
  const actions = gestureFields(entity, vzhled);
  const extra = h("div", { class: "row" }, [
    h("button", {
      class: "button button--ghost", type: "button", text: t.favorites.replace,
      onclick: () => {
        closeDialog();
        vymenit(ctx, entity, seznam, velikosti, styly, uloz);
      },
    }),
    h("button", {
      class: "button button--ghost", type: "button", text: t.favorites.remove,
      onclick: () => {
        closeDialog();
        odebrat(ref, seznam, velikosti, styly, uloz);
      },
    }),
  ]);
  editAppearance(vzhled.label || entity.name, { ...vzhled, size: velikost }, (next) => {
    const patch = dimensions.read();
    // Saving a name on a narrow phone must not overwrite desktop widths.
    if (!dimensions.widthChanged()) delete patch.widthPct;
    commit({ ...patch, ...actions.read(), label: next.label, icon: next.icon, color: next.color },
      dimensions.other, next.size);
  }, { onSizeChange: dimensions.reset,
    extra: h("div", { class: "stack" }, [
      h("small", { class: "muted", text: t.editor.presetHint }),
      dimensions.fields, actions.fields, extra,
    ]) });
}

/* ------------------------------------------------------------------ */
/* Akce                                                                */
/* ------------------------------------------------------------------ */

function vymenit(ctx, entity, seznam, velikosti, styly, uloz) {
  const puvodni = ctx.entityRef(entity);

  vybratZarizeni(ctx, {
    nadpis: t.favorites.replace,
    vybrane: puvodni,
    onVyber: (novy) => {
      const sizes = { ...velikosti };
      const tileStyles = { ...styly };
      if (sizes[puvodni]) {
        sizes[novy] = sizes[puvodni];
        delete sizes[puvodni];
      }
      if (tileStyles[puvodni]) {
        tileStyles[novy] = tileStyles[puvodni];
        delete tileStyles[puvodni];
      }
      uloz({
        entities: seznam.map((ref) => (ref === puvodni ? novy : ref)),
        sizes, tileStyles,
      });
    },
  });
}

function pridat(ctx, seznam, uloz) {
  const uz = new Set(seznam);

  vybratZarizeni(ctx, {
    nadpis: t.favorites.add,
    filtr: (entity) =>
      !uz.has(ctx.entityRef(entity)) &&
      entity.capability?.kind !== "unsupported",
    onVyber: (novy) => uloz({ entities: [...seznam, novy] }),
  });
}

function odebrat(ref, seznam, velikosti, styly, uloz) {
  const nove = { ...velikosti };
  const noveStyly = { ...styly };
  delete nove[ref];
  delete noveStyly[ref];
  uloz({ entities: seznam.filter((id) => id !== ref), sizes: nove, tileStyles: noveStyly });
}
