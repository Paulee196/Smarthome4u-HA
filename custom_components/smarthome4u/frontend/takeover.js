/* Převzetí rozhraní - kiosk režim.
 *
 * Běží uvnitř frontendu Home Assistantu, ne v našem panelu.
 *
 * Schovat lištu nestačí. Zásuvka, ve které lišta sedí, si drží šířku a obsah
 * zůstane odsunutý. Šířka se počítá ze dvou proměnných a obě se musí
 * vynulovat - na skořápce i na samotné zásuvce. Navíc se musí sáhnout
 * i dovnitř zásuvky, protože odsazení obsahu je v jejím vlastním stínovém
 * stromu, kam zvenčí žádný selektor nedosáhne.
 *
 * Sahá do cizího DOM, který se může kdykoliv změnit. Proto je všechno
 * v try/catch a při jakékoliv nejistotě modul radši neudělá nic.
 * Nikdy nesmí rozbít Home Assistant.
 */

const PANEL = "smarthome4u";
const LANDED = "sh4u.landed";
const STYLE_ID = "sh4u-kiosk";
const STYLE_ZASUVKA_ID = "sh4u-kiosk-drawer";

/* Styl pro skořápku Home Assistantu. */
const CSS_SKORAPKA = `
  :host {
    --app-drawer-width: 0px !important;
    --mdc-drawer-width: 0px !important;
  }
  ha-drawer {
    --app-drawer-width: 0px !important;
    --mdc-drawer-width: 0px !important;
  }
  ha-sidebar { display: none !important; }
  ha-menu-button { display: none !important; }
`;

/* Styl dovnitř zásuvky. Odsazení obsahu je v jejím vlastním stínu. */
const CSS_ZASUVKA = `
  /* Home Assistant 2026.9: průhledný shell zůstával nad naším levým menu. */
  .layout > .sidebar-shell { display: none !important; pointer-events: none !important; }
  .layout > .app-content {
    margin-inline-start: 0 !important;
    width: 100% !important;
  }
  /* Starší rozvržení zásuvky. */
  .mdc-drawer { display: none !important; width: 0 !important; }
  .mdc-drawer-app-content {
    margin-left: 0 !important;
    margin-right: 0 !important;
    margin-inline-start: 0 !important;
    margin-inline-end: 0 !important;
    width: 100% !important;
    max-width: 100% !important;
  }
`;

// Bez potvrzeného nastavení nesmíme na telefonu schovat rozhraní HA.
let nastaveni = { kiosk: false, landing: true };

/* Co je právě uplatněné. Bez toho by pozorovatel DOM točil dokola. */
let uplatneno = null;
let pozadavekNastaveni = 0;

/* ------------------------------------------------------------------ */
/* Přístup do skořápky Home Assistantu                                 */
/* ------------------------------------------------------------------ */

function korenovyPrvek() {
  return document.querySelector("home-assistant") || null;
}

function koren() {
  return korenovyPrvek()?.shadowRoot || null;
}

function skorapka() {
  return koren()?.querySelector("home-assistant-main")?.shadowRoot || null;
}

function zasuvka() {
  const host = skorapka();
  return host?.querySelector("ha-drawer") || host?.getElementById?.("drawer") || null;
}

function naPanelu() {
  return window.location.pathname.startsWith(`/${PANEL}`);
}

/* ------------------------------------------------------------------ */
/* Načtení nastavení                                                   */
/* ------------------------------------------------------------------ */

async function nacistNastaveni() {
  const cislo = ++pozadavekNastaveni;
  try {
    const hass = korenovyPrvek()?.hass;
    const token = hass?.auth?.data?.access_token || hass?.auth?.accessToken;

    const odpoved = await fetch("/api/smarthome4u/kiosk", {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!odpoved.ok || cislo !== pozadavekNastaveni) return;

    const data = await odpoved.json();
    if (cislo !== pozadavekNastaveni) return;
    nastaveni = {
      kiosk: data.kiosk === true,
      landing: data.landing !== false,
    };
  } catch {
    /* Nepodařilo se zeptat. Zůstanou výchozí hodnoty. */
  }
}

/* ------------------------------------------------------------------ */
/* Vkládání a odebírání stylů                                          */
/* ------------------------------------------------------------------ */

function vlozit(kam, id, css) {
  if (!kam || kam.getElementById?.(id) || kam.querySelector?.(`#${id}`)) return;

  const styl = document.createElement("style");
  styl.id = id;
  styl.textContent = css;
  kam.appendChild(styl);
}

function odebrat(kde, id) {
  const styl = kde?.getElementById?.(id) || kde?.querySelector?.(`#${id}`);
  styl?.remove();
}

/* Panel v kiosku drží celé okno a roluje si obsah sám. Posuvník
   dokumentu pod ním by byl jen pruh u pravého kraje, který nic nedělá. */
function zamknoutRolovani(zamknout) {
  try {
    const korenDokumentu = document.documentElement;
    if (zamknout) {
      korenDokumentu.style.setProperty("overflow", "hidden", "important");
    } else {
      korenDokumentu.style.removeProperty("overflow");
    }
  } catch {
    /* Bez zamčení zůstane u kraje posuvník. Nic víc se nestane. */
  }
}

function uplatnit() {
  try {
    const host = skorapka();
    if (!host) return;

    const prvek = zasuvka();
    const zapnout = nastaveni.kiosk && naPanelu();

    // Zásuvka se objeví až po prvním vykreslení, proto se pokus opakuje,
    // dokud ji nenajdeme.
    if (uplatneno === zapnout && (zapnout
      ? prvek && host.getElementById(STYLE_ID) && prvek.shadowRoot?.getElementById(STYLE_ZASUVKA_ID)
      : !host.getElementById(STYLE_ID) && !prvek?.shadowRoot?.getElementById(STYLE_ZASUVKA_ID))) return;
    uplatneno = prvek || !zapnout ? zapnout : null;

    if (zapnout) {
      vlozit(host, STYLE_ID, CSS_SKORAPKA);
      zamknoutRolovani(true);

      if (prvek) {
        // Zásuvka si šířku drží na sobě, takže zvenčí ji přebije jen
        // hodnota zapsaná přímo na její prvek.
        prvek.style.setProperty("--mdc-drawer-width", "0px", "important");
        prvek.style.setProperty("--app-drawer-width", "0px", "important");
        vlozit(prvek.shadowRoot, STYLE_ZASUVKA_ID, CSS_ZASUVKA);
      }
    } else {
      odebrat(host, STYLE_ID);
      zamknoutRolovani(false);

      if (prvek) {
        prvek.style.removeProperty("--mdc-drawer-width");
        prvek.style.removeProperty("--app-drawer-width");
        odebrat(prvek.shadowRoot, STYLE_ZASUVKA_ID);
      }
    }

    // Home Assistant si šířku obsahu počítá při změně velikosti okna.
    window.dispatchEvent(new Event("resize"));
  } catch {
    /* Home Assistant změnil strukturu. Necháme lištu být. */
  }
}

/* ------------------------------------------------------------------ */
/* Přistání po přihlášení                                              */
/* ------------------------------------------------------------------ */

function pristani() {
  try {
    if (!nastaveni.landing) return;
    if (sessionStorage.getItem(LANDED)) return;

    // Jen z kořene. Když uživatel míří jinam, nepřesměrováváme ho.
    if (window.location.pathname !== "/") return;

    sessionStorage.setItem(LANDED, "1");
    window.history.replaceState(null, "", `/${PANEL}`);
    window.dispatchEvent(new CustomEvent("location-changed"));
  } catch {
    /* Bez session storage se jen nepřistane. Nic se nerozbije. */
  }
}

/* ------------------------------------------------------------------ */
/* Start                                                               */
/* ------------------------------------------------------------------ */

function sledovat() {
  uplatnit();

  window.addEventListener("location-changed", uplatnit);
  window.addEventListener("popstate", uplatnit);

  // Home Assistant překresluje skořápku i bez změny adresy. Sleduje se
  // i vnitřek, protože zásuvka vzniká až po prvním vykreslení.
  const pozorovatel = new MutationObserver(uplatnit);
  const host = skorapka();
  if (host) pozorovatel.observe(host, { childList: true, subtree: true });

  // Změnu nastavení v aplikaci chceme poznat bez obnovení stránky.
  window.addEventListener("sh4u-kiosk-sync", event => {
    ++pozadavekNastaveni;
    nastaveni.kiosk = event.detail.kiosk === true;
    uplatnit();
  });
  window.addEventListener("sh4u-kiosk-changed", async (event) => {
    if (typeof event.detail?.kiosk === "boolean") {
      ++pozadavekNastaveni;
      nastaveni.kiosk = event.detail.kiosk;
      uplatnit();
      return;
    }
    await nacistNastaveni();
    uplatnit();
  });
}

async function start(pokus = 0) {
  if (skorapka()) {
    sledovat();
    await nacistNastaveni();
    pristani();
    uplatnit();
    return;
  }
  // Skořápka ještě není hotová. Zkusíme to chvíli, pak to vzdáme.
  if (pokus < 50) setTimeout(() => start(pokus + 1), 200);
}

start();
