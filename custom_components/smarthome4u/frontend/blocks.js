/* Plocha složená z bloků.
 *
 * Tohle je jádro úprav dashboardu. Plocha není pevně daná obrazovka, ale
 * mřížka o několika sloupcích a v ní bloky. Každý blok se dá přesunout,
 * odebrat, přejmenovat a roztáhnout přes víc sloupců. Bloky, které drží
 * zařízení, se navíc skládají po jednotlivých dlaždicích.
 *
 * Když správce nic neupravil, použije se výchozí sestava pro zvolenou
 * podobu plochy.
 */

import { api } from "./api.js";
import { devicePicker } from "./picker.js";
import { cardSetup, entityChoices, CONFIGURABLE_CARDS, configuredCardTitle } from "./card-setup.js";
import { COLORS, iconPicker } from "./appearance.js";
import { describeState, t } from "./i18n.js";
import { card, openControls, watch, gestureFields, bindTileActions } from "./controls.js";
import { povolitPretahovani, ATRIBUT_KLICE } from "./dnd.js";
import { moveDashboardEntity, visibleRoomRefs } from "./dashboard-transfer.js";
import { knihovnaBloku, mrizkaZarizeni, remainingWidth, resizeNested } from "./favorites.js";
import { icon, iconFor } from "./icons.js";
import { openRoomDetail } from "./view-rooms.js";
import { VOLBY as MOTIVY, nastavitMotiv, zvolenyMotiv } from "./theme.js";
import {
  h,
  button,
  closeDialog,
  dialog,
  emptyState,
  field,
  selectInput,
  textInput,
  toast,
} from "./ui.js";

/* Sloupce plochy. Víc než čtyři se nevejdou ani na velkou obrazovku. */
export const MAX_SLOUPCU = 4;
const FREE_MIN_WIDTH = 50;
const FREE_MIN_HEIGHT = 64;
const STATUS_MIN_WIDTH_PX = 144;
const STATUS_REFERENCE_WIDTH = 480;
const STATUS_REFERENCE_HEIGHT = 320;
const STATUS_MIN_SCALE = 0.82;
const ROOM_PREVIEW_LIMIT = 8;
const EDIT_COMMON = ["title", "icon", "color", "height", "cols"];
let selectedBlock = null;
let editorTab = "card";
let editorDevice = null;
let cardSection = "content";
let expandedRoomDevices = null;
let releaseStageLayout;
let saveQueue = Promise.resolve();
let saveRevision = 0;

/* ------------------------------------------------------------------ */
/* Definice bloků                                                      */
/* ------------------------------------------------------------------ */

/* Každý blok umí vykreslit sebe. Když nemá co ukázat, vrátí null a na
   ploše po něm nezůstane prázdné místo - kromě režimu úprav, kde musí
   být vidět, aby se s ním dalo hnout. */
export const BLOKY = {
  headline: { glyf: "home", fields: [...EDIT_COMMON, "subtitle"], render: (ctx, blok) => nadpisPlochy(ctx, blok) },
  entity: { glyf: "devices", fields: [...EDIT_COMMON, "entityRef"],
    render: (ctx, blok) => jednaEntita(ctx, blok) },
  clock: { glyf: "clock", fields: EDIT_COMMON, render: (ctx) => hodiny(ctx) },
  status: { glyf: "home", fields: EDIT_COMMON, render: (ctx) => stavDomu(ctx) },
  metric: { glyf: "sensor", fields: [...EDIT_COMMON, "metric"], render: (ctx, blok) => metrika(ctx, blok) },
  alerts: { glyf: "security", fields: EDIT_COMMON, render: (ctx, blok, ulozit) => upozorneni(ctx, blok, ulozit) },
  open: { glyf: "window", fields: EDIT_COMMON, render: (ctx, blok, ulozit) => otevrene(ctx, blok, ulozit) },
  playing: { glyf: "media", fields: [...EDIT_COMMON, "mediaRef"],
    render: (ctx, blok) => prehravac(ctx, blok) },
  lights: { glyf: "lighting", fields: EDIT_COMMON, render: (ctx, blok, ulozit) => rozsvicena(ctx, blok, ulozit) },
  scenes: { glyf: "scenes", fields: EDIT_COMMON, render: (ctx, blok, ulozit) => sceny(ctx, blok, ulozit) },
  irrigation: { glyf: "water", fields: EDIT_COMMON, render: (ctx, blok) => zalivka(ctx, blok) },
  rooms: { glyf: "rooms", fields: EDIT_COMMON, render: (ctx) => mistnosti(ctx) },
  auto_rooms: { glyf: "automations", fields: [...EDIT_COMMON, "roomView"],
    render: (ctx, blok, ulozit, selectRoom) =>
      automatickeMistnosti(ctx, blok, ulozit, selectRoom) },
  floorplan: { glyf: "plan", fields: EDIT_COMMON,
    render: (ctx, blok) => vlozenyPlanek(ctx, blok) },
  actions: { glyf: "power", fields: EDIT_COMMON, render: (ctx) => rychleAkce(ctx) },
  entities: {
    glyf: "group",
    fields: EDIT_COMMON,
    render: (ctx, blok, ulozit) => zarizeni(ctx, blok, ulozit),
  },
  room: {
    glyf: "door",
    fields: EDIT_COMMON,
    render: (ctx, blok, ulozit) => zarizeni(ctx, blok, ulozit),
  },
};

/* Co jde přidat. Pořadí je pořadí v nabídce. */
export const NABIDKA = [
  "headline",
  "entity",
  "entities",
  "room",
  "auto_rooms",
  "floorplan",
  "metric",
  "scenes",
  "irrigation",
  "rooms",
  "lights",
  "playing",
  "open",
  "alerts",
  "status",
  "clock",
  "actions",
];

/* Bloky, které mají smysl jen jednou. */
const JEDNOU = new Set(["clock", "status", "rooms", "auto_rooms", "floorplan", "actions"]);
const CARD_GROUPS = [
  ["devices", ["entity", "entities", "room", "auto_rooms", "rooms", "floorplan"]],
  ["actions", ["scenes", "actions", "irrigation", "playing"]],
  ["overview", ["status", "metric", "alerts", "open", "lights", "clock", "headline"]],
];

/* ------------------------------------------------------------------ */
/* Výchozí sestavy                                                     */
/* ------------------------------------------------------------------ */

/**
 * Výchozí sestava pro danou podobu plochy.
 *
 * - prehled  dva sloupce, stav domu a vlastní zařízení přes celou šířku,
 *            scény a rychlé akce vedle sebe
 * - panel    hodiny přes celou šířku, pod nimi co se právě děje,
 *            velké písmo, čitelné z dálky
 */
export function vychozi(preset, model) {
  if (preset === "overview") return {
    columns: 4,
    blocks: [
      { id: "overview-status", type: "status", cols: 4 },
      { id: "overview-scenes", type: "scenes", cols: 4 },
      { id: "auto-rooms", type: "auto_rooms", roomView: "grid", cols: 4 },
    ],
  };
  const oblibene = (model.favorites || []).map((e) => e.ref || e.id);
  const druhy = new Set(["light", "switch", "cover", "climate", "lock", "camera", "fan", "media_player"]);
  const navrh = (model.rooms || []).flatMap((room) => room.entities || [])
    .filter((e) => druhy.has(e.capability?.kind) && e.available)
    .slice(0, 8).map((e) => e.ref || e.id);
  const vybrane = oblibene.length ? oblibene : navrh;

  if (preset === "tuya") {
    return {
      columns: 3,
      blocks: [
        { id: "tuya-headline", type: "headline", cols: 3,
          title: t.dashboardIntro.tuya.title,
          subtitle: t.dashboardIntro.tuya.description, icon: "home" },
        { id: "tuya-scenes", type: "scenes", cols: 3 },
        { id: "tuya-devices", type: "entities", title: t.blocks.entities,
          entities: vybrane, cols: 3 },
      ],
    };
  }

  if (preset === "home") {
    const rooms = (model.rooms || []).filter((room) => room.entities?.length).slice(0, 20);
    return {
      columns: 2,
      blocks: [
        { id: "home-headline", type: "headline", cols: 2,
          title: t.dashboardIntro.home.title,
          subtitle: t.dashboardIntro.home.description, icon: "rooms" },
        ...rooms.map((room, index) => ({
          id: `home-room-${index}`, type: "room", title: room.name || t.rooms.unassigned,
          entities: (room.entities || []).filter((e) =>
            (e.capability?.controllable || e.capability?.kind === "camera") && e.available)
            .slice(0, 12).map((e) => e.ref || e.id),
          cols: 1,
        })),
        ...(!rooms.length ? [{ id: "home-devices", type: "room", title: t.home.favorites,
          entities: vybrane, cols: 2 }] : []),
      ],
    };
  }

  if (preset === "pudorys") {
    return {
      columns: 2,
      blocks: [
        { id: "plan-headline", type: "headline", title: t.dashboardIntro.pudorys.title,
          subtitle: t.dashboardIntro.pudorys.description, icon: "home", cols: 2 },
        ...(model.rooms || []).filter((room) => room.entities?.length)
        .slice(0, 29).map((room) => ({
          id: `plan-${String(room.id).slice(0, 35)}`, type: "room", roomId: String(room.id),
          title: room.name || t.rooms.unassigned,
          entities: (room.entities || []).filter((entity) =>
            entity.capability?.controllable || entity.capability?.kind === "camera")
            .slice(0, 16).map((entity) => entity.ref || entity.id),
        })),
      ],
    };
  }

  return {
    columns: 3,
    blocks: [
      { id: "overview-headline", type: "headline", cols: 3,
        title: t.dashboardIntro.prehled.title,
        subtitle: t.dashboardIntro.prehled.description, icon: "home" },
      { id: "overview-lights-count", type: "metric", metric: "lightsOn",
        title: t.metrics.lightsOn, icon: "lighting", color: "amber" },
      { id: "overview-open-count", type: "metric", metric: "openCount",
        title: t.metrics.openCount, icon: "window", color: "blue" },
      { id: "overview-lock-count", type: "metric", metric: "unlockedCount",
        title: t.metrics.unlockedCount, icon: "lock", color: "mint" },
      { id: "overview-alerts", type: "alerts", cols: 2 },
      { id: "overview-open", type: "open" },
      { id: "overview-lights", type: "lights", cols: 2 },
      { id: "overview-clock", type: "clock" },
      { id: "overview-actions", type: "actions", cols: 3 },
    ],
  };
}

/* ------------------------------------------------------------------ */
/* Vykreslení plochy                                                   */
/* ------------------------------------------------------------------ */

export function vykreslitPlochu(root, ctx) {
  releaseStageLayout?.();
  releaseStageLayout = undefined;
  if (!ctx.editing) {
    editorDevice = null;
    cardSection = "content";
    selectedBlock = null;
    editorTab = window.innerWidth < 700 ? "list" : "card";
    expandedRoomDevices = null;
  }
  const preset = ctx.model.preset || "overview";
  let sestava = ctx.model.board?.blocks
    ? ctx.model.board
    : vychozi(ctx.model.dashboardTemplate || preset, ctx.model);
  if (preset === "overview" && sestava.columns === 2) {
    sestava = { columns: 4, blocks: sestava.blocks.map((block) => ({
      ...block, cols: Math.min(4, Math.max(1, block.cols || 1) * 2),
    })) };
  }

  const sloupce = Math.min(MAX_SLOUPCU, Math.max(1, sestava.columns || 1));
  const bloky = sestava.blocks;

  const screenKey = window.innerWidth < 700 ? "positionPhone"
    : window.innerWidth >= 1450 ? "positionDesktop" : "position";
  const hasFreeLayout = bloky.length && bloky.every((block) =>
    block[screenKey] || (screenKey === "positionDesktop" && block.position));
  // Use the same stacked layout before and after Done, even on legacy boards.
  if (ctx.editing || hasFreeLayout || screenKey === "positionPhone") {
    vykreslitVolnouPlochu(root, ctx, bloky, sloupce);
    return;
  }

  const ulozit = (nove) =>
    ulozitSestavu(ctx, { columns: sloupce, ...nove, blocks: nove.blocks || bloky });

  if (ctx.editing) {
    root.append(listaSloupcu(sloupce, (n) => ulozit({ columns: n,
      blocks: bloky.map((block) => ({ ...block,
        cols: Math.min(n, Math.max(1, Math.round((block.cols || 1) * n / sloupce))),
      })) })));
  }

  const workspace = ctx.editing ? h("div", { class: "dashboard-editor" }) : root;
  if (ctx.editing) root.append(workspace);
  const plocha = h("div", { class: "plocha plocha--" + (ctx.model.dashboardTemplate || preset) });
  plocha.style.setProperty("--sloupce", String(sloupce));
  workspace.append(plocha);
  const panel = ctx.editing ? h("aside", {
    class: "dashboard-editor__panel", "aria-label": t.editor.properties,
  }) : null;
  if (ctx.editing && (!selectedBlock || selectedBlock.preset !== preset
    || !bloky.some((block) => block.id === selectedBlock.id))) {
    selectedBlock = { preset, id: bloky[0]?.id || null };
  }
  const selectBlock = (id, roomId = null) => {
    selectedBlock = { preset, id, roomId };
    for (const child of plocha.children) {
      child.classList.toggle("blok--vybrany", Boolean(id)
        && child.getAttribute(ATRIBUT_KLICE) === id);
    }
    for (const room of plocha.querySelectorAll(".auto-rooms__room")) {
      room.classList.toggle("auto-rooms__room--selected", Boolean(roomId)
        && room.getAttribute(ATRIBUT_KLICE) === roomId);
    }
    const preview = [...plocha.children].find((child) =>
      child.getAttribute(ATRIBUT_KLICE) === id);
    const block = bloky.find((item) => item.id === id);
    panel?.replaceChildren(...[
      renderBlockPanel(ctx, bloky, sloupce, block,
        (next) => ulozit({ blocks: next }), preview, roomId),
      knihovnaProPanel(ctx, bloky, block, (next) => ulozit({ blocks: next }), roomId),
    ].filter(Boolean));
  };

  for (const blok of bloky) {
    const prvek = jedenBlok(ctx, blok, bloky, sloupce,
      (b) => ulozit({ blocks: b }), () => selectBlock(blok.id),
      (roomId) => selectBlock(blok.id, roomId),
      selectedBlock?.preset === preset && selectedBlock.id === blok.id);
    if (prvek) plocha.append(prvek);
  }

  if (ctx.editing) {
    plocha.append(pridatBlok(ctx, bloky, (b) => ulozit({ blocks: b })));
    povolitPretahovani(plocha, (poradi) => {
      const podleId = new Map(bloky.map((b) => [b.id, b]));
      ulozit({ blocks: poradi.map((id) => podleId.get(id)).filter(Boolean) });
    });
    workspace.append(panel);
    selectBlock(selectedBlock?.id || null, selectedBlock?.roomId || null);
  } else if (!plocha.children.length) {
    plocha.append(emptyState(t.editor.noVisibleBlocks));
  }
}

/* Volné plátno ukládá polohu v tisícinách šířky a výšku v pixelech.
 * Staré pořadí a sloupce se při první úpravě pouze promítnou do plátna;
 * do Store se zapíšou až při skutečné změně. Telefon používá jednořadé
 * uspořádání podle pořadí karet. */
function vykreslitVolnouPlochu(root, ctx, blocks, columns) {
  const preset = ctx.model.preset || "overview";
  const narrow = window.innerWidth < 700;
  const mobileEditor = ctx.editing && narrow;
  const stacked = narrow || (ctx.editing && editorDevice === "phone");
  if (ctx.editing && !editorDevice) {
    editorDevice = narrow ? "phone" : window.innerWidth >= 1450 ? "desktop" : "tablet";
    if (narrow) editorTab = "list";
  }
  if (ctx.editing && !narrow && editorTab === "list") editorTab = "card";
  const device = mobileEditor ? "phone" : ctx.editing ? editorDevice : narrow ? "phone"
    : window.innerWidth >= 1450 ? "desktop" : "tablet";
  const positionKey = device === "phone" ? "positionPhone"
    : device === "desktop" ? "positionDesktop" : "position";
  const workspace = ctx.editing ? h("div", { class: "dashboard-editor dashboard-editor--free" }) : root;
  if (ctx.editing) root.append(workspace);
  const stage = h("div", { class: `dashboard-stage dashboard-stage--${device} plocha--${ctx.model.dashboardTemplate || preset}`
    + (stacked ? " dashboard-stage--stacked" : "")
    + (mobileEditor ? " dashboard-stage--mobile-editor" : "")
    + (ctx.editing ? " dashboard-stage--editing" : "") });
  const positions = new Map();
  const elements = new Map();
  const panel = ctx.editing ? h("aside", { class: "dashboard-editor__panel",
    "aria-label": t.editor.properties }) : null;
  const phoneToolbar = mobileEditor ? h("nav", { class: "dashboard-editor__mobile-tools",
    "aria-label": t.editor.title }) : null;
  if (phoneToolbar) workspace.append(phoneToolbar);
  if (panel) {
    panel.dataset.preset = preset;
    workspace.append(panel);
  }
  workspace.append(stage);
  const save = (next, reorder = false) => {
    if (reorder) {
      let y = 0;
      for (const block of next) {
        const h = positions.get(block.id)?.h || 220;
        positions.set(block.id, { x: 0, y, w: 1000, h });
        y += h + 20;
      }
    }
    for (const block of next) {
      if (positions.has(block.id)) continue;
      const bottom = Math.max(0, ...[...positions.values()].map((p) => p.y + p.h));
      positions.set(block.id, { x: 0, y: bottom + 20,
        w: block[positionKey]?.w || (mobileEditor ? 1000 : 400), h: block[positionKey]?.h || 220 });
    }
    // Další rychlá úprava vychází z poslední odeslané verze i před odpovědí HA.
    if (next !== blocks && next.length === blocks.length
        && next.every((block, i) => block.id === blocks[i].id)) {
      const roomEdit = next.some((block, i) => block.type === "auto_rooms"
        && block.roomLayouts !== blocks[i].roomLayouts);
      blocks.splice(0, blocks.length, ...next);
      // Změna uvnitř pokoje nesmí převést starší plochu na volné plátno.
      if (roomEdit && !reorder) return ulozitSestavu(ctx, { columns, blocks: next });
    }
    return ulozitSestavu(ctx, { columns, blocks: next.map((block) => {
      const { x, y, w, h, fixed } = positions.get(block.id);
      // API nepřijme výšku přes 2000 ani souřadnici nad 10000.
      // Dlouhé automatické karty se při vykreslení roztáhnou podle obsahu.
      return { ...block, [positionKey]: { x, y: Math.min(y, 10000), w,
        h: Math.min(2000, Math.max(FREE_MIN_HEIGHT, h)), ...(fixed ? { fixed } : {}) } };
    }) });
  };
  const editorCtx = ctx.editing ? { ...ctx,
    moveDashboardEntity: (sourceId, targetId, ref, index) => {
      const next = moveDashboardEntity(blocks, ctx.model.rooms || [],
        sourceId, targetId, ref, index, ctx.entityRef);
      if (next) save(next);
    },
  } : ctx;
  const select = (id, roomId = null, tab = "card", scroll = false) => {
    selectedBlock = { preset, id, roomId };
    editorTab = tab;
    for (const [key, element] of elements) {
      element.classList.toggle("blok--vybrany", key === id && !roomId);
      for (const room of element.querySelectorAll(".auto-rooms__room")) {
        room.classList.toggle("auto-rooms__room--selected",
          key === id && room.getAttribute(ATRIBUT_KLICE) === roomId);
      }
    }
    if (mobileEditor) {
      stage.hidden = tab !== "list";
      panel.hidden = tab === "list";
      for (const control of phoneToolbar.querySelectorAll("[data-tab]")) {
        control.setAttribute("aria-pressed", String(control.dataset.tab === tab));
      }
    }
    if (panel && tab !== "list") {
      const selection = JSON.stringify([id, roomId, tab, cardSection]);
      if (panel.dataset.selection !== selection) panel.scrollTop = 0;
      panel.dataset.selection = selection;
      panel.replaceChildren(renderStudioPanel(
        ctx, blocks, columns, id, roomId, editorTab, save, elements, positions, select, mobileEditor));
    }
    if (scroll && mobileEditor) phoneToolbar.scrollIntoView?.({ block: "start" });
    if (panel && scroll && !mobileEditor) {
      panel.scrollTop = 0;
      // Postranní panel je připnutý. Rolujeme jen u úzké varianty nad plátnem.
      if (window.getComputedStyle?.(panel).position !== "sticky") {
        panel.scrollIntoView?.({ block: "nearest" });
      }
    }
  };
  if (phoneToolbar) {
    for (const [tab, label] of [["list", t.editor.cardsOnBoard], ["add", t.editor.addCard], ["views", t.editor.viewsTab]]) {
      const control = button(label, () => select(selectedBlock?.id || null, null, tab, true),
        tab === "add" ? "dashboard-editor__primary-add" : "button--ghost");
      if (tab === "add") control.prepend(h("span", { "aria-hidden": "true", text: "+" }));
      control.dataset.tab = tab;
      phoneToolbar.append(control);
    }
    const finish = button(t.editor.finishMobile, () => ctx.stopEditing(), "button--ghost");
    finish.setAttribute("aria-label", t.editor.finishMobile);
    finish.replaceChildren(icon("check"));
    phoneToolbar.append(finish);
  }
  const orderedBlocks = stacked && blocks.every((block) => block.positionPhone)
    ? [...blocks].sort((a, b) => a.positionPhone.y - b.positionPhone.y || a.positionPhone.x - b.positionPhone.x)
    : blocks;
  for (const [index, block] of orderedBlocks.entries()) {
    const content = jedenBlok(editorCtx, block, blocks, columns, save,
      () => select(block.id),
      (roomId, showDevices = false, size = false) => {
        cardSection = size ? "size" : "content";
        if (showDevices) expandedRoomDevices = `${preset}/${block.id}/${roomId}`;
        select(block.id, roomId, "card", true);
      },
      selectedBlock?.preset === preset && selectedBlock.id === block.id);
    if (!content) continue;
    const element = ctx.editing ? content : h("div", {}, content);
    element.classList.add("dashboard-stage__card");
    const isStatus = block.type === "status";
    if (isStatus) element.classList.add("dashboard-stage__card--status");
    const label = block.title
      || (block.type === "entity" && block.entityRef && ctx.entityByRef(block.entityRef)?.name)
      || (block.type === "metric" && t.metrics[block.metric])
      || configuredCardTitle(block.type);
    const compact = kompaktniKarta(ctx, block, label);
    if (compact) {
      element.append(compact);
    } else if (!ctx.editing && !isStatus) {
      const summary = button(label, () => {
        const fullCard = jedenBlok(ctx, block, blocks, columns, save, null, null, false);
        if (fullCard) dialog(label, fullCard);
      }, "button--ghost dashboard-stage__summary");
      summary.dataset.label = label;
      summary.title = label;
      element.append(summary);
    }
    if (stacked && !ctx.editing && !isStatus && block.phoneSize === "compact") {
      element.classList.add(compact ? "dashboard-stage__card--controls" : "dashboard-stage__card--compact");
    }
    if (ctx.editing) {
      const edit = button(t.editor.editCard(label), () => {
        cardSection = "content";
        select(block.id, null, "card", true);
      },
        "button--ghost");
      if (mobileEditor) edit.prepend(icon("edit"));
      const toolbar = h("div", { class: "dashboard-stage__card-tools" }, edit);
      if (block.type === "entity" && block.entityRef) {
        const source = ctx.entityByRef(block.entityRef);
        if (source) {
          const info = button(t.editor.ellipsis, () => openControls(source, true), "button--ghost");
          info.title = t.editor.previewDetail;
          info.setAttribute("aria-label", t.editor.previewDetail);
          toolbar.append(info);
        }
      }
      element.prepend(toolbar);
      if (mobileEditor) {
        for (const [delta, action] of [[-1, t.editor.moveEarlier], [1, t.editor.moveLater]]) {
          const move = button(action, () => {
            const next = [...orderedBlocks];
            [next[index], next[index + delta]] = [next[index + delta], next[index]];
            return save(next, true);
          }, "button--ghost");
          move.disabled = !orderedBlocks[index + delta];
          toolbar.append(move);
        }
      } else {
        edit.setAttribute("aria-label", t.editor.editCard(label));
        edit.title = t.editor.editCard(label);
        edit.replaceChildren(icon("edit"));
      }
    }
    if (ctx.editing && !stacked) {
      const body = element.querySelector(".dashboard-block");
      if (body) {
        const frame = h("div", { class: "dashboard-stage__body" });
        body.replaceWith(frame);
        frame.append(body);
      }
      element.addEventListener("pointerdown", (event) => {
        if (event.target.closest("button, input, select, textarea, [data-resize], .auto-rooms__room")) return;
        moveFreeCard(event, block.id, element, stage, positions, () => select(block.id),
          () => save(blocks), syncSize);
      });
      for (const edge of ["nw", "n", "ne", "e", "se", "s", "sw", "w"]) {
        element.append(h("button", { class: `dashboard-stage__handle dashboard-stage__handle--${edge}`,
          type: "button", "data-resize": edge, "aria-label": `${t.editor.size}: ${block.title || t.blocks[block.type]}`,
          onpointerdown: (event) => resizeFreeCard(event, block.id, edge, element,
            stage, positions, () => {
              cardSection = "size";
              select(block.id);
            }, () => save(blocks), syncSize) }));
      }
    }
    if (stacked && block.type === "entity") {
      const applyPhone = (w, rows) => {
        element.classList.add("phone-entity");
        element.style.gridColumn = "span " + w;
        element.style.setProperty("--phone-rows", rows);
        element.classList.toggle("dashboard-stage__card--controls", rows === 1 || w === 1);
      };
      if (block.phoneRows) applyPhone(block.phoneColumns || 2, block.phoneRows);
      if (ctx.editing) {
        const grip = h("button", { class: "phone-grip", type: "button", "aria-label": t.editor.size });
        grip.addEventListener("pointerdown", event => {
          if (event.button !== 0 || !event.isPrimary) return;
          event.preventDefault();
          event.stopPropagation();
          const startW = block.phoneColumns || 2;
          const startH = block.phoneRows || (block.phoneSize === "compact" ? 1 : 2);
          const unit = parseFloat(getComputedStyle(stage).getPropertyValue("--sh-phone-unit")) || 128;
          let w = startW, rows = startH;
          grip.setPointerCapture(event.pointerId);
          grip.onpointermove = next => {
            if (next.pointerId !== event.pointerId) return;
            w = Math.min(2, Math.max(1, startW + Math.round(2 * (next.clientX - event.clientX) / stage.clientWidth)));
            rows = Math.min(15, Math.max(1, startH + Math.round((next.clientY - event.clientY) / unit)));
            applyPhone(w, rows);
            grip.textContent = w + " × " + rows;
          };
          const finish = next => {
            if (next.pointerId !== event.pointerId) return;
            grip.onpointermove = grip.onpointerup = grip.onpointercancel = grip.onlostpointercapture = null;
            grip.textContent = "";
            if (next.type === "pointerup" && (w !== startW || rows !== startH)) {
              save(blocks.map(item => item.id === block.id ? { ...item, phoneColumns: w, phoneRows: rows,
                phoneSize: rows === 1 || w === 1 ? "compact" : "full" } : item));
            } else if (block.phoneRows) applyPhone(startW, startH);
            else {
              element.classList.remove("phone-entity", "dashboard-stage__card--controls");
              element.style.gridColumn = "";
            }
          };
          grip.onpointerup = grip.onpointercancel = grip.onlostpointercapture = finish;
        });
        element.append(grip);
      }
    }
    elements.set(block.id, element);
    stage.append(element);
  }

  // U existujících dashboardů převeď starou mřížku bez zásahu do dat.
  let rowX = 0, rowY = 0, rowHeight = 0;
  const savedBottom = Math.max(0, ...blocks.map((block) => {
    const place = block[positionKey] || (device === "desktop" ? block.position : null);
    return place ? place.y + place.h + 20 : 0;
  }));
  rowY = savedBottom;
  for (const block of blocks) {
    const element = elements.get(block.id);
    if (!element) continue;
    let place = block[positionKey] || (device === "desktop" ? block.position : null);
    if (!place) {
      const w = device === "phone" ? 1000 : Math.min(1000, Math.max(200,
        Math.round((block.cols || 1) / columns * 1000 / 10) * 10));
      if (rowX && rowX + w > 1000) {
        rowX = 0; rowY += rowHeight + 20; rowHeight = 0;
      }
      element.style.width = `${w / 10}%`;
      const content = element.querySelector(".dashboard-block") || element;
      const h = Math.min(2000, Math.max(140, Math.ceil(content.scrollHeight / 10) * 10));
      place = { x: rowX, y: rowY, w, h };
      rowX += w;
      rowHeight = Math.max(rowHeight, h);
    }
    positions.set(block.id, place);
    applyFreePosition(element, place);
  }
  if (!stacked) releaseStageLayout = fitStageContent(stage, positions, elements);

  if (ctx.editing) {
    if (!elements.size) stage.append(h("p", { class: "dashboard-stage__empty",
      text: t.editor.emptyCanvasHint }));
    const current = selectedBlock?.preset === preset && elements.has(selectedBlock.id)
      ? selectedBlock : { id: blocks[0]?.id || null, roomId: null };
    select(current.id, current.roomId, blocks.length ? editorTab : "add");
  } else if (!elements.size) {
    stage.append(h("div", { class: "dashboard-stage__empty" },
      emptyState(blocks.length ? t.editor.noVisibleBlocks : t.editor.emptyBoard)));
  }

  function syncSize(place) {
    for (const input of panel.querySelectorAll("[data-dimension]")) {
      const key = input.dataset.dimension;
      input.value = key === "x" || key === "w" ? place[key] / 10 : place[key];
    }
  }
}

function fitStageContent(stage, positions, elements) {
  const layout = () => {
    if (stage.classList.contains("dashboard-stage--dragging")) return;
    const occupied = [];
    const stageWidth = stage.clientWidth;
    const ordered = [...positions].sort(([, a], [, b]) =>
      Number(Boolean(b.fixed)) - Number(Boolean(a.fixed)) || a.y - b.y || a.x - b.x);
    for (const [id, saved] of ordered) {
      const element = elements.get(id);
      if (!element) continue;
      const isStatus = element.classList.contains("dashboard-stage__card--status");
      // Starší volné plochy se stále přizpůsobují obsahu. Výslovně
      // zadaná velikost má přednost a plný obsah lze otevřít v dialogu.
      const minWidth = isStatus ? statusWidthFloor(stageWidth)
        : saved.fixed || !stageWidth ? 0 : Math.min(1000, Math.ceil(230000 / stageWidth));
      const w = Math.max(minWidth, saved.w);
      const place = { ...saved, w, x: Math.min(saved.x, 1000 - w) };
      element.style.width = `${w / 10}%`;
      element.style.height = "auto";
      element.classList.remove("dashboard-stage__card--compact", "dashboard-stage__card--preview",
        "dashboard-stage__card--controls");
      const content = element.querySelector(".dashboard-block");
      if (isStatus) fitStatusDimensions(element, place);
      if (saved.fixed && !isStatus) {
        const summary = element.querySelector(".dashboard-stage__summary");
        if (content) {
          const needsSpace = Math.max(content.offsetHeight, content.scrollHeight) > saved.h + 1
            || content.scrollWidth > content.clientWidth + 1;
          if (element.querySelector(".dashboard-stage__compact")) {
            element.classList.toggle("dashboard-stage__card--controls", needsSpace);
          } else if (summary) {
            const preview = needsSpace && element.clientWidth >= 200 && saved.h >= 145;
            element.classList.toggle("dashboard-stage__card--preview", preview);
            element.classList.toggle("dashboard-stage__card--compact", needsSpace && !preview);
            content.inert = needsSpace;
            summary.textContent = preview ? t.editor.openFullCard : summary.dataset.label;
            summary.setAttribute("aria-label", preview
              ? `${t.editor.openFullCard} · ${summary.dataset.label}` : summary.dataset.label);
          }
        }
      } else if (!saved.fixed) {
        place.h = Math.max(place.h, content?.offsetHeight || element.offsetHeight || 0);
      }
      for (const earlier of [...occupied].sort((a, b) => a.y - b.y)) {
        // Pokud starší uložená výška Stavu domu podstřelila čitelný obsah,
        // nezakryj karty, které původně začínaly pod ním.
        const allowShift = !saved.fixed
          || (earlier.contentOriginalBottom != null && saved.y >= earlier.contentOriginalBottom);
        if (allowShift && place.x < earlier.x + earlier.w && earlier.x < place.x + place.w
            && place.y < earlier.y + earlier.h + 16 && earlier.y < place.y + place.h + 16) {
          place.y = earlier.y + earlier.h + 16;
        }
      }
      if ((isStatus && place.h > saved.h) || (saved.fixed && place.y > saved.y)) {
        place.contentOriginalBottom = saved.y + saved.h;
      }
      occupied.push(place);
      applyFreePosition(element, place);
    }
    stage.style.minHeight = `${Math.max(180, ...occupied.map((place) => place.y + place.h + 28))}px`;
  };
  layout();
  if (typeof ResizeObserver !== "function" || typeof requestAnimationFrame !== "function") return;
  let frame;
  let observedWidth = stage.getBoundingClientRect().width;
  const observer = new ResizeObserver((entries) => {
    // Změna výšky plátna nesmí sama vyvolat další měření.
    const width = stage.getBoundingClientRect().width;
    const changed = width !== observedWidth || entries.some((entry) => entry.target !== stage);
    observedWidth = width;
    if (!changed || frame !== undefined) return;
    frame = requestAnimationFrame(() => { frame = undefined; layout(); });
  });
  observer.observe(stage);
  for (const element of elements.values()) {
    const body = element.querySelector(".dashboard-status-body") || element.querySelector(".dashboard-block");
    if (body) observer.observe(body);
  }
  return () => { observer.disconnect(); if (frame !== undefined) cancelAnimationFrame(frame); };
}

function applyFreePosition(element, place) {
  element.style.left = `${place.x / 10}%`;
  element.style.top = `${place.y}px`;
  element.style.width = `${place.w / 10}%`;
  element.style.height = `${place.h}px`;
  if (place.statusScale != null) element.style.setProperty("--status-scale", place.statusScale);
}

function displayedPlace(element, saved) {
  return {
    ...saved,
    x: Math.round(parseFloat(element.style.left) * 10),
    y: Math.min(10000, Math.round(parseFloat(element.style.top))),
    w: Math.round(parseFloat(element.style.width) * 10),
    h: Math.min(2000, Math.round(parseFloat(element.style.height))),
    statusScale: element.style.getPropertyValue("--status-scale") || undefined,
  };
}

function statusWidthFloor(stageWidth) {
  if (!stageWidth) return FREE_MIN_WIDTH;
  return Math.min(1000, Math.max(FREE_MIN_WIDTH, Math.ceil(STATUS_MIN_WIDTH_PX * 1000 / stageWidth)));
}

function fitStatusDimensions(element, place) {
  // Ve pevné výšce by měření panelu hlásilo nastavenou výšku, ne jeho obsah.
  // Po změření vrať inline rozměry i při pouhé kontrole formuláře.
  const originalWidth = element.style.width;
  const originalHeight = element.style.height;
  const originalScale = element.style.getPropertyValue("--status-scale");
  const width = element.parentElement.clientWidth * place.w / 1000;
  const scale = Math.max(STATUS_MIN_SCALE, Math.min(1, width / STATUS_REFERENCE_WIDTH,
    place.h / STATUS_REFERENCE_HEIGHT));
  element.style.width = `${place.w / 10}%`;
  element.style.height = "auto";
  element.style.setProperty("--status-scale", scale);
  const content = element.querySelector(".dashboard-block--type-status");
  const height = content.offsetHeight;
  element.style.width = originalWidth;
  element.style.height = originalHeight;
  element.style.setProperty("--status-scale", originalScale);
  place.h = Math.max(place.h, height);
  place.statusScale = scale;
}

function freePointer(event, id, element, positions, select, save, syncSize, move) {
  if (event.button !== 0) return;
  event.preventDefault();
  event.stopPropagation();
  select();
  const pointerId = event.pointerId;
  const stage = element.parentElement;
  const visual = displayedPlace(element, positions.get(id));
  let target = visual;
  stage.classList.add("dashboard-stage--dragging");
  function onMove(next) {
    if (next.pointerId !== pointerId) return;
    target = move(visual, next.clientX - event.clientX, next.clientY - event.clientY) || visual;
    applyFreePosition(element, target);
    if (element.querySelector(".dashboard-stage__compact")) {
      element.classList.toggle("dashboard-stage__card--controls", target.h < 190 || element.clientWidth < 220);
    }
    syncSize(target);
  }
  function stop() {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", end);
    window.removeEventListener("pointercancel", cancel);
    stage.classList.remove("dashboard-stage--dragging");
  }
  function end(next) {
    if (next.pointerId !== pointerId) return;
    stop();
    if (["x", "y", "w", "h"].every((key) => target[key] === visual[key])) return;
    positions.set(id, target);
    save();
  }
  function cancel(next) {
    if (next.pointerId !== pointerId) return;
    stop();
    applyFreePosition(element, visual);
    if (element.querySelector(".dashboard-stage__compact")) {
      element.classList.toggle("dashboard-stage__card--controls", visual.h < 190 || element.clientWidth < 220);
    }
    syncSize(visual);
  }
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", cancel);
}

function moveFreeCard(event, id, element, stage, positions, select, save, syncSize) {
  const width = stage.clientWidth || 1;
  freePointer(event, id, element, positions, select, save, syncSize, (start, dx, dy) => {
    if (Math.abs(dx) + Math.abs(dy) < 3) return;
    let x = Math.round((start.x + dx / width * 1000) / 10) * 10;
    let y = Math.round((start.y + dy) / 10) * 10;
    const nearX = Math.max(10, Math.round(12 / width * 1000));
    const gap = Math.round(20 / width * 1000);
    for (const [key, other] of positions) {
      if (key === id) continue;
      const xTargets = [other.x, other.x + other.w, other.x - start.w,
        other.x + other.w + gap];
      const yTargets = [other.y, other.y + other.h, other.y - start.h,
        other.y + other.h + 20];
      const snapX = xTargets.find((target) => Math.abs(x - target) <= nearX);
      const snapY = yTargets.find((target) => Math.abs(y - target) <= 12);
      if (snapX !== undefined) x = snapX;
      if (snapY !== undefined) y = snapY;
    }
    return { ...start, x: Math.max(0, Math.min(1000 - start.w, x)),
      y: Math.max(0, Math.min(10000, y)) };
  });
}

function resizeFreeCard(event, id, edge, element, stage, positions, select, save, syncSize) {
  const width = stage.clientWidth || 1;
  const isStatus = element.classList.contains("dashboard-stage__card--status");
  const minWidth = isStatus ? statusWidthFloor(width) : FREE_MIN_WIDTH;
  freePointer(event, id, element, positions, select, save, syncSize, (start, dx, dy) => {
    const changeX = Math.round(dx / width * 1000);
    const changeY = Math.round(dy);
    let { x, y, w, h } = start;
    if (!changeX && !changeY) return;
    if (edge.includes("e")) w = Math.max(minWidth, Math.min(1000 - x, w + changeX));
    if (edge.includes("s")) h = Math.max(FREE_MIN_HEIGHT, Math.min(2000, h + changeY));
    if (edge.includes("w")) {
      x = Math.max(0, Math.min(start.x + start.w - minWidth, start.x + changeX));
      w = start.w + start.x - x;
    }
    if (edge.includes("n")) {
      const bottom = start.y + start.h;
      y = Math.max(0, bottom - 2000,
        Math.min(10000, bottom - FREE_MIN_HEIGHT, start.y + changeY));
      h = start.h + start.y - y;
    }
    const next = { x, y, w, h, fixed: true };
    if (isStatus) {
      fitStatusDimensions(element, next);
      if (edge.includes("n")) next.y = Math.max(0, start.y + start.h - next.h);
    }
    return next;
  });
}

function renderStudioPanel(ctx, blocks, columns, id, roomId, tab, save, elements, positions, select,
                           mobileEditor) {
  const root = h("div", { class: "dashboard-studio" });
  const selected = blocks.find((item) => item.id === id);
  const tabs = mobileEditor
    ? [["card", t.editor.properties], ["theme", t.settings.theme]]
    : [["add", t.editor.addTab], ["card", t.editor.properties], ["layout", t.editor.layoutTab],
      ["views", t.editor.viewsTab], ["theme", t.settings.theme]];
  if (!mobileEditor || tab !== "add") root.append(h("nav", { class: "dashboard-studio__tabs" }, tabs.map(([key, label]) =>
    h("button", { class: key === tab ? "dashboard-studio__tab dashboard-studio__tab--active"
      : "dashboard-studio__tab", type: "button", text: label,
      onclick: () => select(id, roomId, key) }))));
  const content = h("div", { class: "dashboard-studio__content" });
  root.append(content);
  if (tab === "card") {
    if (selected?.type === "auto_rooms" && ctx.model.rooms?.length) {
      const selectRoom = selectInput([{ value: "", label: t.editor.properties },
        ...(ctx.model.rooms || []).filter((room) => room.entities?.length).map((room) => ({
          value: String(room.id || "unassigned"), label: room.name || t.rooms.unassigned,
        }))], roomId || "");
      selectRoom.addEventListener("change", () => select(id, selectRoom.value || null, "card"));
      content.append(field(t.editor.roomProperties, selectRoom));
    }
    content.append(h("nav", { class: "dashboard-studio__sections" }, [
      ["content", t.editor.contentTab], ["style", t.editor.styleTab],
      ["actions", t.editor.actionsTab], ["size", t.editor.sizeTab],
    ].map(([key, label]) => h("button", {
      class: "dashboard-studio__section" + (cardSection === key ? " dashboard-studio__section--active" : ""),
      type: "button", text: label,
      onclick: () => {
        cardSection = key;
        select(id, roomId, "card");
      },
    }))));
    const block = selected;
    if (cardSection !== "size" || roomId) content.append(renderBlockPanel(ctx, blocks, columns,
      block, save, elements.get(id), roomId, cardSection, () => {
        cardSection = "size";
        select(id, roomId, "card");
      }));
    if (mobileEditor && cardSection === "content" && ["entities", "room"].includes(block?.type)) {
      content.append(zarizeni(ctx, block, (next) => save(
        blocks.map((item) => item.id === block.id ? next : item))));
    }
    if (roomId && block?.type === "auto_rooms" && cardSection === "size") return root;
    if (cardSection === "size" && block && (mobileEditor || editorDevice === "phone")) {
      if (block.type === "status") {
        content.append(h("p", { class: "muted", text: t.editor.statusPhoneSize }));
        return root;
      }
      const input = selectInput([
        { value: "full", label: t.editor.phoneCardFull },
        { value: "compact", label: t.editor.phoneCardCompact },
      ], block.phoneSize || "full");
      input.addEventListener("change", () => save(blocks.map((item) => item.id === id
        ? { ...item, phoneSize: input.value } : item)));
      if (block.type === "entity") {
        const menu = (count, value) => selectInput(Array.from({ length: count }, (_, i) =>
          ({ value: String(i + 1), label: String(i + 1) })), String(value));
        const width = menu(2, block.phoneColumns || 2);
        const height = menu(15, block.phoneRows || (block.phoneSize === "compact" ? 1 : 2));
        const apply = () => save(blocks.map(item => item.id !== id ? item : {
          ...item, phoneColumns: Number(width.value), phoneRows: Number(height.value),
          phoneSize: width.value === "1" || height.value === "1" ? "compact" : "full",
        }));
        width.onchange = height.onchange = apply;
        content.append(field(t.editor.gridWidth, width), field(t.editor.gridHeight, height));
      } else content.append(field(t.editor.phoneCardSize, input));
    } else if (cardSection === "size" && block) {
      const element = elements.get(id);
      if (element) {
        const place = displayedPlace(element, positions.get(id));
        const error = h("p", { role: "alert", hidden: true });
        const isStatus = block.type === "status";
        const minWidth = isStatus ? statusWidthFloor(element.parentElement.clientWidth) : FREE_MIN_WIDTH;
        const specs = [
          ["w", t.editor.positionWPercent, minWidth / 10, 100, 10],
          ["h", t.editor.positionH, FREE_MIN_HEIGHT, 2000, 1],
          ["x", t.editor.positionXPercent, 0, (1000 - minWidth) / 10, 10],
          ["y", t.editor.positionY, 0, 10000, 1],
        ];
        const inputs = specs.map(([key, label, min, max, scale]) => {
          const input = h("input", { class: "input", type: "number",
            min, max, step: 1 / scale, required: true, value: place[key] / scale,
            "data-dimension": key });
          return { key, scale, input, field: field(label, input) };
        });
        const apply = h("button", { class: "button", type: "submit", text: t.editor.applySize });
        const form = h("form", { class: "dashboard-studio__dimensions", onsubmit: async (event) => {
          event.preventDefault();
          if (apply.disabled) return;
          const next = { fixed: true };
          for (const { key, scale, input } of inputs) next[key] = Math.round(input.valueAsNumber * scale);
          error.hidden = next.x + next.w <= 1000;
          if (!error.hidden) return;
          if (isStatus) fitStatusDimensions(element, next);
          apply.disabled = true;
          positions.set(id, next);
          applyFreePosition(element, next);
          try { await save(blocks); } finally { apply.disabled = false; }
        } }, [h("div", { class: "dashboard-studio__dimension-fields" }, inputs.map((spec) => spec.field)),
          apply, error]);
        error.textContent = t.editor.sizeOutside;
        content.append(form);
        if (isStatus) content.append(h("p", { class: "muted", text: t.editor.statusSizeHint }));
      }
    }
  } else if (tab === "add") {
    const used = new Set(blocks.map((block) => block.type));
    const add = async (block) => {
      const bottom = Math.max(0, ...[...positions.values()].map((p) => p.y + p.h));
      const configured = CONFIGURABLE_CARDS.has(block.type);
      const width = block.cols ? Math.round(1000 * block.cols / columns) : 400;
      const height = block.type === "playing" ? 380 : configured
        ? Math.max(220, 105 + Math.ceil((block.entities?.length || 0) / 2) * 130) : 220;
      const onPhone = mobileEditor || editorDevice === "phone";
      positions.set(block.id, { x: 0, y: Math.min(10000, bottom + 20),
        w: onPhone ? 1000 : width, h: height });
      for (const [key, device] of [
        ["position", "tablet"], ["positionPhone", "phone"], ["positionDesktop", "desktop"],
      ]) {
        if ((mobileEditor ? "phone" : editorDevice) === device || !blocks.length) continue;
        const places = blocks.map((item) => item[key] || (device === "desktop" ? item.position : null));
        if (!places.every(Boolean)) continue;
        const lowest = Math.max(...places.map((place) => place.y + place.h));
        block[key] = { x: 0, y: Math.min(10000, lowest + 20), w: device === "phone" ? 1000 : width, h: height };
      }
      selectedBlock = { preset: ctx.model.preset || "overview", id: block.id };
      editorTab = mobileEditor ? "list" : "card";
      await save([...blocks, block]);
    };
    const showCatalog = (initialQuery = "", focus = false) => {
      const title = h("h2", { tabindex: -1, text: t.editor.addCard });
      const search = h("input", { class: "input", type: "search",
        "aria-label": t.editor.searchCards, placeholder: t.editor.searchCards, value: initialQuery });
      const choices = h("div", { class: "dashboard-studio__choices" });
      const norm = (value) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
      const choose = (type) => {
        const block = novyBlok(type);
        const back = () => showCatalog(search.value, true);
        if (!CONFIGURABLE_CARDS.has(type) && !mobileEditor) return add(block);
        if (CONFIGURABLE_CARDS.has(type)) {
          content.replaceChildren(cardSetup(ctx, block, {
            commit: add, back, columns, creating: true, mobile: mobileEditor,
            preview: type === "irrigation" ? (draft) => zalivka(ctx, draft, false) : null,
          }));
        } else {
          const confirm = button(t.cardSetup.add, async () => {
            confirm.disabled = true;
            try { await add(block); } finally { confirm.disabled = false; }
          });
          content.replaceChildren(h("div", { class: "dashboard-card-setup" }, [
            h("h2", { text: configuredCardTitle(type) }),
            h("p", { text: t.blocksHint[type] }),
            h("div", { class: "dashboard-card-setup__actions" }, [
              confirm, button(t.cardSetup.back, back, "button--ghost"),
            ]),
          ]));
        }
        const heading = content.querySelector("h2");
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
        heading.scrollIntoView?.({ block: "nearest" });
      };
      const renderType = (type) => h("button", { class: "dashboard-studio__type",
        dataset: { type },
        type: "button", onclick: () => choose(type) },
      [icon(BLOKY[type].glyf), h("span", { class: "dashboard-studio__type-copy" }, [
        h("strong", { text: configuredCardTitle(type) }),
        h("small", { text: t.blocksHint[type] || "" }),
      ]), mobileEditor && h("span", { class: "dashboard-studio__type-chevron", "aria-hidden": "true", text: "›" })]);
      const update = () => {
        const query = norm(search.value.trim());
        const matching = NABIDKA.filter((type) => !(JEDNOU.has(type) && used.has(type))
          && norm(`${configuredCardTitle(type)} ${t.blocksHint[type] || ""}`).includes(query));
        if (!matching.length) choices.replaceChildren(emptyState(t.editor.noMatchingCards));
        else if (!mobileEditor || query) choices.replaceChildren(...matching.map(renderType));
        else choices.replaceChildren(...CARD_GROUPS.map(([group, types]) => {
          const cards = types.filter((type) => matching.includes(type)).map(renderType);
          return cards.length ? h("section", { class: "dashboard-studio__category" }, [
            h("h3", { text: t.editor.cardGroups[group] }), ...cards,
          ]) : null;
        }).filter(Boolean));
      };
      search.addEventListener("input", update);
      if (mobileEditor) content.replaceChildren(title, search, choices);
      else content.replaceChildren(h("p", { class: "muted", text: t.editor.addBlockHint }),
        field(t.editor.searchCards, search), choices);
      update();
      if (focus) (mobileEditor ? title : search).focus();
    };
    showCatalog();
  } else if (tab === "layout") {
    content.append(h("div", { class: "segmented" }, [
      ["tablet", t.editor.deviceTablet],
      ["phone", t.editor.devicePhone],
      ["desktop", t.editor.deviceDesktop],
    ].map(([key, label]) => h("button", {
      class: "segmented__item" + (editorDevice === key ? " segmented__item--active" : ""),
      type: "button", text: label, "aria-pressed": String(editorDevice === key),
      onclick: () => { editorDevice = key; ctx.refresh(); },
    }))));
    content.append(h("p", { class: "muted", text: t.editor.freeLayoutHint }));
    content.append(h("p", { class: "muted", text: t.editor.deviceLayoutHint }));
  } else if (tab === "views") {
    for (const board of ctx.model.dashboards || []) {
      content.append(button(board.name, async () => {
        await api.setPreset(board.id);
        if (mobileEditor) editorTab = "list";
        await ctx.refresh();
      }, "button--ghost dashboard-studio__add"));
    }
    const name = textInput("", t.dashboardManager.name);
    const template = selectInput([
      { value: "blank", label: t.dashboardManager.blank },
      { value: "overview", label: t.dashboardManager.overview },
      ...["pudorys", "tuya", "home", "prehled"].map((key) => ({
        value: key, label: t.presets[key].name,
      })),
    ], "blank");
    content.append(field(t.dashboardManager.name, name));
    content.append(field(t.dashboardManager.template, template));
    content.append(button(t.dashboardManager.create, async () => {
      const title = name.value.trim();
      if (!title) { toast(t.dashboardManager.name, true); return; }
      await api.dashboardCatalog({ action: "create", name: title, template: template.value });
      editorTab = "add";
      await ctx.refresh();
    }));
  } else {
    content.append(h("p", { class: "muted", text: t.settings.themeHint }));
    for (const theme of MOTIVY) {
      content.append(button(t.settings.themes[theme], () => {
        nastavitMotiv(theme);
        select(id, roomId, "theme");
      }, theme === zvolenyMotiv() ? "dashboard-studio__add" :
        "button--ghost dashboard-studio__add"));
    }
  }
  if (tab === "card" || tab === "layout") {
    const library = knihovnaProPanel(ctx, blocks, selected, save, roomId);
    if (library) root.append(library);
  }
  return root;
}

function knihovnaProPanel(ctx, blocks, block, save, roomId = null) {
  if (!block) return null;
  if (block.type === "auto_rooms" && roomId) {
    const room = (ctx.model.rooms || []).find((item) =>
      String(item.id || "unassigned") === roomId);
    if (!room) return null;
    const saved = block.roomLayouts?.[roomId] || {};
    const refs = (room.entities || []).map((entity) => ctx.entityRef(entity));
    const visible = visibleRoomRefs(room, saved, ctx.entityRef);
    const roomCtx = { ...ctx, model: { ...ctx.model, scenes: [] },
      allEntities: () => room.entities || [] };
    return h("div", { class: "dashboard-studio__library" },
      knihovnaBloku(roomCtx, { entities: visible }, (next) =>
        save(blocks.map((item) => item.id === block.id ? { ...block,
          roomLayouts: { ...block.roomLayouts, [roomId]: {
            ...saved, entities: next.entities,
            excluded: refs.filter((ref) => !next.entities.includes(ref)),
          } },
        } : item))));
  }
  if (!["entities", "room"].includes(block.type)) return null;
  return h("div", { class: "dashboard-studio__library" },
    knihovnaBloku(ctx, block, (next) => save(blocks.map((item) =>
      item.id === block.id ? next : item))));
}

/* Přepínač počtu sloupců. Na telefonu je vždy jeden, tohle platí od
   šířky tabletu. */
function listaSloupcu(sloupce, onZmena) {
  return h("section", { class: "editbar editbar--tichy" }, [
    h("div", { class: "editbar__text" }, [
      h("span", { class: "editbar__title", text: t.editor.columns }),
      h("span", { class: "editbar__hint", text: t.editor.columnsHint }),
    ]),
    h(
      "div",
      { class: "segmented" },
      [1, 2, 3, 4].map((n) =>
        h("button", {
          class: "segmented__item" + (n === sloupce ? " segmented__item--active" : ""),
          type: "button",
          text: String(n),
          "aria-pressed": String(n === sloupce),
          onclick: () => n !== sloupce && onZmena(n),
        }),
      ),
    ),
  ]);
}

function jedenBlok(ctx, blok, bloky, sloupce, ulozit, onSelect, onSelectRoom, selected) {
  const definice = BLOKY[blok.type];
  if (!definice) return null;

  const sirka = Math.min(sloupce, Math.max(1, blok.cols || 1));
  const nahradit = (novy) => ulozit(bloky.map((b) => (b.id === blok.id ? novy : b)));

  let obsah = null;
  try {
    obsah = definice.render(ctx, blok, nahradit, onSelectRoom);
  } catch (error) {
    console.error("[Smarthome4u] Blok se nevykreslil:", blok.type, error);
    obsah = ctx.editing ? emptyState(t.editor.blockFailed) : null;
  }

  // Mimo úpravy nemá smysl ukazovat prázdný rámeček.
  if (!obsah && !ctx.editing) return null;

  if (obsah) {
    const tone = ["mint", "blue", "violet", "amber", "rose"].includes(blok.color)
      ? blok.color : "default";
    obsah.classList.add("dashboard-block", "dashboard-block--" + tone,
      "dashboard-block--" + (blok.height || "normal"),
      "dashboard-block--type-" + blok.type);
    if (ctx.editing && !["entities", "room", "auto_rooms"].includes(blok.type)) {
      obsah.inert = true;
    }
    if (Number.isInteger(blok.minHeight)) obsah.style.minHeight = `${blok.minHeight}px`;
    if (Number.isInteger(blok.fontSize)) {
      obsah.classList.add("dashboard-block--text-custom");
      obsah.style.setProperty("--block-font-size", `${blok.fontSize}px`);
    }
    const title = obsah.querySelector(".panel__title");
    if (title && blok.title) title.textContent = blok.title;
    const glyph = obsah.querySelector(".panel__glyph");
    if (glyph && blok.icon) glyph.replaceChildren(icon(blok.icon));
  }

  if (!ctx.editing) {
    if (blok.type !== "entity" && Object.keys(blok.backgroundActions || {}).length) {
      bindTileActions(obsah, () => null, blok.backgroundActions);
      obsah.classList.add("dashboard-block--interactive");
      obsah.tabIndex = 0;
      obsah.addEventListener("keydown", event => {
        if (event.target === obsah && event.key === "Enter") obsah.click();
      });
    }
    obsah.style.setProperty("--sirka", String(sirka));
    obsah.classList.add("plocha__blok");
    return obsah;
  }

  const obal = h("div", {
    class: "blok plocha__blok" + (selected ? " blok--vybrany" : ""),
    onclick: (event) => {
      if (!event.target.closest("button, input, select, textarea")) onSelect();
    },
  }, [
    h("div", { class: "blok__lista" }, [
      h("button", {
        class: "dnd__uchyt", type: "button", "data-dnd-handle": "",
        "aria-label": `${t.editor.drag}: ${blok.title || t.blocks[blok.type]}`,
        text: "⠿",
      }),
      h("button", {
        class: "blok__jmeno",
        type: "button",
        text: blok.title || t.blocks[blok.type],
        title: t.editor.blockAppearance,
        onclick: onSelect,
      }),
      h("button", {
        class: "blok__akce",
        type: "button",
        text: t.editor.width(sirka, sloupce),
        title: t.editor.widthHint,
        // Cyklí 1 → 2 → … → sloupce → 1.
        onclick: () => nahradit({ ...blok, cols: (sirka % sloupce) + 1 }),
      }),
      h("button", {
        class: "blok__akce blok__akce--danger",
        type: "button",
        text: "✕",
        "aria-label": t.editor.removeBlock,
        onclick: () => ulozit(bloky.filter((b) => b.id !== blok.id)),
      }),
    ]),
    obsah || emptyState(t.editor.blockEmpty),
    h("button", {
      class: "blok__akce blok__resize", type: "button", text: "↘",
      "aria-label": `${t.editor.size}: ${blok.title || t.blocks[blok.type]}`,
      title: t.editor.snapHint,
      onpointerdown: (event) => {
        onSelect();
        resizeBlock(event, blok, sloupce, obal, nahradit);
      },
    }),
  ]);

  obal.style.setProperty("--sirka", String(sirka));
  obal.setAttribute(ATRIBUT_KLICE, blok.id);
  return obal;
}

function renderBlockPanel(ctx, blocks, columns, block, save, preview, roomId,
                          section = "all", openSize) {
  const panel = h("div", { class: "dashboard-editor__fields" });
  panel.append(h("h2", { text: roomId ? t.editor.roomProperties : t.editor.properties }));
  if (!block) {
    panel.append(emptyState(t.editor.chooseBlock));
    return panel;
  }
  if (roomId && block.type === "auto_rooms") {
    const room = (ctx.model.rooms || []).find((item) => String(item.id || "unassigned") === roomId);
    if (room) {
      let layout = { ...(block.roomLayouts?.[roomId] || {}) };
      const updateRoom = (patch) => {
        layout = { ...layout, ...patch };
        save(blocks.map((item) => item.id === block.id ? { ...block,
          roomLayouts: { ...block.roomLayouts, [roomId]: layout } } : item));
      };
      if (section === "size") {
        const target = [...(preview?.querySelectorAll(".auto-rooms__room") || [])]
          .find(node => node.getAttribute(ATRIBUT_KLICE) === roomId);
        panel.replaceChildren(roomSizeForm(block, room, layout, updateRoom, target));
        return panel;
      }
      const name = textInput(layout.title || "", room.name || t.rooms.unassigned);
      name.maxLength = 60;
      name.addEventListener("change", () => updateRoom({ title: name.value.trim() }));
      panel.append(field(t.editor.label, name));
      if (openSize) panel.append(button(t.editor.roomSize(layout.title || room.name || t.rooms.unassigned),
        openSize, "button--ghost"));
      const font = h("input", { type: "range", min: 12, max: 48, step: 1,
        value: layout.fontSize || 20 });
      const value = h("output", { text: `${layout.fontSize || 20} px` });
      font.addEventListener("input", () => {
        value.textContent = `${font.value} px`;
        const target = [...(preview?.querySelectorAll(".auto-rooms__room") || [])]
          .find((item) => item.getAttribute(ATRIBUT_KLICE) === roomId);
        target?.style.setProperty("--block-font-size", `${font.value}px`);
        target?.classList.add("auto-rooms__room--text-custom");
      });
      font.addEventListener("change", () => updateRoom({ fontSize: Number(font.value) }));
      panel.append(h("div", { class: "dashboard-editor__range" },
        [field(t.editor.fontSize, font), value]));
      const key = `${ctx.model.preset || "overview"}/${block.id}/${roomId}`;
      const devices = h("details", { class: "dashboard-studio__room-devices",
        open: expandedRoomDevices === key },
      h("summary", { text: t.editor.roomDevices }));
      const renderDevices = () => {
        if (devices.children.length > 1) return;
        const entities = room.entities || [];
        const refs = entities.map((entity) => ctx.entityRef(entity));
        const current = { id: `auto-${roomId}`, type: "entities",
          entities: visibleRoomRefs(room, layout, ctx.entityRef),
          sizes: layout.sizes || {}, tileStyles: layout.tileStyles || {} };
        devices.append(mrizkaZarizeni({ ...ctx, model: { ...ctx.model, scenes: [] },
          allEntities: () => entities }, current, (next) => updateRoom({
          entities: next.entities,
          excluded: refs.filter((ref) => !next.entities.includes(ref)),
          sizes: next.sizes,
          tileStyles: next.tileStyles,
        })));
      };
      if (devices.open) renderDevices();
      devices.addEventListener("toggle", () => {
        if (devices.open) {
          expandedRoomDevices = key;
          renderDevices();
        } else if (expandedRoomDevices === key) expandedRoomDevices = null;
      });
      panel.append(devices);
      return panel;
    }
  }
  panel.append(h("p", { class: "muted", text: t.blocksHint[block.type] || "" }));
  let draft = { ...block };
  const update = (patch) => {
    draft = { ...draft, ...patch };
    save(blocks.map((item) => item.id === block.id ? draft : item));
  };
  const select = (choices, current, key, label) => {
    const input = selectInput(choices, current);
    input.addEventListener("change", () => update({ [key]: input.value }));
    return field(label, input);
  };
  const fields = {
    title: () => {
      const input = textInput(block.title || "", t.blocks[block.type]);
      input.maxLength = 60;
      input.addEventListener("change", () => update({ title: input.value.trim() }));
      return field(t.editor.label, input);
    },
    subtitle: () => {
      const input = textInput(block.subtitle || "", t.editor.subtitle);
      input.maxLength = 120;
      input.addEventListener("change", () => update({ subtitle: input.value.trim() }));
      return field(t.editor.subtitle, input);
    },
    icon: () => iconPicker(block.icon, icon => update({ icon })).element,
    color: () => select(COLORS.map((value) => ({ value, label: t.editor.colors[value] })),
      block.color || "default", "color", t.editor.color),
    height: () => select([
      { value: "compact", label: t.editor.heightCompact },
      { value: "normal", label: t.editor.heightNormal },
      { value: "large", label: t.editor.heightLarge },
    ], block.height || "normal", "height", t.editor.blockHeight),
    cols: () => {
      const input = selectInput(Array.from({ length: columns }, (_, index) => ({
        value: String(index + 1), label: t.editor.width(index + 1, columns),
      })), String(Math.min(columns, Math.max(1, block.cols || 1))));
      input.addEventListener("change", () => update({ cols: Number(input.value) }));
      return field(t.editor.columns, input);
    },
    metric: () => select(Object.keys(t.metrics).map((value) => ({
      value, label: t.metrics[value],
    })), block.metric || "lightsOn", "metric", t.editor.metricSource),
    entityRef: () => {
      const active = block.entityRef && ctx.entityByRef(block.entityRef);
      return h("div", { class: "device-source" }, [
        h("strong", { text: active?.name || t.editor.chooseEntity }),
        devicePicker(ctx, { entities: entityChoices(ctx, "entity"), filtr: () => true,
          vybrane: block.entityRef, onVyber: entityRef => update({ entityRef }) }),
        select([{ value: "", label: t.floorplan.actionModes.none },
          ...ctx.allEntities().filter(e => ctx.entityRef(e) !== block.entityRef).map(e => ({
            value: ctx.entityRef(e), label: e.name + " · " + e.id,
          }))], block.extraRef || "", "extraRef", t.editor.extraEntity),
      ]);
    },
    mediaRef: () => {
      const players = ctx.allEntities().filter((entity) =>
        entity.capability?.kind === "media_player");
      const choices = [{ value: "", label: t.editor.mediaAutomatic },
        ...players.map((entity) => ({ value: ctx.entityRef(entity),
          label: `${entity.name} · ${entity.id}` }))];
      if (block.mediaRef && !choices.some((item) => item.value === block.mediaRef)) {
        choices.push({ value: block.mediaRef, label: t.panel.playerMissing });
      }
      return select(choices, block.mediaRef || "", "mediaRef", t.editor.mediaSource);
    },
    roomView: () => select([
      { value: "grid", label: t.editor.roomViews.grid },
      { value: "sidebar", label: t.editor.roomViews.sidebar },
      { value: "list", label: t.editor.roomViews.list },
      { value: "focus", label: t.editor.roomViews.focus },
    ], block.roomView || "grid", "roomView", t.editor.roomView),
  };
  const keys = BLOKY[block.type]?.fields || [];
  const sections = { content: ["title", "subtitle", "metric", "entityRef", "mediaRef", "roomView"],
    style: ["icon", "color"], size: ["height", "cols"] };
  for (const key of keys) {
    if (section === "all" || (sections[section] || []).includes(key)) {
      panel.append(fields[key]());
    }
  }
  if (section === "actions") {
    if (block.type === "entity") {
      const entity = block.entityRef && ctx.entityByRef(block.entityRef);
      if (entity) panel.append(gestureFields(entity, draft, update).fields);
      else panel.append(h("p", { class: "muted", text: t.editor.chooseEntity }));
    } else if (block.type === "playing") {
      panel.append(select([
        { value: "details", label: t.editor.actionDetails },
        { value: "play_pause", label: t.editor.actionPlayPause },
      ], block.tapAction || "details", "tapAction", t.editor.singleTap));
    }
    if (block.type !== "entity") {
      panel.append(h("p", { class: "muted", text: t.editor.backgroundHint }));
      panel.append(gestureFields(null, draft.backgroundActions || {}, patch =>
        update({ backgroundActions: { ...draft.backgroundActions, ...patch } })).fields);
    }
  }
  if (section === "content" || section === "all") {
    if (block.type === "entities" || block.type === "room") {
      panel.append(h("p", { class: "muted", text: t.editor.contentOnCanvas }));
    }
    if (block.type === "scenes" || block.type === "irrigation") {
      const options = h("div");
      const open = button(t.cardSetup.configure, () => {
        options.replaceChildren(cardSetup(ctx, draft, {
          columns, commit: (next) => update(next),
          back: () => { options.replaceChildren(); open.hidden = false; open.focus(); },
          preview: block.type === "irrigation" ? (next) => zalivka(ctx, next, false) : null,
        }));
        open.hidden = true;
        options.querySelector("input")?.focus();
      }, "button--ghost");
      panel.append(open, options);
    }
  }
  if (section === "content") {
    panel.append(h("div", { class: "stack" }, [
      button(t.editor.duplicate, () => {
        const copy = { ...structuredClone(block),
          id: `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` };
        selectedBlock = { preset: ctx.model.preset || "overview", id: copy.id };
        const index = blocks.findIndex((item) => item.id === block.id);
        save([...blocks.slice(0, index + 1), copy, ...blocks.slice(index + 1)]);
      }, "button--ghost"),
      button(t.editor.removeBlock, () => save(blocks.filter((item) => item.id !== block.id)),
        "button--ghost"),
    ]));
    return panel;
  }
  if (section === "actions") return panel;
  if (section === "style" || section === "all") {
  const size = h("input", { type: "range", min: 12, max: 72, step: 1,
    value: block.fontSize || 20 });
  const sizeValue = h("output", { text: `${block.fontSize || 20} px` });
  size.addEventListener("input", () => {
    sizeValue.textContent = `${size.value} px`;
    const content = preview?.querySelector(".dashboard-block");
    content?.classList.add("dashboard-block--text-custom");
    content?.style.setProperty("--block-font-size", `${size.value}px`);
  });
  size.addEventListener("change", () => update({ fontSize: Number(size.value) }));
  panel.append(h("div", { class: "dashboard-editor__range" },
    [field(t.editor.fontSize, size), sizeValue]));
  }
  if (section === "style" || section === "size") return panel;
  const minHeight = h("input", { type: "range", min: 120, max: 900, step: 10,
    value: block.minHeight || 120 });
  const heightValue = h("output", { text: `${block.minHeight || 120} px` });
  minHeight.addEventListener("input", () => {
    heightValue.textContent = `${minHeight.value} px`;
    const content = preview?.querySelector(".dashboard-block");
    if (content) content.style.minHeight = `${minHeight.value}px`;
  });
  minHeight.addEventListener("change", () => update({ minHeight: Number(minHeight.value) }));
  panel.append(h("div", { class: "dashboard-editor__range" },
    [field(t.editor.pixelHeight, minHeight), heightValue]));
  panel.append(h("div", { class: "stack" }, [
    button(t.editor.duplicate, () => {
      const copy = { ...structuredClone(block),
        id: `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` };
      selectedBlock = { preset: ctx.model.preset || "overview", id: copy.id };
      const index = blocks.findIndex((item) => item.id === block.id);
      save([...blocks.slice(0, index + 1), copy, ...blocks.slice(index + 1)]);
    }, "button--ghost"),
    button(t.editor.removeBlock, () => save(blocks.filter((item) => item.id !== block.id)),
      "button--ghost"),
  ]));
  return panel;
}

function resizeBlock(event, block, columns, element, save) {
  if (event.button !== 0) return;
  event.preventDefault();
  event.stopPropagation();
  const handle = event.currentTarget;
  const pointerId = event.pointerId;
  handle.setPointerCapture?.(pointerId);
  const initialColumns = Math.min(columns, Math.max(1, block.cols || 1));
  const content = element.querySelector(".dashboard-block");
  const initialHeight = block.minHeight || Math.round(content?.getBoundingClientRect().height || 120);
  const bounds = element.parentElement.getBoundingClientRect();
  const gap = parseFloat(getComputedStyle(element.parentElement).columnGap) || 0;
  const unit = (bounds.width + gap) / columns;
  let nextColumns = initialColumns;
  let nextHeight = initialHeight;
  function move(next) {
    if (next.pointerId !== pointerId) return;
    nextColumns = window.matchMedia("(min-width: 900px)").matches
      ? Math.min(columns, Math.max(1,
        initialColumns + Math.round((next.clientX - event.clientX) / unit)))
      : initialColumns;
    nextHeight = Math.min(900, Math.max(120,
      Math.round((initialHeight + next.clientY - event.clientY) / 10) * 10));
    element.style.setProperty("--sirka", String(nextColumns));
    if (content) content.style.minHeight = `${nextHeight}px`;
  }
  function end(next) {
    if (next.pointerId !== pointerId) return;
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", end);
    window.removeEventListener("pointercancel", cancel);
    if (nextColumns !== initialColumns || nextHeight !== initialHeight) {
      save({ ...block, cols: nextColumns, minHeight: nextHeight });
    }
  }
  function cancel(next) {
    if (next.pointerId !== pointerId) return;
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", end);
    window.removeEventListener("pointercancel", cancel);
    element.style.setProperty("--sirka", String(initialColumns));
    if (content) content.style.minHeight = block.minHeight ? `${block.minHeight}px` : "";
  }
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", cancel);
}

function pridatBlok(ctx, bloky, ulozit) {
  return h(
    "button",
    {
      class: "blok blok--pridat plocha__blok",
      type: "button",
      onclick: () => nabidnoutBloky(ctx, bloky, ulozit),
    },
    [
      h("span", { class: "card__plus", text: "+" }),
      h("span", { class: "card__name", text: t.editor.addBlock }),
    ],
  );
}

function nabidnoutBloky(ctx, bloky, ulozit) {
  const pouzite = new Set(bloky.map((b) => b.type));
  const seznam = h("div", { class: "stack" });

  for (const typ of NABIDKA) {
    if (JEDNOU.has(typ) && pouzite.has(typ)) continue;

    seznam.append(
      h(
        "button",
        {
          class: "tile tile--volba",
          type: "button",
          onclick: () => {
            closeDialog();
            const block = novyBlok(typ);
            if (!CONFIGURABLE_CARDS.has(typ)) return ulozit([...bloky, block]);
            dialog(t.editor.addCard, cardSetup(ctx, block, {
              creating: true, columns: ctx.model.board?.columns || 4,
              back: () => { closeDialog(); nabidnoutBloky(ctx, bloky, ulozit); },
              commit: draft => { closeDialog(); return ulozit([...bloky, draft]); },
              preview: typ === "irrigation" ? draft => zalivka(ctx, draft, false) : null,
            }));
          },
        },
        [
          h("span", { class: "tile__glyph" }, icon(BLOKY[typ].glyf)),
          h("span", { class: "tile__body" }, [
            h("span", { class: "tile__name", text: t.blocks[typ] }),
            h("span", { class: "tile__state", text: t.blocksHint[typ] || "" }),
          ]),
        ],
      ),
    );
  }

  if (!seznam.children.length) {
    seznam.append(emptyState(t.editor.allBlocksUsed));
  }

  dialog(t.editor.addBlock, seznam);
}

function novyBlok(typ) {
  const blok = { id: `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, type: typ };
  if (typ === "entities" || typ === "room") {
    blok.title = t.blocks[typ];
    blok.entities = [];
  }
  if (typ === "metric") {
    blok.metric = "lightsOn";
  }
  return blok;
}

function jednaEntita(ctx, block) {
  const entity = block.entityRef && ctx.entityByRef(block.entityRef);
  if (!entity) return ramec(block.title || t.blocks.entity, "devices",
    emptyState(block.entityRef ? t.favorites.unavailableInBlock : t.editor.chooseEntity));
  const tile = card(entity, { size: "xl", editing: ctx.editing, gestures: block,
    appearance: { label: block.title || entity.name, icon: block.icon, color: block.color } });
  if (ctx.editing) for (const control of tile.querySelectorAll("button, input, select")) {
    control.disabled = true;
  }
  const extra = block.extraRef && ctx.entityByRef(block.extraRef);
  if (extra) {
    const line = h("small", { class: "muted supplementary" });
    const refresh = next => { line.textContent = next.name + " · " + describeState(next).text; };
    refresh(extra);
    if (!ctx.editing) watch(extra.id, refresh);
    tile.append(line);
  }
  return ramec(block.title || entity.name, "devices",
    h("div", { class: "cards" }, [tile]));
}

function kompaktniKarta(ctx, block, label) {
  if (block.type !== "entity") return null;
  const entity = block.entityRef && ctx.entityByRef(block.entityRef);
  if (!entity) return null;

  let current = entity;
  const detail = h("button", { class: "button button--ghost dashboard-compact__narrow",
    type: "button", title: label, disabled: ctx.editing,
    "aria-label": `${label} · ${t.control.deviceControls}`,
  }, block.icon ? icon(block.icon) : iconFor(entity));
  if (!ctx.editing) bindTileActions(detail, () => current, block);
  if (!ctx.editing) watch(entity.id, (next) => { current = next; });
  const tile = card(entity, { size: "s", editing: ctx.editing, gestures: block,
    detailLabel: t.control.deviceControls,
    appearance: { label, icon: block.icon, color: block.color } });
  return h("div", { class: "dashboard-stage__compact dashboard-compact--entity" },
    [h("div", { class: "dashboard-compact__tile" }, tile), detail]);
}

export async function finishDashboardWrites() {
  await saveQueue;
}

async function ulozitSestavu(ctx, sestava) {
  const revision = ++saveRevision;
  const selection = selectedBlock;
  const tab = editorTab;
  const preset = ctx.model.preset || "overview";
  const task = saveQueue.catch(() => {}).then(async () => {
    await api.saveDashboard(preset, sestava.columns, sestava.blocks);
    if (revision === saveRevision) {
      toast(t.notice.saved);
      await ctx.refresh({ stillCurrent: () => revision === saveRevision
        && selectedBlock === selection && editorTab === tab });
    }
  }).catch((error) => toast(error.message, true));
  saveQueue = task;
  await task;
}

/* ------------------------------------------------------------------ */
/* Společné                                                            */
/* ------------------------------------------------------------------ */

function ramec(nadpis, glyf, obsah, trida) {
  if (!obsah) return null;
  return h("section", { class: ("panel " + (trida || "")).trim() }, [
    h("div", { class: "panel__head" }, [
      h("span", { class: "panel__glyph" }, icon(glyf)),
      h("h2", { class: "panel__title", text: nadpis }),
    ]),
    obsah,
  ]);
}

function mrizkaKaret(entities, ctx, blok, ulozit) {
  if (!entities || !entities.length) return null;
  if (ctx?.editing && blok && ulozit) {
    const vyber = { ...blok, entities: entities.map((e) => ctx.entityRef(e)) };
    return h("div", { class: "stack" }, [
      h("p", { class: "muted", text: t.editor.automaticTilesHint }),
      mrizkaZarizeni(ctx, vyber, (zmena) => ulozit({
        ...zmena, type: "entities", title: blok.title || t.blocks[blok.type],
      })),
    ]);
  }
  return h("div", { class: "cards" }, entities.map((e) => card(e)));
}

/* ------------------------------------------------------------------ */
/* Jednotlivé bloky                                                    */
/* ------------------------------------------------------------------ */

function hodiny() {
  const cas = h("span", { class: "panelh__cas" });
  const datum = h("span", { class: "panelh__datum" });

  function prekreslit() {
    const ted = new Date();
    cas.textContent = ted.toLocaleTimeString("cs-CZ", {
      hour: "2-digit",
      minute: "2-digit",
    });
    datum.textContent = ted.toLocaleDateString("cs-CZ", {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
  }

  prekreslit();

  // Hodiny se samy zastaví, jakmile zmizí ze stránky.
  const tik = setInterval(() => {
    if (!cas.isConnected) {
      clearInterval(tik);
      return;
    }
    prekreslit();
  }, 15000);

  return h("section", { class: "panelh" }, [
    h("h2", { class: "panel__title", text: t.blocks.clock }),
    h("div", { class: "panelh__cas-blok" }, [cas, datum]),
  ]);
}

function nadpisPlochy(ctx, blok) {
  const preset = ctx.model.dashboardTemplate || "overview";
  const defaults = t.dashboardIntro[preset] || t.dashboardIntro.tuya;
  // Stejný nadpis už je v hlavičce i ve výběru plochy. Mimo úpravy ho
  // nevykreslujeme potřetí, ať první obrazovka patří ovládání.
  const nazevPlochy = (ctx.model.dashboards || []).find((item) => item.id === ctx.model.preset)?.name;
  const nadpis = blok.title || defaults.title;
  if (!ctx.editing && nazevPlochy && nadpis.trim().toLowerCase() === nazevPlochy.trim().toLowerCase()) {
    return null;
  }
  return h("header", { class: `dashboard-intro dashboard-intro--${preset}` }, [
    h("span", { class: "experience__eyebrow", text: defaults.eyebrow }),
    h("span", { class: "dashboard-intro__glyph panel__glyph" }, icon(blok.icon || "home")),
    h("h2", { class: "panel__title", text: blok.title || defaults.title }),
    h("p", { text: blok.subtitle === undefined ? defaults.description : blok.subtitle }),
  ]);
}

function kategorieStavu(entity) {
  const { kind, safety } = entity.capability || {};
  if (kind === "light") return "lightsOn";
  if (kind === "lock") return "unlockedCount";
  if (kind === "cover" || (kind === "binary_sensor" && !safety
      && ["door", "window", "garage_door", "opening"].includes(entity.deviceClass))) return "openCount";
  return null;
}

function sledujStavDomu(ctx, paint) {
  const tracked = new Map(ctx.allEntities().filter(kategorieStavu).map((entity) => [entity.id, entity]));
  paint(ctx.model.summary || {}, [...tracked.values()].filter(
    (entity) => kategorieStavu(entity) === "lightsOn" && entity.state === "on"));
  if (ctx.editing) return;
  for (const id of tracked.keys()) watch(id, (next) => {
    const previous = tracked.get(id);
    tracked.set(id, next);
    if (previous.state === next.state && previous.name === next.name) return;
    const active = { lightsOn: [], unlockedCount: [], openCount: [] };
    for (const entity of tracked.values()) {
      const category = kategorieStavu(entity);
      const activeStates = category === "unlockedCount" ? ["unlocked"]
        : category === "openCount" && entity.capability?.kind === "cover" ? ["open", "opening"] : ["on"];
      if (category && activeStates.includes(entity.state)) active[category].push(entity);
    }
    const lights = active.lightsOn;
    paint({
      lightsOn: lights.length, lightNames: lights.slice(0, 5).map((entity) => entity.name),
      unlockedCount: active.unlockedCount.length,
      unlockedNames: active.unlockedCount.slice(0, 5).map((entity) => entity.name),
      openCount: active.openCount.length, openNames: active.openCount.slice(0, 5).map((entity) => entity.name),
    }, lights);
  });
}

function radkyStavu(summary) {
  return [
    ["lighting", summary.lightsOn || 0, summary.lightsOn
      ? t.status.lightsOn(summary.lightsOn, summary.lightNames || []) : t.status.allLightsOff],
    ["lock", summary.unlockedCount || 0, summary.unlockedCount
      ? t.status.unlocked(summary.unlockedCount, summary.unlockedNames || []) : t.status.allLocked],
    ["window", summary.openCount || 0, summary.openCount
      ? t.status.open(summary.openCount, summary.openNames || []) : t.status.allClosed],
  ];
}

function stavDomu(ctx) {
  const status = h("div", { class: "stav" });
  let lights = [];
  const off = button(t.home.allLightsOff, () => zhasnoutVse(lights), "button--ghost");
  off.disabled = ctx.editing;
  // Kontrolka na čidle se tváří jako světlo. Technik ji opraví jedním klepnutím.
  const oprava = ctx.jeTechnik && !ctx.editing
    ? button(t.status.notALight, () => { window.location.hash = "#/settings"; }, "button--ghost")
    : null;
  sledujStavDomu(ctx, (summary, active) => {
    status.replaceChildren(...radkyStavu(summary).map(([iconName, count, text]) =>
      veta(iconName, text, count > 0)));
    lights = active;
    off.hidden = !summary.lightsOn;
    if (oprava) oprava.hidden = !summary.lightsOn;
  });
  return ramec(t.blocks.status, "home", h("div", { class: "stack dashboard-status-body" }, [
    status, off, oprava,
  ]));
}

function metrika(ctx, blok) {
  const summary = ctx.model.summary || {};
  const values = {
    lightsOn: summary.lightsOn || 0,
    openCount: summary.openCount || 0,
    unlockedCount: summary.unlockedCount || 0,
    rooms: (ctx.model.roomSummaries || []).length,
    devices: ctx.allEntities().length,
  };
  const metric = Object.hasOwn(values, blok.metric) ? blok.metric : "lightsOn";
  return h("section", { class: "metric-card" }, [
    h("span", { class: "metric-card__icon panel__glyph" }, icon(blok.icon || "lighting")),
    h("strong", { class: "metric-card__value", text: String(values[metric]) }),
    h("span", { class: "metric-card__label panel__title", text: blok.title || t.metrics[metric] }),
  ]);
}

function veta(glyf, text, zvyraznit) {
  return h(
    "div",
    { class: "stav__radek" + (zvyraznit ? " stav__radek--on" : "") },
    [
      h("span", { class: "stav__glyf" }, icon(glyf)),
      h("span", { class: "stav__text", text }),
    ],
  );
}

function upozorneni(ctx, blok, ulozit) {
  return ramec(
    t.home.alerts,
    "security",
    mrizkaKaret(ctx.model.summary && ctx.model.summary.alerts, ctx, blok, ulozit),
    "panel--alert",
  );
}

function otevrene(ctx, blok, ulozit) {
  return ramec(
    t.panel.open,
    "window",
    mrizkaKaret(ctx.model.attention, ctx, blok, ulozit),
    "panel--warn",
  );
}

function prehravac(ctx, blok) {
  const players = ctx.allEntities().filter((entity) =>
    entity.capability?.kind === "media_player");
  const selected = blok.mediaRef ? ctx.entityByRef(blok.mediaRef) : null;
  const active = players.filter((entity) =>
    entity.state === "playing" || entity.state === "paused");
  const shown = blok.mediaRef
    ? selected?.capability?.kind === "media_player" ? [selected] : []
    : active.length ? active : players;
  const hint = blok.mediaRef && !shown.length ? t.panel.playerMissing
    : !players.length ? t.panel.noPlayers
    : !active.length && !blok.mediaRef ? t.panel.nonePlaying : "";
  const onClick = blok.tapAction === "play_pause" ? (entity) => {
    const action = entity.state === "playing" ? "pause" : "play";
    const supported = entity.state === "playing"
      ? entity.capability?.canPause : entity.capability?.canPlay;
    if (!supported) { openControls(entity); return; }
    api.action(entity.id, action).catch((error) => toast(error.message, true));
  } : undefined;
  return ramec(blok.title || t.panel.nowPlaying, "media",
    h("div", { class: "stack" }, [
      hint && h("p", { class: "muted", text: hint }),
      shown.length > 0 && h("div", { class: "cards" },
        shown.map((entity) => card(entity, { size: "xl", editing: ctx.editing, onClick }))),
    ]));
}

function rozsvicenaSvetla(ctx) {
  return ctx
    .allEntities()
    .filter((e) => e.capability && e.capability.kind === "light" && e.state === "on");
}

function rozsvicena(ctx, blok, ulozit) {
  const svitici = rozsvicenaSvetla(ctx);
  if (!svitici.length) return null;

  return ramec(
    t.panel.lightsOn,
    "lighting",
    h("div", { class: "stack" }, [
      mrizkaKaret(svitici, ctx, blok, ulozit),
      h("div", { class: "row" }, [
        button(t.home.allLightsOff, () => zhasnoutVse(svitici)),
      ]),
    ]),
  );
}

async function zhasnoutVse(svetla) {
  if (!svetla.length) {
    toast(t.status.allLightsOff);
    return;
  }
  try {
    await Promise.all(svetla.map((e) => api.action(e.id, "turn_off")));
    toast(t.home.turnedOff(svetla.length));
  } catch (error) {
    toast(error.message, true);
  }
}

function sceny(ctx, blok, ulozit) {
  if (Array.isArray(blok.entities)) {
    const actions = blok.entities.map((ref) => ctx.entityByRef(ref)).filter((entity) =>
      ["scene", "script"].includes(entity?.capability?.kind));
    return ramec(blok.title || t.cardSetup.quickScenes, "scenes", actions.length
      ? h("div", { class: "cards" }, actions.map((entity) => card(entity, { editing: ctx.editing })))
      : emptyState(t.favorites.unavailableInBlock));
  }
  return ramec(t.scenes.scenes, "scenes", mrizkaKaret(ctx.model.scenes, ctx, blok, ulozit));
}

function zalivka(ctx, block, live = !ctx.editing) {
  const caption = t.cardSetup;
  let level = block.entityRef ? ctx.entityByRef(block.entityRef) : null;
  let status = block.statusRef ? ctx.entityByRef(block.statusRef) : null;
  const body = h("div", { class: "irrigation-card" });
  const paint = () => {
    const water = level?.available && level.attributes?.unit_of_measurement === "%"
      && String(level.state ?? "").trim() ? Number(level.state) : NaN;
    const valid = Number.isFinite(water) && water >= 0 && water <= 100;
    const data = status?.available ? status.attributes || {} : {};
    const state = status?.available
      ? caption.irrigationStates[status.state] || describeState(status).text : caption.unavailable;
    const next = typeof data.next_run === "string" ? new Date(data.next_run) : null;
    const remaining = Number.isFinite(data.remaining_seconds) && data.remaining_seconds > 0
      ? caption.minutes(Math.ceil(data.remaining_seconds / 60)) : null;
    body.replaceChildren(
      h("div", { class: "irrigation-card__line" }, [
        h("span", { text: caption.level }),
        h("strong", { text: valid ? `${water.toLocaleString(undefined, { maximumFractionDigits: 1 })} %`
          : caption.unavailable }),
      ]),
      ...(valid ? [h("progress", { max: 100, value: water, "aria-label": caption.level })] : []),
      ...(block.statusRef ? [h("div", { class: "irrigation-card__line" }, [
        h("span", { text: caption.irrigationState }), h("strong", { text: state }),
      ])] : []),
      ...(["blocked", "error"].includes(status?.state) && typeof data.message === "string"
        ? [h("p", { class: "muted", text: data.message })] : []),
      ...(remaining && ["running", "paused"].includes(status?.state)
        ? [h("p", { class: "muted", text: remaining })] : []),
      ...(next && Number.isFinite(next.getTime()) ? [h("div", { class: "irrigation-card__line" }, [
        h("span", { text: caption.nextRun }),
        h("strong", { text: next.toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" }) }),
      ])] : []),
    );
  };
  paint();
  if (live && level) watch(level.id, (entity) => { level = entity; paint(); });
  if (live && status) watch(status.id, (entity) => { status = entity; paint(); });
  return ramec(block.title || t.blocks.irrigation, "water", body);
}

function mistnosti(ctx) {
  const souhrny = ctx.model.roomSummaries || [];
  if (!souhrny.length) return null;

  return ramec(
    t.nav.rooms,
    "rooms",
    h(
      "div",
      { class: "cards cards--rooms" },
      souhrny.map((souhrn) =>
        h(
          "button",
          {
            class: "card card--room" + (souhrn.lightsOn ? " card--on" : ""),
            type: "button",
            onclick: () => openRoomDetail(souhrn, ctx),
          },
          [
            h("span", { class: "card__icon" }, icon("rooms")),
            h("span", {
              class: "card__name",
              text: souhrn.name || t.rooms.unassigned,
            }),
            h("span", {
              class: "card__state",
              text:
                souhrn.temperature === null || souhrn.temperature === undefined
                  ? t.rooms.deviceTotal(souhrn.count)
                  : souhrn.temperature + " °C",
            }),
          ],
        ),
      ),
    ),
  );
}

const roomWidth = layout => layout.widthPct ?? (layout.cols === 2 ? 100 : 50);

function applyRoomSize(node, layout) {
  node.style.setProperty("--room-width", String(roomWidth(layout) / 100));
  node.style.height = layout.heightPx ? layout.heightPx + "px" : "";
  node.classList.toggle("auto-rooms__room--fixed", Boolean(layout.heightPx));
}

function roomSizeForm(block, room, layout, update, target) {
  const grid = !block.roomView || block.roomView === "grid";
  const width = h("input", { class: "input", type: "number", min: 25, max: 100,
    step: 1, required: true, value: roomWidth(layout), "data-room-width": "" });
  const height = h("input", { class: "input", type: "number", min: 180, max: 2000,
    step: 1, placeholder: t.editor.roomAuto, value: layout.heightPx || "", "data-room-height": "" });
  return h("form", { class: "dashboard-studio__dimensions", onsubmit: event => {
    event.preventDefault();
    update({ ...(grid ? { widthPct: Math.min(width.valueAsNumber, remainingWidth(target)) } : {}),
      heightPx: height.value === "" ? null : height.valueAsNumber });
  } }, [
    h("h2", { text: t.editor.roomSize(layout.title || room.name || t.rooms.unassigned) }),
    grid && field(t.editor.roomWidth, width),
    (!grid || window.innerWidth <= 700) && h("p", { class: "muted",
      text: grid ? t.editor.roomNarrow : t.editor.roomWidthMode }),
    field(t.editor.positionH, height),
    h("small", { class: "muted", text: t.editor.roomSizeHint }),
    h("button", { class: "button", type: "submit", text: t.editor.applySize }),
    button(t.editor.roomReset, () => update({ widthPct: null, heightPx: null, cols: 1 }), "button--ghost"),
  ]);
}

function automatickeMistnosti(ctx, blok, ulozit, selectRoom) {
  const rooms = ctx.model.rooms || [];
  if (!rooms.length) return ramec(blok.title || t.blocks.auto_rooms,
    "rooms", emptyState(t.rooms.empty));
  const mode = ["grid", "sidebar", "list", "focus"].includes(blok.roomView)
    ? blok.roomView : "grid";
  const layouts = blok.roomLayouts || {};
  const orderedRooms = [...rooms].sort((a, b) =>
    (layouts[String(a.id || "unassigned")]?.order ?? rooms.indexOf(a))
    - (layouts[String(b.id || "unassigned")]?.order ?? rooms.indexOf(b)));
  const grid = h("div", { class: `auto-rooms auto-rooms--${mode}` }, orderedRooms.map((room) => {
    const key = String(room.id || "unassigned");
    const entities = room.entities || [];
    const refs = entities.map((entity) => ctx.entityRef(entity));
    const saved = layouts[key] || {};
    const offlineRefs = new Set(entities.filter((entity) => !entity.available)
      .map((entity) => ctx.entityRef(entity)));
    // Na ploše jen funkční zařízení. V úpravách zůstávají všechna.
    const visible = visibleRoomRefs(room, saved, ctx.entityRef)
      .filter((ref) => ctx.editing || !offlineRefs.has(ref));
    const tileBlock = { id: `auto-${key}`, type: "entities", entities: visible,
      sizes: saved.sizes || {}, tileStyles: saved.tileStyles || {} };
    const roomCtx = { ...ctx, model: { ...ctx.model, scenes: [] },
      allEntities: () => entities };
    const saveRoom = (next) => ulozit({ ...blok, roomLayouts: {
      ...layouts, [key]: {
        ...saved,
        entities: next.entities || [],
        excluded: refs.filter((ref) => !(next.entities || []).includes(ref)),
        sizes: next.sizes || {}, tileStyles: next.tileStyles || {},
      },
    } });
    const shown = { ...tileBlock, entities: visible.slice(0, ROOM_PREVIEW_LIMIT) };
    const hiddenRefs = visible.slice(ROOM_PREVIEW_LIMIT);
    const cards = h("div", { class: "auto-rooms__tiles" },
      mrizkaZarizeni(roomCtx, shown, (next) => saveRoom({
        ...next, entities: [...new Set([...(next.entities || []), ...hiddenRefs])],
      })));
    const more = hiddenRefs.length
      ? button(t.dashboardManager.showMore(hiddenRefs.length), () => {
        if (ctx.editing) return selectRoom?.(key, true);
        cards.replaceChildren(mrizkaZarizeni(roomCtx, tileBlock, saveRoom));
        more.remove();
      }, "button--ghost") : null;
    const lights = entities.filter((entity) => entity.capability?.kind === "light");
    const roomState = h("span", { class: "auto-rooms__state" });
    const off = button(t.rooms.turnOffLights, () =>
      zhasnoutVse(lights.filter((entity) => entity.state === "on")), "button--ghost");
    off.classList.add("auto-rooms__off");
    const paintRoom = () => {
      const count = lights.filter((entity) => entity.state === "on").length;
      roomState.textContent = lights.length
        ? count ? t.rooms.lightsOn(count) : t.rooms.roomDark
        : t.rooms.deviceTotal(entities.length);
      off.hidden = count === 0;
    };
    paintRoom();
    if (!ctx.editing) for (const light of lights) watch(light.id, (next) => {
      const index = lights.findIndex((item) => item.id === next.id);
      if (index >= 0) lights[index] = next;
      paintRoom();
    });
    const roomView = h("section", { class: "panel auto-rooms__room"
      + (saved.fontSize ? " auto-rooms__room--text-custom" : ""),
      onclick: (event) => {
        if (ctx.editing && !event.target.closest("button, input, select, textarea")) {
          event.stopPropagation();
          selectRoom?.(key);
        }
      },
    }, [
      h("div", { class: "panel__head" }, [
        h("span", { class: "panel__glyph" }, icon("rooms")),
        h("div", { class: "auto-rooms__heading" }, [
          h("h2", { class: "panel__title", text: saved.title || room.name || t.rooms.unassigned }),
          roomState,
        ]),
        !ctx.editing && off,
        ctx.editing && h("button", { class: "button button--ghost", type: "button",
          onclick: () => selectRoom?.(key) }, [icon("edit"), t.editor.roomProperties]),
        ctx.editing && h("button", { class: "dnd__uchyt", type: "button",
          "data-dnd-handle": "", "aria-label": `${t.editor.drag}: ${room.name}`,
          text: "⠿" }),
      ]),
      cards,
      more,
    ]);
    roomView.setAttribute(ATRIBUT_KLICE, key);
    const body = h("div", { class: "room-body" }, [...roomView.children]);
    roomView.append(body);
    applyRoomSize(roomView, saved);
    if (ctx.editing) {
      const resize = h("button", { class: "room-grip", type: "button", text: "↘",
        title: t.editor.roomResize(saved.title || room.name || t.rooms.unassigned),
        "aria-label": t.editor.roomResize(saved.title || room.name || t.rooms.unassigned),
        onclick: () => selectRoom?.(key, false, true),
        onpointerdown: event => resizeNested(event, roomView, saved,
          mode === "grid" && window.innerWidth > 700 && grid.clientWidth >= 520, patch => {
            selectRoom?.(key, false, true);
            ulozit({ ...blok, roomLayouts: { ...layouts, [key]: { ...saved, ...patch } } });
          }, applyRoomSize),
      });
      roomView.append(resize);
    }
    if (saved.fontSize) roomView.style.setProperty("--block-font-size", `${saved.fontSize}px`);
    return roomView;
  }));
  if (ctx.editing) povolitPretahovani(grid, (order) => ulozit({ ...blok,
    roomLayouts: Object.fromEntries(order.map((key, index) => [key, {
      ...(layouts[key] || {}), order: index,
    }])) }));
  let content = grid;
  if (mode === "sidebar" || mode === "focus") {
    if (mode === "sidebar" && !ctx.editing) {
      [...grid.children].forEach((room, index) => { room.hidden = index !== 0; });
    }
    const tabs = orderedRooms.map((room, index) => {
      const key = String(room.id || "unassigned");
      const button = h("button", { class: "auto-rooms__tab", type: "button",
        text: layouts[key]?.title || room.name || t.rooms.unassigned,
        "aria-current": index === 0 ? "true" : "false",
        onclick: () => {
          const target = [...grid.children].find((item) =>
            item.getAttribute(ATRIBUT_KLICE) === key);
          if (mode === "sidebar" && !ctx.editing) {
            for (const room of grid.children) room.hidden = room !== target;
          } else {
            target?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "start" });
          }
          for (const tab of tabs) tab.setAttribute("aria-current", String(tab === button));
        } });
      return button;
    });
    const navigation = h("nav", { class: "auto-rooms__nav",
      "aria-label": t.editor.roomNavigation }, tabs);
    if (mode === "focus") grid.addEventListener("scroll", () => {
      const left = grid.getBoundingClientRect().left;
      const sections = [...grid.children];
      const active = sections.reduce((best, item, index) =>
        Math.abs(item.getBoundingClientRect().left - left)
          < Math.abs(sections[best].getBoundingClientRect().left - left)
          ? index : best, 0);
      tabs.forEach((tab, index) => tab.setAttribute("aria-current", String(index === active)));
    });
    content = h("div", { class: `auto-rooms__shell auto-rooms__shell--${mode}` },
      [navigation, grid]);
  }
  const section = ramec(blok.title || t.blocks.auto_rooms, "rooms", content);
  if ((!blok.title || blok.title === t.blocks.auto_rooms) && !blok.icon) {
    section.querySelector(".panel__head").classList.add("auto-rooms__default-title");
  }
  return section;
}

function vlozenyPlanek(ctx, blok) {
  const root = h("div", { class: "embedded-floorplan" });
  import("./view-floorplan.js").then(({ renderFloorplan }) =>
    renderFloorplan(root, ctx, { embedded: true })).catch((error) =>
      root.replaceChildren(emptyState(error.message)));
  return ramec(blok.title || t.blocks.floorplan, "home", root);
}

function rychleAkce(ctx) {
  return ramec(
    t.home.quickActions,
    "home",
    h("div", { class: "row" }, [
      button(t.home.allLightsOff, () => zhasnoutVse(rozsvicenaSvetla(ctx))),
      button(t.nav.rooms, () => ctx.navigate("rooms"), "button--ghost"),
    ]),
  );
}

function zarizeni(ctx, blok, ulozitBlok) {
  const ids = blok.entities || [];
  const resolved = ids.some((ref) => ctx.entityByRef(ref));
  const title = blok.title || t.blocks.entities;
  const glyph = blok.type === "room" ? "rooms" : "devices";
  if (!ctx.editing && !resolved) {
    return ramec(title, glyph, emptyState(ids.length
      ? t.favorites.unavailableInBlock : t.favorites.emptyBlock));
  }

  const grid = mrizkaZarizeni(ctx, blok, ulozitBlok);
  const catalog = (ctx.model.dashboardTemplate === "tuya" && !ctx.editing)
    ? katalogZarizeni(ctx, blok, grid) : grid;

  return ramec(
    title,
    glyph,
    h("div", { class: "stack" }, [
      ctx.editing && !ids.length && h("p", { class: "muted", text: t.favorites.emptyBlockHint }),
      catalog,
    ]),
  );
}

function katalogZarizeni(ctx, blok, grid) {
  const entityCards = [...grid.children];
  const displayed = (blok.entities || []).map((ref) => ctx.entityByRef(ref)).filter(Boolean);
  for (let index = 0; index < entityCards.length; index++) {
    const entity = displayed[index];
    entityCards[index].dataset.kind = entity?.capability?.kind || "other";
    entityCards[index].dataset.name = (blok.tileStyles?.[ctx.entityRef(entity)]?.label
      || entity?.name || "").toLocaleLowerCase("cs");
  }
  const types = [...new Set(entityCards.map((item) => item.dataset.kind))];
  const filters = h("div", { class: "catalog__filters", role: "group", "aria-label": t.studio.categories });
  const search = h("input", { class: "catalog__search", type: "search",
    placeholder: t.studio.searchBoard, "aria-label": t.studio.searchBoard });
  let active = "";
  function draw() {
    const query = search.value.trim().toLocaleLowerCase("cs");
    for (const item of entityCards) item.hidden = Boolean(
      (active && item.dataset.kind !== active) || (query && !item.dataset.name.includes(query)));
    for (const button of filters.children) button.setAttribute("aria-pressed",
      String(button.dataset.kind === active));
  }
  for (const [kind, label] of [["", t.studio.all], ...types.map((kind) =>
    [kind, t.editor.kinds[kind] || kind])]) {
    filters.append(h("button", { class: "catalog__chip", type: "button", text: label,
      dataset: { kind }, onclick: () => { active = kind; draw(); } }));
  }
  search.addEventListener("input", draw);
  draw();
  return h("div", { class: "stack" }, [
    h("div", { class: "catalog__controls" }, [filters, search]), grid,
  ]);
}
