/* Domů - jednoduchá obsluha a vlastní plocha.
 *
 * Záměrně tu NENÍ výpis všech zařízení. Nejčastější chyba v podobných
 * rozhraních je, že každá entita skončí jako karta a za měsíc je z toho
 * jedna nekonečná stránka, ve které se nedá nic najít.
 *
 * Plocha je mřížka bloků (blocks.js), nebo půdorys (view-floorplan.js).
 * Jednoduchá obsluha ukazuje místnosti přímo na úvodní obrazovce.
 */

import { renderEasy, isEasy } from "./easy.js";
import { t } from "./i18n.js";
import { api } from "./api.js";
import { vykreslitPlochu } from "./blocks.js";
import { h, button, toast } from "./ui.js";
import { APP_VERSION } from "./version.js";

export async function renderHome(root, ctx) {
  const preset = ctx.model.preset || "overview";

  if (!ctx.editing && ctx.model.dashboards?.length) {
    const simple = isEasy(ctx.model);
    const modes = h("div", { class: "easy-modes", role: "group", "aria-label": t.easy.mode });
    for (const [mode, label] of [[true, t.easy.simple], [false, t.easy.board]]) {
      modes.append(h("button", { type: "button", text: label,
        "aria-pressed": String(simple === mode),
        onclick: () => { if (simple !== mode) ctx.setEasy(mode); } }));
    }
    root.append(modes);
    if (simple) return renderEasy(root, ctx);
  }
  if (!(ctx.model.dashboards || []).length) {
    root.append(h("section", { class: "panel stack" }, [
      h("h2", { text: t.dashboardManager.noDashboards }),
      h("p", { class: "muted", text: t.dashboardManager.noDashboardsHint }),
      button(t.dashboardManager.create, () => ctx.navigate("settings")),
    ]));
    return;
  }

  if (ctx.editing) {
    root.append(listaUprav(ctx, preset));
  }

  vykreslitPlochu(root, ctx);
}

/* ------------------------------------------------------------------ */
/* Režim úprav                                                         */
/* ------------------------------------------------------------------ */

function listaUprav(ctx, preset) {
  const undo = button(t.editor.undo, () => restore("undo"), "button--ghost");
  const redo = button(t.editor.redo, () => restore("redo"), "button--ghost");
  undo.title = t.editor.undo;
  redo.title = t.editor.redo;
  undo.disabled = true;
  redo.disabled = true;
  api.dashboardHistory(preset).then((state) => {
    undo.disabled = !state.undo;
    redo.disabled = !state.redo;
  }).catch(() => {});
  async function restore(direction) {
    undo.disabled = true;
    redo.disabled = true;
    try {
      await api.restoreDashboard(preset, direction);
      await ctx.refresh();
    } catch (error) {
      toast(error.message, true);
      const state = await api.dashboardHistory(preset).catch(() => ({}));
      undo.disabled = !state.undo;
      redo.disabled = !state.redo;
    }
  }
  return h("section", { class: "editbar" }, [
    h("div", { class: "editbar__text" }, [
      h("span", { class: "editbar__title" }, [
        t.editor.title, h("small", { class: "editbar__version", text: `v${APP_VERSION}` }),
      ]),
      h("span", { class: "editbar__hint", text: t.editor.hint }),
    ]),
    h("div", { class: "row editbar__actions" }, [
      undo, redo,
    ]),
  ]);
}
