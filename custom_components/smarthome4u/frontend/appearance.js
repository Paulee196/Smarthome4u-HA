/* One appearance editor shared by dashboard tiles and floorplan points. */

import { t } from "./i18n.js";
import { h, button, closeDialog, dialog, field, selectInput, textInput } from "./ui.js";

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
  const glyph = selectInput(options(ICONS, t.editor.icons, true), current.icon || "");
  const color = selectInput(options(COLORS, t.editor.colors), current.color || "default");
  const size = selectInput(options(SIZES, t.editor.sizes), current.size || "m");

  if (config.onSizeChange) size.addEventListener("change", config.onSizeChange);

  const fields = [
    field(t.editor.label, name),
    h("p", { class: "muted", text: t.editor.labelHint }),
    field(t.editor.icon, glyph),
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
  const glyph = selectInput(options(ICONS, t.editor.icons, true), block.icon || "");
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
    field(t.editor.icon, glyph),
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
