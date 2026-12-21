/* Integrace - vlastní seznam a vlastní přidávání.
 *
 * Nikde tu není odkaz do Home Assistantu. Všechno se děje ve Smarthome4u.
 */

import { api } from "./api.js";
import { t, describeState } from "./i18n.js";
import { icon } from "./icons.js";
import { openControls } from "./controls.js";
import { startFlow, resumeFlow } from "./flow.js";
import {
  h,
  button,
  closeDialog,
  confirmDialog,
  dialog,
  emptyState,
  field,
  loadingState,
  selectInput,
  textInput,
  toast,
} from "./ui.js";

export async function renderHelpers(root, ctx) {
  const loading = loadingState(t.integrations.loadingHelpers);
  root.append(loading);
  let data;
  try {
    data = await api.helpers();
  } catch (error) {
    loading.remove();
    if (root.isConnected) root.append(emptyState(error.message));
    return;
  }
  loading.remove();
  if (!root.isConnected) return;

  root.append(h("div", { class: "row row--end" }, [
    button(t.integrations.addHelper, () => openCatalog(ctx, true)),
  ]));
  root.append(panel(t.integrations.helpers, [
    h("p", { class: "muted", text: t.integrations.helpersHint }),
    data.helpers.length
      ? h("div", { class: "stack" }, data.helpers.map((helper) => helperRow(ctx, helper)))
      : emptyState(t.integrations.noHelpers),
  ]));
}

function helperRow(ctx, helper) {
  const state = describeState(helper).text;
  const type = t.integrations.helperTypes[helper.domain] || helper.domain;
  const subtitle = [type, helper.areaName, state].filter(Boolean).join(" · ");
  return h("div", { class: "tile" }, [
    h("button", {
      class: "tile__main", type: "button", onclick: () => openControls(helper),
    }, [
      h("span", { class: "tile__glyph" }, icon("devices")),
      h("span", { class: "tile__body" }, [
        h("span", { class: "tile__name", text: helper.name }),
        h("span", { class: "tile__state", text: subtitle }),
      ]),
    ]),
    helper.editable && h("button", {
      class: "tile__more", type: "button",
      "aria-label": `${t.integrations.editHelper}: ${helper.name}`,
      text: "⋯", onclick: () => editHelper(ctx, helper),
    }),
  ]);
}

async function editHelper(ctx, helper) {
  let structure;
  try {
    structure = await api.structure();
  } catch (error) {
    toast(error.message, true);
    return;
  }
  const name = textInput(helper.name, t.integrations.helperName);
  const area = selectInput([
    { value: "", label: t.rooms.unassigned },
    ...structure.areas.map((item) => ({ value: item.id, label: item.name })),
  ], helper.areaId || "");
  dialog(helper.name, h("div", { class: "stack" }, [
    field(t.integrations.helperName, name),
    field(t.devices.room, area),
  ]), h("div", { class: "row" }, [
    button(t.action.cancel, closeDialog, "button--ghost"),
    button(t.action.save, async () => {
      try {
        await api.updateEntity(helper.id, {
          name: name.value,
          areaId: area.value || null,
        });
        closeDialog();
        toast(t.notice.saved);
        await ctx.refresh();
      } catch (error) {
        toast(error.message, true);
      }
    }),
  ]));
}

export async function renderIntegrations(root, ctx) {
  const loading = loadingState(t.integrations.loading);
  root.append(loading);
  let data;
  try {
    data = await api.integrations();
  } catch (error) {
    loading.remove();
    root.append(emptyState(error.message));
    return;
  }
  loading.remove();
  if (!root.isConnected) return;

  root.append(
    h("div", { class: "row row--end" }, [
      button(t.integrations.add, () => openCatalog(ctx), ""),
    ]),
  );

  if (data.discovered.length) {
    root.append(
      panel(
        t.integrations.discovered,
        [
          h("p", { class: "muted", text: t.integrations.discoveredHint }),
          h(
            "div",
            { class: "stack" },
            data.discovered.map((flow) => discoveredRow(ctx, flow)),
          ),
        ],
      ),
    );
  }

  const own = data.configured.filter((entry) => !entry.system);
  const system = data.configured.filter((entry) => entry.system);
  root.append(
    panel(
      t.integrations.configured,
      own.length
        ? h("div", { class: "stack" }, own.map((entry) => entryRow(ctx, entry)))
        : emptyState(t.integrations.empty),
    ),
  );
  // Zálohy, analytika a podobné součásti nikdo nepřidával a mazat je nemá.
  if (system.length) {
    root.append(h("details", { class: "panel panel--details" }, [
      h("summary", { class: "panel__title", text: t.integrations.systemParts(system.length) }),
      h("p", { class: "muted", text: t.integrations.systemHint }),
      h("div", { class: "stack" }, system.map((entry) => entryRow(ctx, entry, false))),
    ]));
  }
}

function panel(title, content) {
  return h("section", { class: "panel" }, [
    h("div", { class: "panel__head" }, [
      h("span", { class: "panel__glyph" }, icon("devices")),
      h("h2", { class: "panel__title", text: title }),
    ]),
    ...[].concat(content),
  ]);
}

function discoveredRow(ctx, flow) {
  const label = flow.title ? `${flow.name} · ${flow.title}` : flow.name;

  return h("div", { class: "tile" }, [
    h(
      "button",
      {
        class: "tile__main",
        type: "button",
        onclick: () => resumeFlow(flow.flowId, ctx.refresh),
      },
      [
        h("span", { class: "tile__glyph" }, icon("devices")),
        h("span", { class: "tile__body" }, [
          h("span", { class: "tile__name", text: label }),
          h("span", {
            class: "tile__state tile__state--on",
            text: t.integrations.finishSetup,
          }),
        ]),
      ],
    ),
  ]);
}

function entryRow(ctx, entry, removable = true) {
  const broken = entry.state && entry.state !== "loaded";
  const subtitle = broken
    ? t.integrations.problem
    : `${entry.deviceCount} ${t.rooms.deviceCount}`;

  return h("div", { class: "tile" }, [
    h("div", { class: "tile__main tile__main--static" }, [
      h("span", { class: "tile__glyph" }, icon("devices")),
      h("span", { class: "tile__body" }, [
        h("span", { class: "tile__name", text: entry.title || entry.name }),
        h("span", {
          class: `tile__state${broken ? " tile__state--alert" : ""}`,
          text: [entry.title && entry.title !== entry.name ? entry.name : null, subtitle]
            .filter(Boolean).join(" · "),
        }),
      ]),
    ]),
    removable && h("button", {
      class: "tile__more tile__more--danger",
      type: "button",
      "aria-label": t.integrations.remove,
      text: "✕",
      onclick: () =>
        confirmDialog(
          entry.title || entry.name,
          t.integrations.removeHint,
          async () => {
            try {
              await api.deleteIntegration(entry.entryId);
              toast(t.notice.saved);
              await ctx.refresh();
            } catch (error) {
              toast(error.message, true);
            }
          },
        ),
    }),
  ]);
}

/* ------------------------------------------------------------------ */
/* Katalog integrací                                                   */
/* ------------------------------------------------------------------ */

// Co lidé přidávají nejčastěji. Ukáže se nahoře, ať to nemusí hledat.
const POPULAR = [
  "zha",
  "matter",
  "mqtt",
  "esphome",
  "shelly",
  "hue",
  "tuya",
  "knx",
  "tado",
  "sonoff",
];

async function openCatalog(ctx, pomocnici = false) {
  const body = h("div", { class: "stack" }, [
    h("p", { class: "muted", text: t.integrations.loading }),
  ]);
  dialog(pomocnici ? t.integrations.addHelper : t.integrations.add, body);

  let available;
  try {
    const odpoved = await api.availableIntegrations();
    available = pomocnici ? odpoved.helpers : odpoved.available;
  } catch (error) {
    body.replaceChildren(h("p", { class: "form-error", text: error.message }));
    return;
  }

  const search = textInput("", t.integrations.search);
  const list = h("div", { class: "stack" });

  const draw = (query) => {
    const needle = query.trim().toLowerCase();
    const matches = needle
      ? available.filter((item) => item.name.toLowerCase().includes(needle))
      : sortPopularFirst(available);

    list.replaceChildren(
      ...matches.slice(0, 60).map((item) =>
        h(
          "button",
          {
            class: "picker",
            type: "button",
            onclick: () => {
              closeDialog();
              startFlow(item.domain, ctx.refresh);
            },
          },
          [h("span", { class: "picker__name", text: item.name })],
        ),
      ),
    );

    if (!matches.length) {
      list.replaceChildren(emptyState(needle
        ? t.integrations.noMatch
        : pomocnici ? t.integrations.noHelperFlows : t.integrations.noMatch));
    }
  };

  search.addEventListener("input", () => draw(search.value));

  body.replaceChildren(
    h("p", { class: "muted", text: pomocnici
      ? t.integrations.helperCatalogHint : t.integrations.addHint }),
    search,
    list,
  );
  draw("");
  search.focus();
}

function sortPopularFirst(available) {
  const rank = new Map(POPULAR.map((domain, index) => [domain, index]));
  return [...available].sort((a, b) => {
    const ra = rank.has(a.domain) ? rank.get(a.domain) : 999;
    const rb = rank.has(b.domain) ? rank.get(b.domain) : 999;
    if (ra !== rb) return ra - rb;
    return a.name.localeCompare(b.name, "cs");
  });
}
