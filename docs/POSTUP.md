# Postup prací

Zdroj pravdy o stavu projektu. Aktualizuje se po každé dokončené části, aby se
dalo navázat z jakéhokoliv počítače.

**Poslední aktualizace:** 21. 12. 2026
**Aktuální verze v kódu:** 0.20.19

## Dokončení práce na verzi

Před označením práce za hotovou ověřte shodu verze na main, posledního
stabilního vydání na GitHubu a manifestu v archivu pro HACS. Postup je
v CLAUDE.md v části „Po každé změně“.

## Oprávnění a vydávání 0.20.19

- [x] Čtení i ovládání podle účtu HA, omezené výchozí role a přihlášené načítání půdorysu.
- [x] Testy přístupu k entitám, službám a správě domácnosti.
- [x] Hlavní větev přijímá změny přes pull request po šesti kontrolách. Značku verze vytváří správce z aktuálního main. Vydání znovu spustí testy.
- [x] Před otevřením cizí větve v editoru nebo AI nástroji zkontrolujte na GitHubu změny v pokynech, konfiguraci editorů, skriptech a workflows. Automatická kontrola pokrývá vybrané cesty a instalační skripty.


## Výběr zařízení a rozlišení karet 0.20.18

- [x] Výběr před nastavením názvu, kombinace hledání, místnosti a typu.
  Přidání používá stabilní referenci z modelu HA. Výběr nic nespouští.
- [x] Stav zapnutí má i tvarový indikátor, čidla barevnou hodnotu s jednotkou.
  Přidané rozpoznávání jednotek nemění podporované akce zařízení.
- [x] Chrome s lokálním modelem, scénáře v scripts/check_catalog.cjs
  a scripts/check_picker.cjs. Včetně změny výběru, náhledu názvu,
  stránkování a vyhledání poslední z 188 položek.
- [ ] Ověření nové verze po nasazení na fyzickém telefonu a v živém HA.
  Při přípravě byla na serveru ověřena verze 0.20.17.
- [ ] Python testy Home Assistantu na Linuxu. Na místním Windows se nepodařilo
  sestavit závislost ciso8601. V backendu se mění pouze číslo verze.

## Úpravy po UX auditu 0.20.16

Audit: `Desktop\Claude\audit-smarthome4u-panel-2026-12-17.md`.

- [x] Stav domu a hromadné zhasnutí bez obrazovek `browser_mod`; odkaz
  „Není to světlo?“ do Nastavení / Co je světlo pro technika.
- [x] Názvy entit z `friendly_name`, název zařízení bez opakovaného slova.
- [x] Detail místnosti po skupinách, nedostupné sbalené; náhled místností
  na ploše bez nedostupných.
- [x] Realtime: REST dotaz jen pro zobrazené entity, hromadně nejvýš 1× za s (0.20.17).
- [x] Paměť seznamů 60 s, hláška při načítání delším než 5 s.
- [x] Systémové integrace zvlášť a bez mazání; podtitul zařízení = integrace.
- [x] Přepínač automatizace, české formátování čísel, kontrast, přepínače.
- [x] Frontendové testy (8 skriptů) prošly lokálně.
- [ ] Backend testy (pytest s HA) spustit v CI.
- [x] 0.20.16 ověřena v živé instalaci 17. 12. 2026.
- [ ] Zjistit, proč `/integrations` v živé instalaci trvalo 30-40 s
  (kód endpointu je rychlý, podezření na vytíženou smyčku HA).

## Jediné přidání prvku v editoru 0.19.16

- [x] V živé instalaci ověřeno, že obě tlačítka Přidat prvek jen znovu
  otevírala již aktivní záložku. Kliknutí na typ karty v katalogu vpravo
  ji vložilo a uložilo; testovací karta byla odstraněna.
- [x] Dvě nadbytečná tlačítka odstraněna. Prázdné plátno navádí k panelu
  Přidat; na telefonu je katalog ve spodním rozbalovacím panelu.
- [x] Nový DOM test v CI prověřuje vložení, uložení a dostupnost katalogu
  při šířce 350 px.

## Přehled inspirovaný HomeDeck 0.19.15

- [x] Porovnáno rozvržení HomeDeck: automatické oblasti z HA, mřížka, boční
  výběr, seznam, soustředění na jeden pokoj a rychlé scény. Převzaty jsou
  principy ovládání, žádný zdrojový kód ani druhý systém správy zařízení.
- [x] Výchozí Přehled pro nové instalace tvoří stav domu, scény a pokoje z
  aktuálního modelu HA. Stávající uložené dashboardy se nepřepisují.
- [x] Editor bloku místností ukládá volbu čtyř podob do dosavadní sestavy.
  Boční seznam přepíná pokoj; režim jedné místnosti se posouvá vodorovně.
- [x] Stav světel pokoje se mění podle živých stavů entit; hromadné zhasnutí
  používá stávající omezené akce HA. Mobil 350 px má čitelný jeden sloupec.
- [x] DOM test: vykreslení podob, české popisky, přepnutí pokoje, zhasnutí.
- [ ] Ověřit vzhled a chování na živé instalaci HA na telefonu i tabletu.

## Kontrola karet a ovládání 0.19.14

- [x] Audit registru bloků a běžných typů entit proti aktuálním principům
  Panalume: použitelný náhled, kliknutí, schopnosti zařízení, čitelný text.
- [x] Přehled místností otevírá konkrétní místnost; karta chybějící entity
  ukazuje vysvětlení místo prázdné plochy.
- [x] Velké dlaždice nezobrazují `null`; nedostupné ovladače jsou vypnuté.
- [x] Přehrávače a žaluzie zobrazují jen podporované akce; teplotní krokování
  reaguje na každé stisknutí.
- [x] Přidán DOM smoke test běžných bloků, dlaždic a ovládacích akcí do CI.
- [ ] Ověřit karty s konkrétními zařízeními v živé instalaci HA.

## Přesun mezi sekcemi dashboardu 0.19.13

- [x] Odstraněno druhé Hotovo z lišty úprav; zatržítko v hlavičce zůstává.
- [x] Pointer drag přenáší dlaždice mezi kartami zařízení a místnostmi
  automatického Přehledu, cíl zvýrazní a u okraje posouvá obsah.
- [x] Jediná uložená změna zachová pořadí, velikost a vzhled dlaždice.
  HA oblast zařízení se nemění; automatický Přehled ukládá jen výjimku
  ve skladbě dashboardu.
- [x] Kontrola přesunu ověřuje i cizí zařízení v automatické místnosti
  a neměnnost původní sestavy.
- [ ] Ověřit přetažení prstem i myší v živé instalaci HA.

## Mobilní editor 0.19.12

- [x] Na telefonu do 600 px se otevírá telefonní rozložení; náhled má
  nejvýše 350 px a přizpůsobí se užší obrazovce.
- [x] Sbalitelný panel nastavení je nad spodní navigací. Dotyk karty ji
  vybere, samostatný úchyt ji přesune a rohy mají větší dotykové cíle.
- [x] Dlaždice v režimu úprav už na úzkém telefonu nepřetékají kvůli
  čtyřem editačním tlačítkům v jedné řadě.
- [ ] Ověřit reálný vzhled a dotykové chování v HA při šířce 350 px.

## Knihovna zařízení mimo kartu 0.19.11

- [x] Knihovna pro blok místnosti, vlastní výběr zařízení i místnosti
  automatického Přehledu je ve vedlejším panelu pod nastavením karty
  nebo rozložení.
- [x] Náhled karty už neobsahuje knihovnu ani prázdnou přidávací dlaždici.
  Přidání klepnutím a přetažením z knihovny zůstává dostupné.
- [ ] Ověřit živý vzhled editoru a přidávání zařízení na telefonu i počítači.

## Ovládání přehrávače a texty editoru 0.19.10

- [x] Audit všech přímých odkazů na překlady ve frontendových komponentách;
  pět chybějících popisků editoru přesunuto do správné skupiny.
- [x] Karta Právě hraje používá společné ovládání media_player z HA,
  ukazuje název skladby a umožňuje výběr přehrávače i akce při klepnutí.
- [x] Stabilní reference vybraného přehrávače se ukládá a migruje s ostatními
  odkazy na entity; test API ověřuje její uložení.
- [x] CI nově kontroluje syntaxi JS a přímé odkazy na překlady.
- [ ] Ověřit vzhled karty a její ovládání v živé instalaci HA.

## Viditelnost prázdných bloků 0.19.9

- [x] Blok s vlastním výběrem zařízení zůstává viditelný i bez vybraných entit.
- [x] Editor říká, že knihovna není obsahem bloku, a navádí k přidání zařízení.
- [x] Plocha bez právě viditelných dynamických bloků ukazuje vysvětlení.
- [ ] Ověřit v živém HA, že dashboard „telefon“ po aktualizaci ukáže prázdný blok.

## Viditelné přidávání prvků dashboardu 0.19.8

- [x] Tlačítko Přidat prvek je v liště úprav a na plátně.
- [x] Otevírá nabídku v pravém panelu i při aktivní jiné záložce.
- [x] Typy prvků mají v nabídce ikony a popisy.
- [ ] Ověřit umístění tlačítek v živé instalaci HA na telefonu a tabletu.

## Popisky historie dashboardu 0.19.7

- [x] Prázdná tlačítka v liště editoru opravena doplněním překladů
  Zpět/Znovu a titulku pro myš.
- [x] Nápověda v liště odpovídá volnému plátnu a změně velikosti úchyty.

## Dashboardy v navigaci a volitelný Přehled 0.19.6

- [x] Plochy se přepínají v levé navigaci, na telefonu výběrem v hlavičce.
- [x] Tvorba, přejmenování a smazání libovolné plochy zůstává v Nastavení.
- [x] Jednorázové odstranění nepoužitých výchozích variant; upravené
  sestavy se zachovají jako vlastní plochy.
- [x] Lze smazat i poslední dashboard a kdykoliv obnovit Přehled.
- [x] Hodiny a datum jsou větší; počasí se čte z HA weather entity.
- [ ] Ověřit responzivitu a skutečný vzhled po instalaci v HA.

## Zjednodušení navigace 0.19.5

- [x] Jediné ovládání úprav plochy v hlavičce s ikonou tužky.
- [x] Nastavení přesunuto na konec bočního panelu a mobilní navigace.
- [x] Scény a automatizace spojeny pod jednu položku se záložkami;
  tvorba scén, skriptů i automatizací využívá původní HA API.
- [x] Starý odkaz `#/automations` zůstává funkční.
- [ ] Ověřit vzhled a dotykové ovládání v živé instalaci HA.

## Volné plátno podle principů Panalume 0.19.4

- [x] Přidáno volné umístění bloků, osm úchytů, mřížka po 10 px a
  přichycení k sousedním hranám.
- [x] Samostatné pozice pro telefon, tablet a počítač v existujícím Store.
- [x] Pravý panel Přidat/Karta/Rozložení/Plochy/Motiv a podsekce vlastností.
- [x] Samostatný blok jedné entity s výběrem z HA a akcí při klepnutí.
- [x] Starší dashboardy se otevřou bez migrace při pouhém zobrazení.
- [ ] Dopracovat posun sousedních karet bez překryvu, historii změn přímo
  v editoru a další specifické typy karet.
- [ ] Ověřit editor vizuálně a dotykově v živé instalaci HA.

## Přímý editor dashboardu 0.19.3

- [x] Účet s výchozím plným režimem smí upravit sdílený Přehled.
- [x] Tlačítko úprav je na ploše, výběr bloku otevírá pravý panel.
- [x] Tažením rohu lze upravovat šířku po sloupcích a výšku po 10 px;
  nastavení textu a výšky má živý náhled.
- [x] Jednotlivé pokoje automatického Přehledu lze vybrat do pravého panelu,
  přejmenovat, změnit jejich šířku a velikost textu a přeskupit je.
- [x] Přehled a nové prázdné dashboardy používají čtyřsloupcovou mřížku.
- [ ] Dotykově a vizuálně ověřit v živé instalaci po vydání.

## Výchozí přehled a půdorys jako šablona 0.19.2

- [x] Převod staré instalace odstraní samostatnou záložku Půdorys bez
  smazání obrázku, značek, detailů místností a historie jejich úprav.
- [x] Při otevření aplikace se vybere přehled domácnosti, pokud stále
  existuje a je účtu dostupný. Smazání přehledu tuto volbu vypne;
  obnovovací tlačítko v Nastavení jej může vrátit.
- [x] Šablona půdorysu i blok plánku jsou dostupné při tvorbě vlastní plochy.
- [ ] Ověřit vzhled a dotykové ovládání na živé instalaci po vydání.

## Úvodní přehled a vlastní plochy 0.19.1

- [x] Upgrade jednorázově nastaví automatický přehled jako úvodní plochu,
  přičemž původní sestavy včetně půdorysu zůstávají dostupné.
- [x] Tvorba dashboardu je viditelná i v základním režimu. Uživatel může
  upravit svoji plochu; správce spravuje všechny a jejich přiřazení.
- [x] Dlaždice automatických místností lze přetahovat a upravit jejich
  velikost a vzhled. Nové entity se doplňují i po uložení úprav.
- [x] První značka na plánku otevře výběr přímo; změna světla v Nastavení
  zachová pozici stránky.
- [ ] Dotykově ověřit na živé instalaci po vydání.

## Vlastní dashboardy 0.19.0

- [x] Čistá instalace nabídne přehled místností s živým obsahem z HA;
  přidání nové entity vyvolá obnovu modelu.
- [x] Správce vytváří, pojmenovává a maže libovolné plochy. Přiřazení
  jednomu dashboardu na účet je oddělené od technické role.
- [x] V editoru jsou šablony původních čtyř podob, prázdná plocha,
  automatický přehled a vložitelný interaktivní plánek.
- [x] Přehled lze po smazání jedním krokem obnovit. Poslední dashboard
  nelze smazat.
- [x] Upgrade zachovává původní čtyři plochy i osobní sestavy.
- [ ] Po vydání ověřit přiřazení účtu a editaci plánku v živém HA.

## Inspirace Panalume a editor dashboardů 0.18.0

- [x] Aktuální zdrojové kódy a licence Panalume prověřeny; porovnání a
  hranice integrace jsou v `docs/PANALUME_REVIEW.md`. Bez kopírování kódu.
- [x] Ke stávajícím mřížkovým dashboardům přibyl konfigurační panel,
  metadata formulářů v registru bloků, tažení velikosti po sloupcích
  a kopírování bloků. Mobil zůstává v jednom sloupci.
- [x] Vlastní HA Store drží omezenou historii Zpět/Znovu pro každou podobu
  plochy a účet. Rozmístění značek plánku se ukládá atomicky jako jedna změna.
- [x] Uložená plocha se přes HA událost obnoví na dalších obrazovkách
  téhož účtu, pokud právě nejsou v editoru.
- [x] Migrace při startu už neodstraňuje nové vlastnosti značek plánku.
- [ ] Vizuálně a dotykově ověřit editor v živém HA na telefonu i tabletu.

## Detail místnosti až po gestu 0.17.1

- [x] V běžném zobrazení obrázku nejsou pod plánkem stále vidět karty místností.
- [x] Detail se otevře jen akcí „Otevřít místnost“ na jednom ze tří gest
  značky místnosti; výchozí akce staré značky už detail neotevírá sama.
- [x] V režimu úprav jsou místnosti i jejich detaily dostupné pro nastavení
  vzhledu a obsahu, včetně prázdných místností.
- [ ] Ověřit na živém telefonu po aktualizaci.

## Značky plánku a mobilní kiosk 0.17.0

- [x] Značka místnosti i zařízení má volbu textu/ikony, čtyři základní velikosti,
  měřítko 50–250 % a přesnou polohu na obrázku.
- [x] Jedno klepnutí, dvojklepnutí a podržení lze samostatně mapovat na
  otevření místnosti či ovládání, povolenou akci zařízení, scénu, skript
  nebo pomocníka. Backend cíl i akci ověřuje vůči Home Assistantu.
- [x] Značka může sledovat stav jiné entity nebo převzít barvu světla.
- [x] Vypnutí kiosku ihned odebere styly ze skořápky HA i režim celého panelu;
  starší odpovědi nastavení změnu nepřepíšou.
- [ ] Ověřit na živém telefonu a nástěnném panelu po instalaci vydání.

## Použitelný plánek 0.16.0

- [x] Obrázek se vejde do dostupné šířky a výšky bez změny poměru stran;
  souřadnice značek se vztahují k jeho skutečně viditelné ploše.
- [x] Přímo u plánku je vstup do editoru. V nastavení dashboardu je
  tlačítko „Nastavit plánek“.
- [x] V editoru lze klepnout na obrázek a vložit značku místnosti nebo
  zařízení. Značky jdou přetáhnout a upravit text, ikonu, barvu a velikost.
- [x] Značka místnosti po klepnutí vybere detail místnosti pod plánkem.
- [ ] Vizuálně a dotykově ověřit na živé instalaci a nástěnném panelu.

## Seznam pomocníků 0.15.2

- [x] Podzáložka Pomocníci čte skutečné entity HA přes samostatné API;
  zobrazuje načítání, chybu i prázdný stav.
- [x] V seznamu jde otevřít dostupné ovládání; registrované pomocníky lze
  přejmenovat a přiřadit do místnosti.
- [x] Prázdný katalog průvodců pro nové pomocníky má jasný stav.
- [ ] Zakládání základních pomocníků (`input_boolean`, `input_number` atd.)
  vyžaduje samostatné bezpečné napojení. HA pro ně nevystavuje veřejné Python
  API ani config flow; přímý zápis do interního `.storage` je zakázaný.
- [ ] Ověřit seznam na živé domácnosti po aktualizaci.

## Oprava otevření Zařízení 0.15.1

- [x] Po kliknutí na hlavní Zařízení se vždy otevře podzáložka Zařízení;
  starší uložená volba Integrace už toto kliknutí nepřesměruje.
- [x] Obě síťově načítané podzáložky okamžitě zobrazí stav načítání.
- [ ] Změřit odezvu obou API na živé instalaci po aktualizaci.

## Zařízení, scény, skripty a hodiny 0.15.0

- [x] Omezena opakovaná příprava stejného modelu entit při jednom HTTP
  požadavku; katalog integrací se načítá až při přidávání nové integrace.
- [x] Zařízení ukazují stav načítání a seznam se vykresluje po dávkách.
- [x] Scénu lze vytvořit z vybraných zařízení bez závislosti na místnosti.
- [x] Skript lze vytvořit z pořadí povolených akcí, uložit do `scripts.yaml`,
  spustit přes HA a smazat, pokud vznikl v aplikaci.
- [x] Horní lišta zobrazuje živý čas a datum.
- [ ] Ověřit rychlost a nové editory ve skutečné domácnosti po instalaci.

## Výběr obrázku plánku z HA 0.14.2

- [x] Dialog plánku nabízí existující PNG, JPG a WEBP ze složek knihovny
  Média a `/config/www`; soubory lze hledat podle názvu a složky.
- [x] Backend omezuje výběr na nastavené složky, nepovoluje cestu mimo ně,
  ověřuje skutečný formát a limit 8 MB. Vybraný obrázek kopíruje do vlastního
  úložiště, aby fungoval stejně jako obrázek nahraný z počítače.
- [x] Nahrání z počítače zůstává k dispozici v druhé záložce.
- [ ] Ověřit výběr na živé instalaci HA s reálnými soubory v Média.

## Editor plánku 0.14.1

- [x] Automatický plánek a detail místnosti používají vlastní uložené
  dlaždice, knihovnu zařízení a stejný editor jako ostatní plochy.
- [x] Zóny místností lze přesouvat a měnit jejich název, ikonu, barvu a
  velikost. Úvod plánku lze také upravit.
- [x] Název a skutečné zařazení místnosti nadále spravuje Home Assistant;
  zde se upravuje pouze její podoba na dashboardu.
- [x] Místní DOM ověření vykreslení plánku a uložení změny dlaždice.
- [ ] Dotykové a vizuální ověření na živé instalaci HA.

## Přímý editor ploch 0.14.0

- [x] Odstraněny automatické neupravitelné plochy nad editorem.
- [x] Skutečné dlaždice zařízení se upravují přímo na ploše; při úpravě
  nemohou spustit akci v domácnosti.
- [x] Knihovna zařízení umožňuje hledání podle názvu a místnosti, filtr typu,
  přidání klepnutím a přetažení do mřížky.
- [x] Úvodní blok každé plochy a číselné ukazatele Přehledu HA lze samostatně
  přejmenovat, přesunout a upravit; dlaždice místností mají vlastní obsah.
- [x] Starší uložené sestavy zůstávají čitelné; výchozí sestavy se generují
  odděleně pro každou podobu plochy.
- [x] Lokální DOM ověření vykreslení a základních úprav tří ploch.
- [ ] Vizuální a dotykové ověření nové verze v živé instalaci HA.
- [x] Editor automatického plánku bez nahraného půdorysu.

Podklady a rozdíly proti Tesseře jsou v [TESSERA_INSPIRACE.md](TESSERA_INSPIRACE.md).

## Čtyři odlišné plochy 0.13.0

- [x] Chytrá domácnost: katalog s filtrováním typu a hledáním.
- [x] Domov: souhrn a přímé ovládání po místnostech.
- [x] Půdorys: automatický plánek bez nutnosti nahrát obrázek.
- [x] Přehled HA: metriky, upozornění a inventář.
- [x] Vlastní bloky a jejich editor zůstávají na každé ploše.
- [ ] Po instalaci ověřit všechny čtyři plochy v živém HA.

## Oprava 0.12.3 – mezipaměť frontendu

- [x] Po instalaci 0.12.2 byl na serveru nový `version.js`, ale prohlížeč
  stále zobrazoval 0.12.0. Cesta ke skriptům a stylům teď obsahuje verzi,
  takže prohlížeč načte celý nový balík.
- [x] V živém HA ověřena verze 0.12.3 a kliknutí myší na levé záložky.

## Oprava 0.12.2 – levá navigace v kiosk režimu

- [x] V HA 2026.9.3 reprodukováno: záložky jsou vidět, ale klikání
  zachytává průhledná vrstva `.sidebar-shell` nad panelem.
- [x] Kiosk schová tento obal uvnitř stínového stromu `ha-drawer` a při
  vypnutí režimu vrátí původní rozvržení.
- [x] Po instalaci 0.12.3 ověřeno kliknutí myší v živém HA.
- [ ] Dotykové ovládání ověřit na zařízení s dotykovým displejem.

## Oprava 0.12.1 – interakce editoru a osobní nastavení

- [x] V HA 2026.9.3 otevřena nainstalovaná 0.12.0 a prověřen kiosk režim.
- [x] Přesouvání dlaždic ověřeno v prohlížeči po opravě úchytů a výběru cíle.
- [x] Každý účet má výchozí plné zobrazení, osobní nastavení kiosku a vlastní
  přepnutí na základní ovládání.
- [x] Automatické seznamy scén, světel a upozornění lze upravit jako vlastní
  výběr; lze změnit i typ bloku.
- [ ] Po instalaci vydání 0.12.1 ověřit chování v živém HA pro další účet.

## Návrh 0.12.0 – čtyři upravitelné plochy

- [x] Ověřen vzhled nainstalované verze 0.11.0 v Home Assistantu 2026.9.3.
- [x] Chytrá domácnost, Domov, Půdorys a Přehled HA se přepínají na hlavní ploše.
- [x] Volba plochy a její rozvržení jsou osobní pro účet.
- [x] Editor jednotlivých vybraných entit a bodů plánku mění text, ikonu,
  barvu, entitu a velikost. Editor bloku mění text, ikonu, barvu a rozměry.
- [x] Větší dlaždice rozbalují dostupné ovládání; kamera využívá náhled z HA.
- [x] Vydanou verzi 0.12.0 otevřít v reálném HA a prověřit její rozhraní.
- [ ] Dopracovat individuální úpravy řádků stavu a dlaždic místností.
  Scény a další automatické seznamy lze od 0.12.1 převést na vlastní výběr.
**Fáze:** připravená oprava 0.12.1; po instalaci zbývá ověřit další účet

---

## Oprava 0.11.1

- [x] Osobní oblíbené, bloky, pořadí a body půdorysu se ukládají podle HA user ID.
- [x] Původní společná plocha zůstává výchozí, dokud si uživatel neuloží vlastní.
- [x] Správce přiděluje technickou roli; backend rozlišuje uživatele, technika a správce.
- [x] Běžný uživatel může měnit jen vlastní prezentaci, ne registry ani integrace.
- [x] V dokumentaci je vyjasněno, že Smarthome4u panel se do Lovelace nesynchronizuje.
- [x] Integrační testy v CI pro první commit opravy.
- [ ] Ověření na skutečné instalaci Home Assistantu.

Další krok: dokončit integrační ověření a potom postupně uzavírat ostatní
neověřené cesty ze seznamu níže. Export plochy do Lovelace (`lovelace_export`)
je samostatný budoucí úkol; nesmí zapisovat přímo do `.storage/lovelace*`.

---

## Kde se to dělá

| Co | Kde |
|---|---|
| Repozitář | https://github.com/Paulee196/Smarthome4u-HA |
| Lokální složka | `C:\Users\Pavel\Desktop\Claude\Smarthome4u-HA` |
| Závazné zadání | `docs/ZADANI.md` |
| Pravidla pro vývoj | `CLAUDE.md` |
| Napojení na HA | `docs/HA_COMPATIBILITY.md` |
| Aktuální kritická oprava | `docs/CLAUDE_DASHBOARD_FIX.md` |

---

## Upřesnění zadání, která už padla

**1. Jednoduchost je o ovládání, ne o počtu funkcí** (kapitola 1.1)
Smarthome4u musí umět všechno, co uživatel od domu potřebuje. Závazný seznam
je v kapitole 1.2 a nic z něj se nesmí vynechat.

**2. Žádné předávání do Home Assistantu** (kapitola 1.3)
Nikdy žádné tlačítko "Otevřít v Home Assistantu". Průvodce přidáním integrace
se vykresluje u nás. Jediná výjimka je přihlášení u poskytovatele služby.

**3. Nadstavba, ne doplněk** (kapitola 1.4)
Jako One UI nad Androidem. Po přihlášení uživatel vidí Smarthome4u, lišta
Home Assistantu je schovaná. Kvůli tomu je Smarthome4u integrace, ne doplněk -
z iframu by to nešlo.

---

## Hotovo

### Rozhraní (v0.1 - v0.3)

- [x] Pět sekcí: Domů, Místnosti, Scény, Automatizace, Zařízení
- [x] Spodní lišta na telefonu, levý panel od 900 px
- [x] Dlaždice v mřížce, 30 vlastních ikon, proužek úrovně
- [x] Přepínač Podle místností / Podle funkcí
- [x] Ovládací panel: stmívání, teplota bílé, barva, žaluzie, termostat,
      zámek, ventilátor, hlasitost, číselné vstupy, výběry
- [x] Správa místností a pater
- [x] Zařízení: seznam, detail, přejmenování, přiřazení
- [x] Scény: spuštění, uložení stavu místnosti, mazání
- [x] Automatizace: zapnutí, ruční spuštění, mazání, šest šablon
- [x] Integrace: vlastní katalog, průvodce přidáním, odebrání
- [x] Uvítací karta pro první spuštění

### Nadstavba (v0.4)

- [x] Přechod z doplňku na integraci v `custom_components/smarthome4u`
- [x] Vlastní panel přes `panel_custom`, bez iframu
- [x] Panel běží ve stínovém stromu - styly se navzájem neovlivňují
- [x] `takeover.js` schová lištu Home Assistantu
- [x] Přistání ve Smarthome4u po přihlášení
- [x] Volby integrace pro vypnutí obojího
- [x] Registry, služby a config flow přes Python API místo WebSocketu
- [x] Realtime přes spojení, které frontend HA už má otevřené
- [x] Automatizace a scény do YAML se standardním reloadem
- [x] CI instaluje skutečný Home Assistant a ověřuje importy
- [x] Hassfest kontroluje manifest
- [x] Testy spouští skutečný Home Assistant: otevřou průvodce, přidají
      integraci, ověří registraci panelu, zavolají API a zkusí zakázanou akci
- [x] Kontrola vypisuje skutečnou chybu jako anotaci, ne jen návratový kód

### Vzhled a ovládání (v0.5 - v0.9)

- [x] Designové proměnné v `tokens.css`, deklarované i na `:host` a `.shell`
      (na samotném `:root` se ve stínovém stromu nechytnou)
- [x] Pět předvoleb plochy: Přehled, Místnosti, Funkce, Nástěnný panel, Půdorys
- [x] Přehled mluví větami o stavu domu, ne jen mřížkou entit
- [x] Nástěnný panel je kontextový - karta se ukáže, jen když je co ukázat
- [x] Půdorys s vlastním obrázkem a body, které se umísťují přetažením
- [x] Režim technika a režim uživatele, přepínač v horní liště
- [x] Role správce podle vzoru Loxone: nastavuje jeden účet, ostatní jen ovládají
- [x] Režim úprav: přetahování prstem i myší, změna velikosti dlaždic
- [x] Často používané - vlastní plocha správce, skládá se po jednotlivých místech
- [x] Výběr zařízení s vyhledáváním podle názvu i místnosti
- [x] Editor automatizací KDYŽ / A ZÁROVEŇ / PAK
- [x] Skládačka automatizací v blocích
- [x] Kiosk režim: skrytí obou lišt Home Assistantu a roztažení do celé šířky
- [x] Nastavení aplikace včetně stavu Home Assistantu - verze, paměť, úložiště
- [x] Vydání na GitHubu se tvoří samo z tagu, HACS podle něj nabídne aktualizaci

### Plocha z bloků a motivy (v0.10 - v0.11)

- [x] Plocha je mřížka bloků: přetažení, odebrání, přidání z nabídky deseti druhů
- [x] Sloupce 1-4 a šířka bloku, na telefonu vždy jeden sloupec
- [x] Přejmenování bloku klepnutím na název
- [x] Dlaždice ve třech velikostech, velká s ovládáním uvnitř
- [x] Nabídka nad dlaždicí: velikost, vyměnit, odebrat
- [x] Uložené rozvržení drží registry ID, přežije přejmenování entity
- [x] Tři motivy: tmavý, světlý, podle Home Assistanta; barvy z webu smarthome4u.cz
- [x] Technický režim v Nastavení / Účet, řízený účtem

---

## Vyřešené potíže

**Invalid handler specified (0.4.0)** - Home Assistant importuje `__init__.py`
dřív než `config_flow.py`. Když import spadne, uživatel vidí jen tuhle hlášku
bez vysvětlení a v logu nemusí být nic užitečného.

Opraveno v 0.4.1: oba soubory na začátku importují jen jistoty, zbytek se
načítá až za běhu v `async_setup_entry`. Chybějící složka `frontend/` se hlásí
srozumitelně místo pádu. Každý krok spuštění píše do logu.

Testy v CI od té doby tenhle scénář ověřují na skutečném Home Assistantu.

**Proměnné vzhledu se nechytly (0.5.0)** - byly deklarované jen na `:root`.
Ve stínovém stromu `:root` neodpovídá ničemu, takže každá barva i rozměr
spadly na výchozí hodnotu prohlížeče. Proto rozhraní vypadalo špatně, i když
styly existovaly. Opraveno deklarací na `:root, :host, .shell`.

**Chybějící modul voluptuous_serialize (0.4.5)** - nejde s Home Assistantem
automaticky. Doplněno do `requirements` v manifestu a do CI přibyla kontrola,
která hlásí každý nedeklarovaný cizí import.

**Přetahování nefungovalo (0.8.1)** - `document.elementFromPoint()` vrací
ve stínovém stromu jen hostitelský prvek, takže se nikdy nenašlo místo pod
prstem. Opraveno přes `getRootNode().elementFromPoint()`.

**Kiosk režim nechával pruh vlevo (0.8.2)** - lišta zmizela, ale panel se
do uvolněného místa neroztáhl. Hádání proměnných Home Assistantu nikam
nevedlo. Opraveno měřením: panel si zjistí `getBoundingClientRect().left`
a o tu hodnotu se posune záporným okrajem, šířku vezme z `window.innerWidth`.
Přeměří se po 100, 400 a 1200 ms a při změně velikosti okna.

**HACS ukazoval hash commitu (0.4.4)** - HACS čte čísla verzí z vydání, ne
z tagů. Přidán `release.yml`, který z tagu `v*` vytvoří vydání.

**Hláška o JSON místo chyby (0.9.3)** - když Home Assistant odpověděl
něčím jiným než našimi daty, spadlo to na `JSON.parse` a zákazník viděl
anglický výpis z prohlížeče. Odpověď se teď rozebírá opatrně a každý stav
má svoji českou větu. Vypršelý token se navíc obnoví a požadavek zopakuje,
po výpadku se aplikace vrací sama.

**Posuvník u navigace (0.9.4)** - postranní pruh měl `height: 100vh`,
ale panel nedrží celé okno. Pruh přetekl svou plochu a dostal vlastní
posuvník. Vypadalo to jako chyba kiosk režimu, byla to chyba ve vzhledu.
Opraveno přes `align-self: stretch` a `max-height`.

**Kiosk podruhé (0.9.4)** - měření a záporný okraj panel sice srovnaly,
ale tím trčel ven ze své plochy a hostitel kolem něj vykreslil vodorovný
posuvník. Teď je panel v kiosku `position: fixed; inset: 0`, takže na
rozvržení Home Assistantu nezáleží. Měření zůstalo jako pojistka pro
případ, že by předek vytvořil vlastní vztažný rámec.

**Odznak spojení (0.9.3)** - ukazoval „Připojeno / Bez spojení" a nikomu
neřekl, s čím se aplikace spojuje. Odstraněn. Aplikace běží v prohlížeči,
Home Assistant doma na krabičce, ven z domu nejde nic - odznak k tomu nic
nepřidal. Když něco nehraje, řekne se to větou.

## Ověřeno na reálném Home Assistantu

Pavel má nadstavbu nainstalovanou přes HACS a hlásí zpět. Potvrzené věci:

- [x] Integrace se přidá a panel se objeví v nabídce
- [x] Lišta Home Assistantu se schová
- [x] Po přihlášení se otevře Smarthome4u
- [ ] Vypnutí voleb v Možnostech vrátí lištu zpět
- [x] Načtení místností, zařízení a stavů
- [x] Realtime - fyzický vypínač na zdi se projeví v rozhraní
- [ ] Ovládací panel u světla, žaluzie, termostatu a zámku
- [ ] Vytvoření a přejmenování místnosti
- [ ] Přejmenování zařízení a přiřazení do místnosti
- [ ] Katalog integrací se načte a jde v něm hledat
- [ ] Průvodce přidáním integrace projde celý (zkusit MQTT nebo Shelly)
- [ ] Uložení scény ze stavu místnosti
- [ ] Vytvoření automatizace ze šablony
- [ ] Odebrání integrace

### Nejpravděpodobnější místa problémů

1. **`takeover.js`** - sahá do stínového stromu Home Assistantu. Selektory se
   mohou lišit podle verze. Nejhorší následek: lišta zůstane vidět.
2. **Zápis do `automations.yaml`** - pokud `configuration.yaml` nemá
   `automation: !include automations.yaml`, automatizace se nenačtou.
3. **Katalog integrací** - `async_get_integrations` načítá stovky manifestů.
   Může to při prvním otevření chvíli trvat.

---

## Vědomě neuděláno

| Co chybí | Proč / kdy |
|---|---|
| Pomocníci typu `input_boolean`, `input_number`, `input_select` | Home Assistant je neumí založit přes průvodce, jen přes svoje rozhraní. Jediná věc ze zadání, která zatím nejde. |
| Úprava složité automatizace | Čte se, spouští a vypíná. Přepsat ji editorem by ji zjednodušilo a o něco přišla. |
| Volné propojování bloků drátem | Skládačka jde zatím shora dolů. Dráty jako v Node-RED až bude jasné, že jsou potřeba. |
| Odebrání jednotlivého zařízení | Jen celá integrace - nevratná operace patří tam, kde je celý kontext. |
| Logo a ikona | Čeká na Pavla. |
| Role user / technician / admin a rozdělení oprávnění | Zadání v docs/CLAUDE_DASHBOARD_FIX.md, body 5. Zatím jen správce a ostatní. |

---

## Rozhodnutí, která už padla

| Rozhodnutí | Proč |
|---|---|
| Integrace místo doplňku | Z iframu nejde schovat lišta ani přistát po přihlášení |
| Panel ve stínovém stromu | Styly HA a naše se nesmí ovlivňovat |
| Bez vlastní cache modelu | HA je zdroj pravdy, čte se živě při každém požadavku |
| Realtime přes spojení HA | Druhé spojení by bylo zbytečné |
| Čistý HTML/CSS/JS frontend | Žádný build krok, rychlé na levném tabletu |
| Automatizace jen ze šablon | HA Automation API není stabilní smlouva |
| Zápis do YAML, ne do .storage | Stejná cesta, jakou používá editor HA |
| Odebrání zařízení přes integraci | Nevratná operace patří tam, kde je celý kontext |

---

## Co se čeká na Pavlovi

- [ ] Projít pět předvoleb plochy a říct, která je pro zákazníky výchozí
- [ ] Vyzkoušet režim úprav - výměnu zařízení a pořadí dlaždic
- [ ] Dodat logo a ikonu
- [ ] Rozhodnout, jestli chceme Smarthome4u zveřejnit v HACS

---

## Další krok

Nejdřív opravit kritickou produktovou smlouvu v
`docs/CLAUDE_DASHBOARD_FIX.md`: stabilní reference místo `entity_id`, rozdělení
rolí uživatel/technik/admin a jasnou navaznost Smarthome4u dashboardu na Home
Assistant. Teprve potom doladit vzhled podle zpětné vazby a pak v1.0: audit
webu smarthome4u.cz pro finální barvy, logo a ikona.

## 0.21.0
Editor je dostupný z nabídky dashboardů. Přibyly vlastní cíle gest, potvrzení akcí, doplňková entita, ikony ha-icon, mobilní změna velikosti karty a lokální preference vybrané plochy. Zdroje loga jsou https://smarthome4u.cz/wp-content/uploads/2025/02/logo-480x100.png a https://smarthome4u.cz/wp-content/uploads/2026/03/jen-logo-150x150.png. Kontrola gest v prohlížeči se spouští pomocí node scripts/check_gestures.cjs.
