/* One appearance editor shared by dashboard tiles and floorplan points. */

import { t } from "./i18n.js";
import { h, button, closeDialog, dialog, field, selectInput, textInput } from "./ui.js";

import { icon } from "./icons.js";

export function iconPicker(value = "", change) {
  const custom = value.includes(":");
  const list = selectInput(options(ICONS, t.editor.icons, true), custom ? "" : value);
  const preview = h("span");
  const input = textInput(custom ? value : "", t.editor.iconHint);
  input.maxLength = 141;
  input.pattern = "[a-zA-Z0-9_\\-]{1,40}:[a-zA-Z0-9_.\\-]{1,100}";
  const read = () => input.value.trim() || list.value;
  const draw = () => preview.replaceChildren(icon(read() || "devices"));
  list.onchange = () => { input.value = ""; draw(); change?.(read()); };
  input.oninput = () => { list.value = ""; draw(); };
  input.onchange = () => { if (input.reportValidity()) change?.(read()); };
  draw();
  const element = h("div", { class: "stack" }, [
    field(t.editor.icon, list), field(t.editor.customIcon, input), preview,
  ]);
  return { element, get value() { return read(); } };
}

export const COLORS = ["default", "mint", "blue", "violet", "amber", "rose"];
export const ICONS = Object.keys(t.editor.icons);
export const SIZES = ["s", "m", "l", "xl"];

const options = (keys, names, automatic = false) => [
  ...(automatic ? [{ value: "", label: t.editor.automatic }] : []),
  ...keys.map((value) => ({ value, label: names[value] || value })),
];

export function editAppearance(title, current, save, config = {}) {
  const name = textInput(current.label || "", title);
  name.maxLength = 80;
  const glyph = iconPicker(current.icon);
  const color = selectInput(options(COLORS, t.editor.colors), current.color || "default");
  const size = selectInput(options(SIZES, t.editor.sizes), current.size || "m");

  if (config.onSizeChange) size.addEventListener("change", config.onSizeChange);

  const fields = [
    field(t.editor.label, name),
    h("p", { class: "muted", text: t.editor.labelHint }),
    glyph.element,
    field(t.editor.color, color),
    field(t.editor.size, size),
  ];
  if (config.extra) fields.push(config.extra);
  fields.push(h("div", { class: "row" }, [
    button(t.action.cancel, closeDialog, "button--ghost"),
    h("button", { class: "button", type: "submit", text: t.action.save }),
  ]));
  dialog(title, h("form", { class: "stack appearance-editor", onsubmit: event => {
    event.preventDefault();
    const next = {
      label: name.value.trim(),
      icon: glyph.value,
      color: color.value,
      size: size.value,
    };
    closeDialog();
    save(next);
  } }, fields));
}

export function editBlockAppearance(block, save, types = []) {
  const name = textInput(block.title || "", t.blocks[block.type]);
  name.maxLength = 60;
  const subtitle = textInput(block.subtitle || "", t.editor.subtitle);
  subtitle.maxLength = 120;
  const kind = selectInput(options(types, t.blocks), block.type);
  const glyph = iconPicker(block.icon);
  const color = selectInput(options(COLORS, t.editor.colors), block.color || "default");
  const height = selectInput([
    { value: "compact", label: t.editor.heightCompact },
    { value: "normal", label: t.editor.heightNormal },
    { value: "large", label: t.editor.heightLarge },
  ], block.height || "normal");
  const metric = selectInput(options(Object.keys(t.metrics), t.metrics),
    block.metric || "lightsOn");
  dialog(t.editor.blockAppearance, h("div", { class: "stack appearance-editor" }, [
    field(t.editor.blockType, kind),
    ...(block.type === "metric" ? [field(t.editor.metricSource, metric)] : []),
    field(t.editor.label, name),
    ...(block.type === "headline" ? [field(t.editor.subtitle, subtitle)] : []),
    glyph.element,
    field(t.editor.color, color),
    field(t.editor.blockHeight, height),
    h("div", { class: "row" }, [
      button(t.action.cancel, closeDialog, "button--ghost"),
      button(t.action.save, () => {
        const title = name.value.trim();
        const adjustedTitle = kind.value === "metric" && block.type === "metric"
          && title === t.metrics[block.metric] ? t.metrics[metric.value] : title;
        closeDialog();
        save({
          ...block,
          type: kind.value,
          ...(kind.value === "entities" && block.type !== "entities" ? { entities: [] } : {}),
          ...(kind.value === "metric" ? { metric: metric.value } : {}),
          title: adjustedTitle || undefined,
          ...(kind.value === "headline" ? { subtitle: subtitle.value.trim() } : {}),
          icon: glyph.value || undefined,
          color: color.value,
          height: height.value,
        });
      }),
    ]),
  ]));
}
