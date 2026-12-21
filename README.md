# Smarthome4u

Nadstavba pro Home Assistant. To, co je One UI nad Androidem u Samsungu nebo
HyperOS u Xiaomi - stejný základ, jiné a jednodušší rozhraní.

Po přihlášení uživatel vidí Smarthome4u. Lišta Home Assistantu se schová.
Zařízení, místnosti, scény i automatizace se spravují přímo tady, bez
vyskakování do nastavení Home Assistantu.

**Home Assistant zůstává jediným zdrojem pravdy a výkonným jádrem.** Když
Smarthome4u vypnete, domácnost běží dál.

---

## Stav vývoje

| Verze | Stav | Obsah |
|---|---|---|
| v0.19.3 | **vydáno** | Přímé úpravy Přehledu, změna rozměrů tažením a nastavení textu v pravém panelu |
| v0.19.2 | **vydáno** | Půdorys pouze jako šablona a blok; trvalý výchozí přehled do smazání |
| v0.19.1 | **vydáno** | Úvodní přehled po upgradu, úpravy automatických místností a vlastní plochy uživatelů |
| v0.19.0 | **vydáno** | Vlastní sdílené dashboardy, přiřazení účtům a automatický přehled místností |
| v0.1 - v0.3 | hotovo | Základ, pět sekcí, ovládání, správa místností, scény, automatizace, vlastní průvodce integracemi |
| v0.11.0 | **vydáno** | Integrace, osobní plocha, ovládání a správa domácnosti |
| v0.12.0 | **vydáno** | Čtyři podoby plochy a náhledy kamer |
| v0.12.1 | **vydáno** | Opravy editoru, kiosku a výchozího plného zobrazení |
| v0.12.2 | **vydáno** | Klikací navigace v kiosk režimu na HA 2026.9 |
| v0.12.3 | **vydáno** | Spolehlivé načtení nové verze po aktualizaci přes HACS |
| v0.14.1 | **vydáno** | Upravitelné zóny a dlaždice automatického plánku |
| v0.14.0 | **vydáno** | Přímý editor dlaždic, knihovna zařízení a upravitelné stavové prvky |
| v0.13.0 | **vydáno** | Čtyři odlišné pracovní plochy pro zařízení, místnosti, plánek a přehled HA |
| v1.0 | plánováno | Editor automatizací, šablony dashboardu, technický režim, finální design |

Aktuální postup: [docs/POSTUP.md](docs/POSTUP.md)

---

## Co aplikace umí

- **Domů** - libovolný počet vlastních ploch s šablonami; po instalaci
  automatický přehled místností. Správce může přidělit plochu každému účtu.
  Každý účet si může vytvořit a upravit i vlastní dashboard.
  U vybraných dlaždic lze změnit text, ikonu, barvu, entitu a velikost;
  bloky mají vlastní vzhled a rozměry.
- **Místnosti** - ovládání po místnostech, správa místností a pater
- **Scény** - spuštění, uložení aktuálního stavu místnosti jako scény
- **Automatizace** - zapnutí, ruční spuštění, tvorba ze šesti šablon
- **Zařízení** - seznam, detail, přejmenování, přiřazení do místnosti
- **Integrace** - vlastní katalog, průvodce přidáním, odebrání

Ovládání podle typu zařízení: stmívání, teplota bílé, barva, poloha a natočení
žaluzií, termostat, zámek, rychlost ventilátoru, hlasitost.

---

## Instalace

Potřebujete **Home Assistant 2026.8 nebo novější**. Funguje na OS, Container,
Core i Supervised.

### Přes HACS

1. HACS → ⋮ → **Vlastní repozitáře**
2. Vložte `https://github.com/Paulee196/Smarthome4u-HA`, typ **Integrace**
3. Najděte **Smarthome4u** a dejte **Stáhnout**
4. Restartujte Home Assistant
5. **Nastavení → Zařízení a služby → Přidat integraci → Smarthome4u**

### Ručně

1. Stáhněte repozitář jako ZIP
2. Složku `custom_components/smarthome4u` zkopírujte do
   `config/custom_components/`
3. Restartujte Home Assistant
4. **Nastavení → Zařízení a služby → Přidat integraci → Smarthome4u**

### Nastavení

V **Možnostech** integrace jde vypnout schování lišty Home Assistantu i
automatické přistání po přihlášení. Ve výchozím stavu je obojí zapnuté.

Od 0.20.19 má běžný účet vlastní upravitelnou plochu a přístup k zařízením
podle oprávnění v Home Assistantu. Správce nadstavby může přidělit roli
technika pro úpravy sdílených ploch. Změny konfigurace HA navíc vyžadují
správce Home Assistantu. Při přechodu ze starší verze znovu přidělte
technika důvěryhodným účtům, které dříve používaly výchozí plný přístup.
Po aktualizaci restartujte HA, aby přestal nabízet starou veřejnou cestu
k půdorysu. Původní soubory v adresáři www zůstávají veřejné přes /local.
Kiosk režim se nastavuje pro každý účet zvlášť v Nastavení / Vzhled.
Plocha Smarthome4u je samostatný panel. V Home Assistantu zůstávají nativní
zařízení, místnosti, scény a automatizace; rozvržení plochy se do Lovelace
zatím nepřenáší.

---

## Dokumentace

| Dokument | Obsah |
|---|---|
| [docs/ZADANI.md](docs/ZADANI.md) | Závazné produktové a architektonické zadání |
| [docs/POSTUP.md](docs/POSTUP.md) | Co je hotové, co neověřené, co je další krok |
| [docs/HA_COMPATIBILITY.md](docs/HA_COMPATIBILITY.md) | Napojení na Home Assistant a jeho stabilita |
| [CHANGELOG.md](CHANGELOG.md) | Historie verzí |

---

## Struktura repozitáře

```
custom_components/smarthome4u/
  __init__.py       registrace panelu, statických souborů a API
  config_flow.py    přidání integrace a její možnosti
  api.py            interní API pro frontend
  home.py           pohled na domácnost z registrů Home Assistantu
  capability.py     co které zařízení umí a co se s ním smí dělat
  flows.py          překlad config flow do našeho formuláře
  templates.py      šablony automatizací
  config_files.py   zápis automatizací a scén
  frontend/         panel, ikony, styly, překlady
    panel.js        vlastní prvek registrovaný v Home Assistantu
    takeover.js     schování lišty a přistání po přihlášení
docs/               dokumentace a zadání
```

---

Copyright (c) 2026 Smarthome4u. Všechna práva vyhrazena. Viz [LICENSE](LICENSE).
