import { devicePicker } from "./picker.js";
import { card } from "./controls.js";
import { t } from "./i18n.js";
import { button, emptyState, field, h, selectInput, textInput } from "./ui.js";

export const CONFIGURABLE_CARDS = new Set(["entity", "room", "entities", "scenes", "irrigation"]);
const MAX_CHOICES = 8;
const LEVEL_SENSOR = "sensor.hladina_vody_nadrz_hladina_kapaliny";
const STATUS_SENSOR = "sensor.zahradni_zavlaha_stav";
const isSensor = (entity) => entity.domain === "sensor" || entity.id.startsWith("sensor.");

export function configuredCardTitle(type) {
  return type === "entities" ? t.cardSetup.favorites
    : type === "scenes" ? t.cardSetup.quickScenes : t.blocks[type];
}

export function entityChoices(ctx, type) {
  const entities = ctx.allEntities();
  const candidates = type === "entity" ? [...entities, ...(ctx.model.scenes || []), ...(ctx.model.sceneChoices || [])]
    : type === "scenes" ? ctx.model.sceneChoices || ctx.model.scenes || []
    : type === "irrigation" ? entities.filter(isSensor)
      : entities.filter((entity) => entity.capability?.kind !== "unsupported");
  return [...new Map(candidates.map((entity) => [ctx.entityRef(entity), entity])).values()];
}

export function cardSetup(ctx, block, { commit, preview, back, columns = 4, creating = false, mobile = false }) {
  const single = block.type === "entity";
  const irrigation = block.type === "irrigation";
  const candidates = entityChoices(ctx, block.type);
  const dialog = h("div", { class: "dashboard-card-setup" });
  const caption = t.cardSetup;
  const title = textInput(block.title || "", configuredCardTitle(block.type));
  title.maxLength = 60;
  const availableWidths = Array.from(new Set([Math.min(columns, 2), columns]));
  const width = selectInput(availableWidths.map((value) => ({
    value: String(value), label: t.editor.width(value, columns),
  })), String(availableWidths.includes(block.cols) ? block.cols : availableWidths[0]));
  let refs = single && block.entityRef ? [block.entityRef] : [...(block.entities || [])];
  let fields;
  let drawSelection = () => {};
  let build = () => ({ ...block, entities: refs });
  let valid = () => refs.length > 0;
  let saving = false;
  const buttonSave = button(creating ? caption.add : caption.apply, async () => {
    if (saving || !valid()) return;
    saving = true;
    buttonSave.disabled = true;
    try {
      await commit({ ...build(), title: title.value.trim() || (single ? "" : configuredCardTitle(block.type)),
        cols: creating ? Number(width.value) : block.cols });
    } finally {
      saving = false;
      buttonSave.disabled = !valid();
    }
  });
  const details = h("div", { class: "setup-details" });
  const cardPreview = h("div", { class: "dashboard-card-setup__preview" });
  const redraw = () => {
    drawSelection();
    const draft = { ...build(), title: title.value.trim() || (single ? "" : configuredCardTitle(block.type)) };
    const content = preview
      ? preview(draft)
      : h("div", { class: "cards" }, refs.map((ref) => ctx.entityByRef(ref))
        .filter(Boolean).map((entity) => card(entity, { editing: true, appearance: single ? { label: title.value.trim() } : {} })));
    cardPreview.replaceChildren(h("p", { class: "field__label", text: caption.preview }),
      content?.childElementCount ? content : emptyState(caption.previewEmpty));
    buttonSave.disabled = saving || !valid();
  };

  if (single) {
    const source = h("div", { class: "device-source" });
    const choose = () => {
      details.hidden = true;
      buttonSave.hidden = true;
      const picker = devicePicker(ctx, { entities: candidates, vybrane: refs[0], filtr: () => true,
        onVyber: ref => {
          refs = [ref];
          const selected = ctx.entityByRef(ref);
          title.placeholder = selected?.name || t.blocks.entity;
          const room = (ctx.model.rooms || []).find(r => r.entities?.some(e => ctx.entityRef(e) === ref));
          details.hidden = false;
          buttonSave.hidden = false;
          source.replaceChildren(h("strong", { class: "setup-selected", role: "status",
            text: "✓ " + [selected?.name, room?.name].filter(Boolean).join(" · ") }),
            button(t.cardSetup.changeDevice, () => {
              choose();
              source.querySelector("input").focus();
            }, "button--ghost"));
          redraw();
          buttonSave.focus({ preventScroll: true });
          source.scrollIntoView?.({ block: "start" });
        } });
      source.replaceChildren(h("strong", { class: "picker__title", text: t.picker.title }), picker);
    };
    build = () => ({ ...block, entityRef: refs[0] });
    valid = () => Boolean(refs[0] && ctx.entityByRef(refs[0]));
    fields = [source];
    choose();
  } else if (irrigation) {
    const levels = candidates.filter(entity => entity.attributes?.unit_of_measurement === "%");
    const choices = (items, current, label) => [
      { value: "", label },
      ...items.map(entity => ({ value: ctx.entityRef(entity), label: entity.name })),
      ...(current && !items.some(entity => ctx.entityRef(entity) === current)
        ? [{ value: current, label: t.favorites.unavailableInBlock }] : []),
    ];
    const defaultRef = (items, id) => ctx.entityRef(items.find(entity => entity.id === id)) || "";
    const currentLevel = block.entityRef || (creating ? defaultRef(levels, LEVEL_SENSOR) : "");
    const currentStatus = block.statusRef || (creating ? defaultRef(candidates, STATUS_SENSOR) : "");
    const level = selectInput(choices(levels, currentLevel, caption.chooseLevel), currentLevel);
    const status = selectInput(choices(candidates, currentStatus, caption.noStatus), currentStatus);
    fields = [
      field(caption.level, level), field(caption.irrigationState, status),
      h("p", { class: "muted", text: caption.irrigationHint }),
    ];
    valid = () => Boolean(level.value);
    build = () => ({ ...block, entityRef: level.value, statusRef: status.value });
    [level, status].forEach(control => control.addEventListener("change", redraw));
  } else {
    const original = new Map(candidates.map(entity => [ctx.entityRef(entity), entity]));
    const roomNames = new Map((ctx.model.rooms || []).flatMap(room =>
      (room.entities || []).map(entity => [ctx.entityRef(entity), room.name || ""])));
    const search = h("input", { class: "input", type: "search", placeholder: t.studio.search });
    const choice = selectInput([{ value: "", label: t.editor.chooseEntity }]);
    const add = button(caption.addChoice, () => {
      if (!choice.value || refs.includes(choice.value) || refs.length >= MAX_CHOICES) return;
      refs = [...refs, choice.value];
      redraw();
    }, "button--ghost");
    const selection = h("ol", { class: "dashboard-card-setup__selection" });
    fields = [field(t.studio.search, search), field(t.editor.entitySource, choice),
      add, selection, h("p", { class: "muted", text: caption.choiceLimit(MAX_CHOICES) })];
    const normalize = (value) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
    drawSelection = () => {
      const query = normalize(search.value.trim());
      const options = candidates.filter(entity => {
        const ref = ctx.entityRef(entity);
        return !refs.includes(ref)
          && normalize(`${entity.name} ${entity.id} ${roomNames.get(ref) || ""}`).includes(query);
      });
      const current = choice.value;
      choice.replaceChildren(h("option", {
        value: "", text: options.length ? t.editor.chooseEntity : caption.noChoices,
      }), ...options.map(entity => h("option", { value: ctx.entityRef(entity), text: [entity.name, roomNames.get(ctx.entityRef(entity))].filter(Boolean).join(" · ") })));
      choice.value = options.some(entity => ctx.entityRef(entity) === current) ? current : "";
      choice.disabled = !options.length || refs.length >= MAX_CHOICES;
      add.disabled = choice.disabled || !choice.value;
      selection.replaceChildren(...refs.map((ref, index) => {
        const move = button("↑", () => {
          [refs[index - 1], refs[index]] = [refs[index], refs[index - 1]];
          redraw();
          selection.children[index - 1]?.querySelector("button")?.focus();
        }, "button--ghost");
        move.setAttribute("aria-label", caption.moveUp);
        move.disabled = index === 0;
        const remove = button(caption.removeChoice, () => {
          refs = refs.filter(item => item !== ref);
          redraw();
          choice.focus();
        }, "button--ghost");
        return h("li", {}, [h("span", { text: original.get(ref)?.name
          || ctx.entityByRef(ref)?.name || t.favorites.unavailableInBlock }), move, remove]);
      }));
    };
    search.addEventListener("input", drawSelection);
    choice.addEventListener("change", () => { add.disabled = !choice.value; });
  }
  title.addEventListener("input", redraw);
  details.append(...[
    field(t.editor.label, title),
    creating && !mobile && availableWidths.length > 1 && field(t.editor.columns, width),
    cardPreview,
  ].filter(Boolean));
  dialog.append(...[
    creating && h("h2", { text: configuredCardTitle(block.type) }),
    ...fields,
    details,
    h("div", { class: mobile ? "dashboard-card-setup__actions" : "row" }, [buttonSave,
      back && button(caption.back, back, "button--ghost")]),
  ].filter(Boolean));
  redraw();
  return dialog;
}
