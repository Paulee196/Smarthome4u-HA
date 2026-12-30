/* Panel Smarthome4u.
 *
 * Home Assistant vytvoří tenhle prvek a nastaví mu `hass`. Uvnitř si stavíme
 * vlastní stínový strom, takže se styly Home Assistantu a naše navzájem
 * neovlivňují.
 *
 * Realtime změny bereme z připojení, které Home Assistant už má otevřené.
 * Detaily o entitách si pak doptáváme našeho backendu - frontend si nikdy
 * nedomýšlí, co která entita umí.
 */

import { setAuth, api } from "./api.js";
import { ucinnyMotiv, UDALOST as MOTIV_ZMENEN } from "./theme.js";
import { setHost } from "./ui.js";
import { mount, applyIncoming, isShown } from "./app.js";
import { t } from "./i18n.js";
import { APP_VERSION } from "./version.js";

const BATCH_MS = 200;
// Senzory výkonu se mění několikrát za vteřinu. Změny posíláme hromadně, nejvýš jednou za vteřinu.
const MIN_GAP_MS = 1000;
const STYLE_FILES = ["tokens.css", "style.css"];
const STYLE_TIMEOUT_MS = 6000;
let panelStyles;

async function fetchStyles(cache) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), STYLE_TIMEOUT_MS);
  try {
    return await Promise.all(STYLE_FILES.map(async (file) => {
      const response = await fetch(new URL(file, import.meta.url), {
        cache, signal: controller.signal,
      });
      if (!response.ok || !/^text\/css\b/i.test(response.headers.get("content-type") || "")) {
        throw new Error(`${file}: HTTP ${response.status}`);
      }
      const css = await response.text();
      if (!css.includes(":host")) throw new Error(`${file}: unexpected stylesheet`);
      return css;
    }));
  } finally {
    clearTimeout(timeout);
    controller.abort();
  }
}

class Smarthome4uPanel extends HTMLElement {
  constructor() {
    super();
    this._ready = false;
    this._pending = new Set();
    this._timer = null;
    this._lastFlush = 0;
    this._unsubscribe = null;
    this._unsubscribeLayout = null;
    this._kioskRequest = 0;
    this._refreshKiosk = () => {
      if (this._ready && this.isConnected && !document.hidden) this._uplatnitKiosk();
    };
    this._changeKiosk = event => {
      if (typeof event.detail?.kiosk !== "boolean") return this._refreshKiosk();
      ++this._kioskRequest;
      this._setKiosk(event.detail.kiosk);
    };
  }

  set hass(hass) {
    this._hass = hass;
    if (!hass) return;

    // Token se nebere teď, ale až v okamžiku odeslání - platí jen chvíli
    // a mezitím ho Home Assistant několikrát vymění.
    setAuth(
      () => {
        const auth = this._hass?.auth;
        return auth?.data?.access_token || auth?.accessToken || null;
      },
      async () => {
        await this._hass?.auth?.refreshAccessToken?.();
      },
    );

    if (this._ready) this._uplatnitMotiv();
    else if (this.isConnected && !this.shadowRoot) this._boot();
  }

  get hass() {
    return this._hass;
  }

  disconnectedCallback() {
    ++this._kioskRequest;
    document.removeEventListener("visibilitychange", this._refreshKiosk);
    window.removeEventListener("pageshow", this._refreshKiosk);
    window.removeEventListener("online", this._refreshKiosk);
    window.removeEventListener("sh4u-kiosk-changed", this._changeKiosk);
    if (this._unsubscribe) {
      Promise.resolve(this._unsubscribe)
        .then((off) => typeof off === "function" && off())
        .catch(() => {});
      this._unsubscribe = null;
    }
    if (this._unsubscribeLayout) {
      Promise.resolve(this._unsubscribeLayout)
        .then((off) => typeof off === "function" && off())
        .catch(() => {});
      this._unsubscribeLayout = null;
    }
    clearTimeout(this._timer);
    this._timer = null;
    this._pending.clear();
    clearInterval(this._clockTimer);
    this._clockTimer = null;

    if (this._naZmenu) {
      window.removeEventListener("resize", this._naZmenu);
      this._naZmenu = null;
    }
  }

  connectedCallback() {
    document.addEventListener("visibilitychange", this._refreshKiosk);
    window.addEventListener("pageshow", this._refreshKiosk);
    window.addEventListener("online", this._refreshKiosk);
    window.addEventListener("sh4u-kiosk-changed", this._changeKiosk);
    if (this._ready) {
      this._refreshKiosk();
      this._startClock();
      this._startSubscription();
      this._naZmenu = () => this._zkontrolovat();
      window.addEventListener("resize", this._naZmenu);
    } else if (this._hass && (!this.shadowRoot || this._resumeBoot)) {
      this._boot();
    }
  }

  async _boot() {
    this._resumeBoot = false;
    const root = this.shadowRoot || this.attachShadow({ mode: "open" });
    const message = document.createElement("div");
    message.style.cssText = "padding:24px;color:var(--primary-text-color);font:inherit";
    message.setAttribute("role", "status");
    message.textContent = t.startup.loading;
    root.replaceChildren(message);
    try {
      panelStyles ||= fetchStyles("default").catch(() => fetchStyles("reload")).catch((error) => {
        panelStyles = null;
        throw error;
      });
      const cssFiles = await panelStyles;
      if (!this.isConnected) {
        this._resumeBoot = true;
        return;
      }
      const styles = cssFiles.map((css) => {
        const style = document.createElement("style");
        style.textContent = css;
        return style;
      });
      root.prepend(...styles);
      if (styles.some((style) => !style.sheet)) throw new Error("Stylesheets were not applied");
      this._build(root);
      message.remove();
      this._ready = true;
      if (this.isConnected) this._startSubscription();
    } catch (error) {
      console.error("[Smarthome4u] Rozhraní se nepodařilo načíst:", error);
      message.textContent = t.startup.failed + " ";
      const retry = document.createElement("button");
      retry.type = "button";
      retry.textContent = t.startup.retry;
      retry.addEventListener("click", () => this._boot(), { once: true });
      message.append(retry);
      root.replaceChildren(message);
    }
  }

  _startSubscription() {
    if (this._unsubscribe) return;
    try {
      this._subscribe();
    } catch (error) {
      console.warn("[Smarthome4u] Živé změny stavů nejedou:", error);
    }
  }

  _build(root) {
    const shell = document.createElement("div");
    shell.className = "shell";
    shell.innerHTML = `
      <nav class="nav" id="nav" aria-label="Hlavní navigace"></nav>
      <div class="main">
        <header class="header">
          <div class="header__left">
            <button type="button" class="header__ha-menu" aria-label="Menu Home Assistant" title="Home Assistant">☰</button>
            <picture class="header__brand">
              <source media="(max-width: 999px)" srcset="${new URL("brand-mark.png", import.meta.url)}">
              <img src="${new URL("brand.png", import.meta.url)}" alt="${t.editor.brand}">
            </picture>
            <h1 class="header__title" id="view-title">Domů</h1>
          </div>
          <div class="header__center">
            <div class="header__clock">
              <time id="header-time"></time>
              <time id="header-date"></time>
            </div>
            <div class="header__weather" id="header-weather" hidden></div>
          </div>
          <div class="header__right">
            <select class="header__dashboards" id="dashboard-picker"
              aria-label="Dashboard" hidden></select>
            <button class="button button--ghost header__edit" type="button"
              id="uprava-button" hidden></button>
          </div>
        </header>
        <p class="notice" id="notice" hidden></p>
        <main class="view" id="view"></main>
      </div>
      <div class="toast" id="toast" role="status" aria-live="polite"></div>
    `;
    shell.querySelector(".header__ha-menu").addEventListener("click", () => {
      this.dispatchEvent(new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true }));
    });
    root.append(shell);

    this._shell = shell;
    this._startClock();
    setHost(root);
    mount(root, this._hass?.user?.id);

    this._uplatnitMotiv();
    window.addEventListener(MOTIV_ZMENEN, () => this._uplatnitMotiv());

    this._uplatnitKiosk();
    // Zásuvka Home Assistantu se dosouvá se zpožděním. Než se dosune,
    // nemá smysl kontrolovat, jestli panel sedí.
    for (const za of [100, 400, 1200]) {
      setTimeout(() => this._zkontrolovat(), za);
    }

    this._naZmenu = () => this._zkontrolovat();
    window.addEventListener("resize", this._naZmenu);
  }

  _startClock() {
    if (this._clockTimer) return;
    const time = this.shadowRoot?.getElementById("header-time");
    const date = this.shadowRoot?.getElementById("header-date");
    if (!time || !date) return;
    const update = () => {
      const now = new Date();
      time.textContent = now.toLocaleTimeString("cs-CZ", { hour: "2-digit", minute: "2-digit" });
      time.dateTime = now.toTimeString().slice(0, 5);
      date.textContent = now.toLocaleDateString("cs-CZ", {
        weekday: "long", day: "numeric", month: "long", year: "numeric",
      });
      date.dateTime = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    };
    update();
    this._clockTimer = setInterval(update, 15000);
  }

  /* ---------------------------------------------------------------- */

  /**
   * Motiv se nese atributem na hostiteli - na něj míří :host([data-theme])
   * v tokens.css. Třída na kostře je pojistka pro prohlížeče, které
   * :host s atributem v odkazovaném souboru neuplatní.
   */
  _uplatnitMotiv() {
    try {
      const motiv = ucinnyMotiv(this._hass);
      if (this.dataset.theme === motiv) return;

      this.dataset.theme = motiv;
      if (this._shell) {
        this._shell.classList.remove("shell--light", "shell--dark", "shell--ha");
        this._shell.classList.add("shell--" + motiv);
      }
    } catch (error) {
      console.warn("[Smarthome4u] Motiv:", error);
    }
  }

  /**
   * Kiosk režim: panel zabere celé okno.
   *
   * Dřív se to řešilo měřením a záporným okrajem. Panel pak trčel ven
   * ze své plochy a hostitel kolem něj vykreslil posuvníky. Tohle je
   * jednodušší: panel se z rozvržení Home Assistantu vytrhne úplně
   * a přilepí se na okno. Pak nezáleží na tom, jak široká je zásuvka.
   */
  async _uplatnitKiosk() {
    const request = ++this._kioskRequest;
    try {
      const nastaveni = await api.kiosk();
      if (request !== this._kioskRequest) return;
      this._setKiosk(nastaveni.kiosk === true);
    } catch {
      if (request === this._kioskRequest && this._kiosk === undefined) this._setKiosk(false);
    }
  }

  _setKiosk(enabled) {
    this._kiosk = enabled;
    const toggle = this.shadowRoot?.getElementById("kiosk-switch");
    if (toggle) toggle.checked = enabled;
    window.dispatchEvent(new CustomEvent("sh4u-kiosk-sync", { detail: { kiosk: enabled } }));
    this.classList.toggle("sh4u-kiosk", this._kiosk);
    this._shell?.classList.toggle("shell--kiosk", this._kiosk);
    if (!this._kiosk) this._nouzoveSrovnani(false);

    this._zkontrolovat();
  }

  /**
   * Ověří, že panel opravdu drží celé okno.
   *
   * `position: fixed` selže, když má některý předek transform, filter
   * nebo contain - pak se počítá od něj, ne od okna. Je to vzácné, ale
   * pozná se to jedině změřením. Proto se neptáme, ale měříme.
   */
  _zkontrolovat() {
    try {
      if (!this._shell || !this._kiosk) return;

      const misto = this.getBoundingClientRect();
      const sedi = misto.left <= 2 && misto.width >= window.innerWidth - 2;

      if (sedi) {
        this._nouzoveSrovnani(false);
        return;
      }

      console.info(
        "[Smarthome4u] kiosk: panel začíná na",
        Math.round(misto.left),
        "px a je široký",
        Math.round(misto.width),
        "z",
        window.innerWidth,
        "- sahám po náhradním řešení",
      );
      this._nouzoveSrovnani(true, misto.left);
    } catch (error) {
      console.warn("[Smarthome4u] Kontrola kiosku:", error);
    }
  }

  /** Náhrada pro případ, že se panel na okno přilepit nedá. */
  _nouzoveSrovnani(zapnout, odsazeni = 0) {
    if (!zapnout) {
      this.style.marginInlineStart = "";
      this.style.width = "";
      return;
    }
    if (odsazeni > 2) {
      this.style.marginInlineStart = `${-odsazeni}px`;
      this.style.width = `${window.innerWidth}px`;
    }
  }

  _subscribe() {
    const connection = this._hass?.connection;
    if (!connection?.subscribeEvents) return;

    this._unsubscribe = connection.subscribeEvents((event) => {
      try {
        const entityId = event?.data?.entity_id;
        if (!entityId) return;
        if (!event?.data?.old_state && event?.data?.new_state) {
          window.dispatchEvent(new Event("sh4u-structure-changed"));
          return;
        }
        // Senzory v domě se mění každou chvíli. Stahujeme jen to, co je vidět.
        if (!isShown(entityId)) return;

        this._pending.add(entityId);
        if (this._timer) return;
        const wait = Math.max(BATCH_MS, this._lastFlush + MIN_GAP_MS - Date.now());
        this._timer = setTimeout(() => this._flush(), wait);
      } catch (error) {
        console.warn("[Smarthome4u] Změna stavu:", error);
      }
    }, "state_changed");
    this._unsubscribeLayout = connection.subscribeEvents((event) => {
      if (event?.data?.preferences) {
        if (event.data.user_id === this._hass?.user?.id) this._refreshKiosk();
        return;
      }
      window.dispatchEvent(new CustomEvent("sh4u-layout-changed", {
        detail: event?.data || {},
      }));
    }, "smarthome4u_dashboard_changed");
  }

  async _flush() {
    this._timer = null;
    this._lastFlush = Date.now();
    const ids = [...this._pending];
    this._pending.clear();
    if (!ids.length) return;

    try {
      const result = await api.entitiesBatch(ids.slice(0, 500));
      applyIncoming(result.entities);
    } catch {
      /* Krátký výpadek. Příští změna to dožene. */
    }
  }
}

const componentName = `smarthome4u-panel-v${APP_VERSION.replaceAll(".", "-")}`;
if (!customElements.get(componentName)) {
  customElements.define(componentName, Smarthome4uPanel);
}
