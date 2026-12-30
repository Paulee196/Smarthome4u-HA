# Historie verzí

Formát vychází z [Keep a Changelog](https://keepachangelog.com/cs/1.1.0/).

## [0.21.0]

- V nabídce ploch v horní liště zvolte **Upravit plochu**. V běžném režimu nejsou vidět nástroje editoru.
- Pro klepnutí, dvojklepnutí a podržení můžete samostatně vybrat cíl, akci, hodnotu a potvrzení. Pro složitější postupy vyberte skript Home Assistantu. Gesta na pozadí bloku neovládají jeho vnitřní tlačítka.
- Karty zařízení mají volitelnou doplňkovou entitu a náhled detailu přes tři tečky. Lze použít názvy ikon jako `mdi:thermometer` nebo ikony ze sad načtených ve frontendu Home Assistantu.
- Na telefonu lze měnit rozměry karty zařízení tažením za pravý dolní roh. Prohlížeč si pamatuje zvolenou plochu podle účtu a šířky obrazovky.
- Horní lišta používá logo SmartHome4U a barvy webu. Logo je dostupné lokálně bez připojení k webu.

Po aktualizaci restartujte Home Assistant a znovu načtěte panel. Před změnami doporučujeme zálohu.

## [0.20.19]

Při aktualizaci z 0.19.16 získáte také nový výběr zařízení podle místnosti
a typu, přehlednější zobrazení čidel, úpravy velikosti karet na mobilu
a nastavení akcí pro klepnutí, dvojklepnutí a podržení.

- Nadstavba respektuje oprávnění HA ke čtení i ovládání zařízení. Služby dostávají identitu přihlášeného uživatele.
- Výchozí účet upravuje vlastní plochu. Roli technika je třeba přidělit znovu. Zásahy do konfigurace navíc vyžadují správce HA.
- Obrázek půdorysu se načítá po přihlášení. Po aktualizaci restartujte HA.
- Kontroly GitHubu ověřují konfigurace editorů, závislosti a zdroj vydání.

## [0.20.18]

- Po volbě „Jedno zařízení“ se nejdřív otevře výběr zařízení. Seznam lze
  zúžit podle místnosti a typu. U položek jsou vidět hodnoty nebo stavy.
- Po výběru se ukáže náhled s vlastním názvem a tlačítko pro přidání.
  Výběr lze změnit bez uložení a bez ovládání zařízení.
- Hodnoty čidel, zapnutá zařízení a typy karet mají odlišné označení.
  Ručně zvolené barvy zůstávají zachované.

## [0.20.17]

- Změny stavů se stahují hromadně nejvýš jednou za vteřinu. Rychle se měnící
  senzory výkonu a proudu už Home Assistant tolik nezatěžují.

## [0.20.16]

- Stav domu už nepočítá jako světla obrazovky tabletů (browser_mod).
  Kontrolku na čidle jde jedním klepnutím přeřadit v Nastavení / Co je světlo.
- Zařízení mají celé názvy („Světlo 1 ložnice“ místo „Světlo“).
- Detail místnosti je rozdělený na Světla, Vypínače, Čidla a další skupiny.
  Nedostupná zařízení jsou sbalená na konci. Na ploše se nezobrazují.
- Panel stahuje změny jen u zařízení, která jsou právě vidět. Méně zatěžuje
  Home Assistant.
- Seznamy zařízení a integrací si panel na minutu pamatuje. Při dlouhém
  načítání vysvětlí, proč to trvá.
- Systémové součásti (zálohy, analytika…) jsou zvlášť a nedají se smazat.
  Zařízení ukazují místo kódů výrobce název systému.
- Automatizace mají přepínač zapnuto/vypnuto, klepnutím na název se otevřou.
- Čísla česky („8,84 kWh“), hodnota čidla je větší než jeho název.
- Srozumitelnější pojmy: Hodnoty místo Pomocníci, Postupy místo Skripty,
  v editoru všude „karta“.
- Lepší kontrast textu ve světlém motivu, větší popisky spodní lišty,
  skutečné přepínače, náhrada za nedostupný obraz z kamery.
- Úvodní karta, která jen opakuje název plochy, se mimo úpravy nevykresluje.

## [0.20.6]

- Klepnutí na senzor otevře informace v Home Assistantu. Dvojklepnutí
  zobrazí detail smarthome4U a podržení otevře informace v HA.
- U dlaždic zařízení v editoru lze nastavit každé gesto zvlášť.

## [0.20.5]

- Na telefonu lze otevřít editor i z režimu Jednoduše a přímo v něm
  upravovat místnosti a zařízení. Horní lišta nabízí i výběr ploch.
- Při vypnutém kiosku má mobilní záhlaví tlačítko pro menu Home Assistantu.
  Po návratu do aplikace se nastavení kiosku znovu načte pro daný účet.

## [0.20.4]

- Kliknutí na zařízení při úpravách otevře jeho rozměry. Dlaždice má
  tlačítko Velikost a úchyt vpravo dole. U dvojice v místnosti se při
  rozšíření jedné dlaždice podle potřeby zúží druhá.

## [0.20.3]

- Šířka upravované místnosti se zastaví u pravého okraje řádku.
- Tlačítkem ↔ lze změnit šířku i výšku zařízení tažením nebo zadáním rozměrů.

## [0.20.2]

- V automatických místnostech má každý pokoj vlastní šířku a výšku.
  Velikost lze nastavit v panelu nebo tažením za roh. Výchozí výška
  odpovídá obsahu místnosti.

## [0.20.1]

- Při úpravách zůstává stránka na místě i po automatickém uložení.
  Připojení nové entity už nepřekreslí rozepsaný formulář.
- Na počítači se vlastnosti vybrané karty zobrazují vedle plátna.
  Před ukončením editor počká na dokončení ukládání.

## [0.20.0]

- Jednoduché ovládání na kartách Domů a Místnosti, hledání bez diakritiky,
  živé stavy a samostatná tlačítka pro zapnutí a vypnutí.
- Neupravený Přehled domácnosti začíná v jednoduchém zobrazení. Volba
  zobrazení se ukládá pro účet a plochu v tomto prohlížeči.

## [0.19.25]

- Stav domu zachovává tři řádky ve svislém rozložení. Při změně rozměrů
  se přizpůsobí velikost textu, ikon a mezer.
- Vydání panelu používají samostatný název webového prvku. Pokud otevřený
  panel při načtení dat zjistí jinou verzi serveru, nabídne nové načtení.

## [0.19.24]

- Stav domu při změně velikosti zachovává celý přehled i ovládání na kartě.
  Výška se přizpůsobuje textu a na telefonu se použije stejná karta.

## [0.19.23]

- Kompaktní karta scény, skriptu nebo tlačítka pojmenuje dostupnou akci
  a nabídne ji také v detailu.

## [0.19.22]

- Zmenšený Stav domu zobrazuje živé počty a otevírá celý přehled.
- Kompaktní karta jednoho zařízení má vlastní stav a akce. Z detailu
  světla se přímo nastavuje jas, bílá nebo barva podle schopností světla.

## [0.19.21]

- Automatické místnosti v editoru zobrazují stejně dlouhý náhled jako hotový
  dashboard. V nastavení místnosti lze rozbalit a upravit i zbývající zařízení.

## [0.19.20]

- Editor na počítači používá stejnou šířku plátna jako hotový dashboard.
  Náhled při změně velikosti dál ukazuje obsah a rozměry lze zadat najednou.
- Telefon má zvýrazněné tlačítko pro přidání a samostatný katalog s hledáním,
  kategoriemi a potvrzením před vložením karty.

## [0.19.19]

- Panel se zobrazí až po načtení obou stylů. Při výpadku načítání nabídne
  opakování. Styly zůstávají dostupné i pro nedávné verze panelu v mezipaměti.
- Ručně nastavený rozměr na počítači může začínat na 5 % šířky plochy
  a 64 px výšky. Pokud se obsah nevejde, karta se otevře tlačítkem.
- Na telefonu lze u každé karty zvolit celou kartu nebo kompaktní tlačítko.

## [0.19.18]

- Telefon má v režimu úprav tlačítka **Přidat kartu** a **Karty na ploše**
  nad seznamem. Kartu lze otevřít k úpravě a přemístit tlačítky Výš a Níže.
- Nastavení a karty na počítači se posouvají společně se stránkou. Obsah
  volných karet se promítne do dostupné výšky plátna.
- V katalogu lze hledat podle názvu karty. Ve výběru zařízení funguje i
  hledání místnosti a v úpravách je zobrazená aktuální verze panelu.

## [0.19.17]

- Katalog plochy nabízí nastavení a náhled před vložením karet Oblíbená
  zařízení, Rychlé scény a Závlaha a nádrž.
- Oblíbená zařízení i rychlé scény mají vlastní pořadí v každé kartě.
  Rychlé scény podporují vybrané scény a skripty Home Assistanta.
- Karta závlahy čte hladinu a volitelně stav řízení, důvod blokování nebo
  potvrzený termín. Ovládání závlahy zajišťuje stávající rozhraní.

## [0.19.16]

### Opraveno

- Editor volné plochy používá pro přidávání karet jediný katalog v panelu
  Přidat. Dvě duplicitní tlačítka, která jen otevírala už vybranou záložku,
  byla odstraněna.
- Prázdná plocha ukazuje stručný pokyn, kde vybrat první kartu. Na telefonu
  je katalog dostupný rozbalením spodního panelu.

### Kontrola

- Ověřeno v živém HA, že výběr karty v katalogu ji uloží na plochu; testovací
  karta byla následně odstraněna.
- Automatický DOM test ověřuje jedinou cestu přidání, uložení karty a panel
  při šířce telefonu 350 px.

## [0.19.15]

### Přidáno

- Nový výchozí Přehled ukazuje stav domácnosti, scény a automaticky naplněné
  místnosti se zařízeními z Home Assistanta. Vlastní uložené plochy zachovává.
- Blok automatických místností má v editoru čtyři podoby: mřížku, boční výběr
  pokoje, kompaktní seznam a zobrazení jedné místnosti s posouváním.
- Každý pokoj ukazuje aktuální stav světel a dovoluje je jedním tlačítkem
  zhasnout. Scény ve výchozím Přehledu mají krátké akční karty.

### Opraveno

- Počet rozsvícených světel má správný český tvar. Úzký telefon skládá
  karty v režimu jedné místnosti do jednoho sloupce.

### Kontrola

- DOM test prověřuje všechny čtyři podoby místností, přepínání pokoje v bočním
  seznamu a volání akce pro zhasnutí světel přes existující HA API.

## [0.19.14]

### Opraveno

- Karta místnosti v přehledu otevře přímo zařízení vybrané místnosti.
- Velké dlaždice světel a spínačů už nevypisují technické `null`.
- Přehrávač nabízí jen akce podporované zařízením a podle stavu rozlišuje
  Přehrát a Pozastavit. Doplňuje předchozí/další skladbu a zapnutí televize,
  když je HA podporuje. Pokud HA nehlásí žádnou akci, karta to vysvětlí.
- Ovládání nedostupného zařízení je zablokované v dlaždici i v detailu.
- Ovládání teploty se ukazuje jen u termostatu s cílovou teplotou; opakované
  stisknutí `+`/`−` mění hodnotu po každém stisku.
- Karta chybějícího zařízení zůstává vidět s vysvětlením.

### Kontrola

- Automatický test vykreslí běžné typy dlaždic a bloků, ověří texty,
  ovládání médií, nedostupné zařízení, místnost a teplotu.

## [0.19.13]

### Opraveno

- Režim úprav ukončuje jediné tlačítko se zatržítkem v hlavičce.
- Dlaždice lze přetáhnout mezi kartami zařízení a místnostmi automatického
  Přehledu, i když má zdrojová sekce více položek. Při tažení se zvýrazní
  cíl a obsah se u okraje posouvá.
- Přesun se ukládá jako jedna změna dashboardu včetně pořadí, velikosti
  a vzhledu dlaždice. Přiřazení zařízení k oblasti v HA se nemění.

## [0.19.12]

### Změněno

- Editor na úzkém telefonu otevírá rovnou telefonní rozložení s náhledem
  širokým nejvýše 350 px.
- Vlastnosti karty jsou ve sbalitelném panelu nad spodní navigací; náhled
  zůstává dostupný i při úpravách.
- Kartu lze dotykem vybrat a stránku běžně posouvat. Přesun má samostatný
  úchyt, změna velikosti větší dotykové cíle v rozích. Tlačítka dlaždic
  se na úzké kartě skládají do dvou sloupců. Akce editoru jsou ve dvou
  řadách; Přidat prvek zůstává v horní liště a v panelu editoru.

## [0.19.11]

### Opraveno

- Knihovna zařízení už nezabírá prostor uvnitř náhledu karty místnosti
  nebo vybraných zařízení. Zobrazuje se pod nastavením ve vedlejším panelu,
  včetně místností automatického Přehledu.
- Zařízení lze z knihovny přidat klepnutím nebo přetáhnout na kartu.
  Náhled karty při úpravách ukazuje její vybrané dlaždice.

## [0.19.10]

### Opraveno

- Karta „Právě hraje“ obsahuje ovladatelné přehrávače. Při nečinnosti
  nabídne dostupné přehrávače a při přehrávání upřednostní aktivní.
- V nastavení karty lze vybrat konkrétní přehrávač a nastavit, zda klepnutí
  otevře detail nebo spustí či pozastaví přehrávání. Název skladby se
  aktualizuje spolu se stavem Home Assistanta.
- Prázdné popisky v editoru vzniklé přesunutými překlady jsou obnovené:
  záložka Karta, kopírování, výběr bloku a nápověda.
- CI kontroluje syntaxi JavaScriptu a existenci používaných překladů.

## [0.19.9]

### Opraveno

- Prázdný blok pro vlastní výběr zařízení už po ukončení úprav nemizí.
  Na ploše vysvětluje, že do něj zatím nebylo přidáno žádné zařízení.
- Editor odlišuje knihovnu dostupných zařízení od zařízení skutečně vložených
  do bloku. Když vybraná zařízení nejsou v HA dostupná, blok to oznámí.
- Plocha se skrytými dynamickými bloky ukáže vysvětlení místo prázdné obrazovky.

## [0.19.8]

### Opraveno

- Při úpravě dashboardu je přidání prvku dostupné přímo z lišty i z plátna.
  Obě tlačítka otevřou nabídku v pravém panelu bez ohledu na jeho aktuální záložku.
- Nabídka prvků ukazuje ikonu a krátký popis, aby bylo jasné, co se na plochu přidá.

## [0.19.7]

### Opraveno

- Tlačítka historie úprav dashboardu mají viditelné popisky „Zpět“ a
  „Znovu“. Jsou deaktivovaná, když pro daný směr není uložená změna.
- Nápověda editoru popisuje aktuální přesouvání karet a úchyty na jejich
  okraji.

## [0.19.6]

### Upraveno

- Přepínač dashboardů a tlačítko pro vytvoření nového zmizely z plochy.
  Dashboardy jsou v levém panelu; na telefonu je jejich výběr v hlavičce.
- Nový dashboard se vytváří v Nastavení. Nabídka doplňuje příklady pro
  energii, kamery, vysavač a půdorys.
- Staré nepoužité předpřipravené plochy se jednorázově odstraní ze seznamu.
  Ručně upravené sestavy se zachovají jako vlastní plochy.
- Každou plochu včetně posledního Přehledu lze přejmenovat nebo smazat.
  Pokud nezůstane žádná, aplikace nabídne vytvoření nové v Nastavení.
- Z hlavičky zmizela značka a verze, hodiny jsou větší. Je-li v HA dostupná
  entita počasí, zobrazí se vedle nich místní počasí a případně její
  uložená předpověď. Verze zůstává v Nastavení / Systém.

## [0.19.5]

### Upraveno

- Úprava dashboardu má jediné tlačítko s tužkou v pravém horním rohu;
  při úpravách se mění na potvrzení dokončení.
- Nastavení je poslední položkou navigace, na počítači na spodním konci
  postranního panelu.
- Scény, skripty a automatizace jsou pod jednou položkou navigace.
  V technickém režimu se přepínají dvěma záložkami; původní odkaz na
  automatizace zůstává funkční.

## [0.19.4]

### Přidáno

- Volné plátno s osmibodovou změnou rozměrů, přichytáváním po 10 px a
  zarovnáním k sousedním kartám. Rozložení lze upravit samostatně pro
  telefon, tablet a počítač.
- Pravý panel editoru s kartami Přidat, Karta, Rozložení, Plochy a Motiv.
  Vlastnosti vybrané karty jsou rozdělené na obsah, vzhled, akce a velikost.
- Samostatná karta entity Home Assistanta; lze jí přiřadit jinou entitu,
  změnit text, ikonu, barvu, rozměry a chování při klepnutí.

### Zachováno

- Původní rozvržení se při prvním otevření promítne na volné plátno bez
  okamžitého přepsání uloženého dashboardu. Mobilní pohled bez vlastního
  rozložení používá pořadí karet ve sloupci.

## [0.19.3]

### Opraveno

- Účty ve výchozím plném režimu mohou upravovat společný Přehled a další
  sdílené plochy. Tlačítko úprav je přímo nad dashboardem.
- Vybraný blok otevírá nastavení v pravém panelu. Úchyt v pravém dolním rohu
  mění šířku a výšku přímo na ploše, výška se ukládá v pixelech.
- V panelu lze měnit velikost textu a výšku bloku s okamžitým náhledem.
- Pokoj v automatickém Přehledu má vlastní nastavení názvu, šířky a textu;
  pořadí pokojů lze měnit tažením.
- Přehled používá jemnější čtyřsloupcovou mřížku. Staré dvousloupcové
  rozvržení si zachová poměr šířek. Nová prázdná plocha začíná čtyřmi sloupci.

## [0.19.2]

### Opraveno

- Starý půdorys se po aktualizaci nezobrazuje jako samostatný dashboard.
  Obrázek, značky a detaily místností zůstávají uložené pro vložení plánku
  do libovolné vlastní plochy.
- Přehled domácnosti se otevírá při každém novém spuštění aplikace, dokud
  jej uživatel nesmaže. Přepnutí plochy během práce zůstává zachované.
- Šablonu půdorysu a blok plánku lze vložit i do vlastní plochy uživatele;
  společný obsah plánku nadále upravuje správce.

## [0.19.1]

### Opraveno

- Po aktualizaci se jako úvodní plocha jednorázově otevře automatický přehled
  Home Assistanta; původní půdorys zůstane dostupný jako samostatná plocha
  a šablona pro nové dashboardy.
- Nový dashboard lze založit z Domů i z Nastavení také v základním režimu.
  Každý účet smí upravit své vlastní plochy; přiřazení ploch ostatním účtům
  dál spravuje hlavní správce.
- Tlačítko první značky na plánku otevře přímo výběr značky a polohy.
- Změna zařazení světla už znovu nekreslí Nastavení a neposouvá stránku.
- Automatický přehled má upravitelné dlaždice v místnostech. Jejich pořadí,
  velikost a vzhled se ukládají, nové entity z HA se dál samy doplňují.

## [0.19.0]

### Změněno

- Nová instalace začíná jedním přehledem podle místností Home Assistanta.
  Nové entity se do něj přidávají automaticky.
- Správce může vytvořit libovolný počet dashboardů, vybrat výchozí šablonu,
  přejmenovat nebo smazat plochu a přiřadit ji jednotlivým účtům.
- Plánek lze vložit jako blok do vlastní plochy a dále upravovat jeho značky
  a detail místností. Automatický přehled lze po smazání obnovit v Nastavení.
- Při aktualizaci se původní čtyři podoby zachovají jako dashboardy; odlišné
  osobní sestavy se převedou na vlastní plochy a přiřadí původním účtům.

## [0.18.0]

### Přidáno

- Editor dashboardů má pracovní plochu a panel nastavení vybraného bloku.
  Formulář se skládá podle typu bloku z metadat stávajícího registru.
- Bloky lze tažením úchytu roztáhnout po sloupcích a změnit jejich výšku;
  sousední bloky se v mřížce samy přeskládají. Blok lze zkopírovat.
- Zpět a Znovu vrátí až 20 změn každého dashboardu. Historie je uložená
  v osobním úložišti Home Assistanta a zahrnuje také značky půdorysu.
- Otevřený dashboard se po úpravě na jiné obrazovce stejného účtu obnoví
  přes existující připojení Home Assistanta.

### Opraveno

- Migrace uloženého plánku při startu zachovává měřítko, zobrazení,
  zvýraznění a nastavené akce značek.
- Přetahování nevytváří při opakovaném vykreslení trvalé posluchače pohybu
  ukazatele na okně.

## [0.17.1]

### Změněno

- Pod obrázkem plánku se místnosti trvale nezobrazují. Detail vybrané místnosti
  se otevře pouze gestem, kterému je v editoru přiřazena akce „Otevřít místnost“.
- Při úpravě plánku zůstává dostupný seznam místností a editor jejich detailů,
  včetně místností bez zařízení. Otevřený detail lze zase zavřít.

## [0.17.0]

### Přidáno

- Na plánku lze pro každou značku nastavit ikonu nebo text, velikost a přesnou
  polohu. Jedno klepnutí, dvojklepnutí a podržení mají vlastní akci a cíl.
- Značky umí ovládat zařízení, spustit scénu či skript a reagovat na stav nebo
  aktuální barvu světla. Cílem může být také pomocník Home Assistanta.

### Opraveno

- Vypnutí kiosk režimu se na telefonu projeví ihned. Starší odpověď serveru
  už znovu nezapne právě vypnutý režim a při nedostupném nastavení se
  rozhraní Home Assistanta neschovává.

## [0.16.0]

### Přidáno

- Plánek se přizpůsobí šířce i výšce obrazovky a zachová přesné umístění značek.
- Na obrázek lze klepnout a vybrat místnost nebo zařízení pro dané místo.
  Značky lze přesouvat, upravit jejich text, ikonu, barvu a velikost.
- Značka místnosti otevře její ovládací detail pod plánkem.
- Přímý vstup do editoru plánku je na dashboardu i v Nastavení.

## [0.15.2]

### Opraveno

- Podzáložka Pomocníci ukazuje skutečné pomocníky z Home Assistanta, včetně
  nepřiřazených do místnosti. Při načítání ukazuje průběh a při chybě zprávu.
- Pomocníky lze otevřít a ovládat. Položky v registru lze přejmenovat a
  přiřadit do místnosti.
- Prázdný katalog průvodců pro založení pomocníka už zobrazuje vysvětlení.

## [0.15.1]

### Opraveno

- Hlavní položka Zařízení vždy otevře seznam zařízení. Dříve si pamatovala
  naposledy otevřené Integrace, takže kliknutí působilo jako pomalé načítání
  zařízení.
- Zařízení i Integrace ihned ukazují viditelný stav načítání.

## [0.15.0]

### Přidáno

- Horní lišta ukazuje aktuální čas a datum a průběžně je obnovuje.
- Scénu lze vytvořit z konkrétních zařízení, včetně nezařazených do místnosti.
- V sekci Scény lze sestavit skript s více kroky, změnit jejich pořadí,
  spouštět jej a smazat skript vytvořený aplikací.

### Zrychleno

- Model domácnosti počítá viditelné entity a místnosti při jednom požadavku
  jen jednou. Seznam Integrace už kvůli zobrazení nenačítá celý katalog.
- V Zařízeních se položky vykreslují po dávkách, takže první jsou vidět dříve.

## [0.14.2]

### Přidáno

- Plánek lze vybrat ze složek knihovny Média Home Assistanta nebo z `/config/www`.
  V dialogu lze soubory prohledat; nahrání z počítače zůstává dostupné.
- Vybraný obrázek se bezpečně zkopíruje do úložiště plánku, takže funguje i
  při běžném zobrazení dashboardu bez přístupu k souborům médií.

## [0.14.1]

### Přidáno

- Automatický plánek místností má upravitelné zóny a vlastní dlaždice
  zařízení. Zóny lze přesouvat, přejmenovat a měnit jejich ikonu, barvu
  a velikost.
- Úvod plánku lze upravit jako ostatní úvodní bloky.

## [0.14.0]

### Změněno

- Dlaždice jsou přímo součástí upravitelné plochy. Editor ukazuje jejich
  skutečný vzhled a dostupné ovládání, zatímco během úprav blokuje akce.
- Zařízení lze přidat z knihovny hledáním, klepnutím nebo přetažením.
- Chytrá domácnost má filtrovatelnou mřížku, Domov skupiny místností a
  Přehled HA samostatně upravitelné ukazatele.
- Úvodní bloky dashboardů lze upravit stejně jako ostatní bloky.

### Opraveno

- Zmizela oddělená automatická část dashboardu, kterou nešlo přizpůsobit.

## [0.13.0]

### Změněno

- Chytrá domácnost má samostatný katalog zařízení s filtrem typu, hledáním
  podle názvu a místnosti a rychlým ovládáním.
- Domov zobrazuje přívětivý souhrn a ovládání vybrané místnosti přímo na ploše.
- Přehled HA ukazuje živé metriky, upozornění a inventář podle typů.
- Půdorys funguje i bez nahraného obrázku jako automatický plánek místností.
- Každá plocha má pod hlavní částí vlastní upravitelné bloky.

## [0.12.3]

### Opraveno

- Aktualizace přes HACS načte novou verzi všech skriptů a stylů panelu,
  i když měl prohlížeč předchozí verzi uloženou v mezipaměti.

## [0.12.2]

### Opraveno

- Levá navigace zůstává v kiosk režimu klikací i v Home Assistantu 2026.9.
  Nový průhledný obal postranní lišty HA ji již nepřekrývá.

## [0.12.1]

### Opraveno

- Přesouvání bloků a dlaždic myší i dotykem přes viditelný úchyt.
- Kiosk režim, úvodní stránka a velikost ovládání se ukládají ke konkrétnímu účtu.
- Výchozí plné zobrazení pro každý účet; přepnutí na základní ovládání
  zůstává uložené jen pro daný účet a relaci prohlížeče.
- Úprava obsahu automatických bloků scén, světel a upozornění je převede na
  vlastní výběr s editovatelnými dlaždicemi. Typ bloku lze změnit v editoru.
- Změny systémového správce se kontrolují před zápisem osobního nastavení.

## [0.12.0]

### Přidáno

- Čtyři volitelné podoby plochy: kompaktní Chytrá domácnost inspirovaná Tuya,
  klidnější Domov inspirovaný Google Home a Apple Home, Půdorys a Přehled HA.
- Samostatný vzhled dlaždic a bodů na plánku: název, ikona, barva a velikost.
  Bloky mají vlastní název, ikonu, barvu, výšku a šířku.
- Náhled kamery na dlaždici a v jejím detailu, pokud jej entita poskytuje.

### Změněno

- Volba podoby plochy se ukládá ke konkrétnímu účtu. Staré rozvržení
  Nástěnného panelu se zobrazí v Přehledu HA.
- Široké bloky se na desktopu roztáhnou na zvolený počet sloupců.

## [0.11.1]

### Opraveno

- Každý člen domácnosti si může upravit vlastní plochu, pořadí místností,
  oblíbené položky a body půdorysu bez změny plochy ostatních účtů.
- Správce může účtu přidělit technickou roli. Technik spravuje dům,
  systémová nastavení a role zůstávají správci.
- Dokumentace nyní uvádí správnou minimální verzi Home Assistantu a jasně
  popisuje vztah vlastní plochy k dashboardu Lovelace.

## [0.11.0]

### Přidáno

- Světlý a tmavý motiv. V Nastavení / Vzhled jsou čtyři volby: podle
  Home Assistanta (výchozí - světlý nebo tmavý podle toho, jak běží HA),
  vždy světlý, vždy tmavý, a motiv Home Assistanta, který převezme barvy
  přímo z motivu nastaveného v HA. Volba platí pro zařízení, ne pro účet.
- Barvy z webu smarthome4u.cz: tyrkysová, fialová z loga, tmavošedý text.
  Dosud byly dočasné.
- Plocha má sloupce. V úpravách se přepíná 1 až 4, na telefonu je vždy
  jeden. Každý blok má vlastní šířku - přes kolik sloupců sahá.
- Bloky jdou přejmenovat. Klepnutím na název v režimu úprav.
- Dlaždice mají tři velikosti. Malá je jen ikona a název. Velká má
  ovládání přímo v sobě - stmívání, polohu žaluzie, teplotu, hlasitost -
  bez otevírání detailu. Velikost se volí klepnutím na dlaždici v úpravách.
- Klepnutí na dlaždici v úpravách otevře nabídku: velikost, vyměnit
  zařízení, odebrat. Dřív šlo jen rovnou vyměnit.

### Změněno

- Přepínač technického režimu je v Nastavení / Účet, ne v hlavičce.
- Nastavení otevře každý, kvůli volbě vzhledu. Co smí měnit jen správce,
  je dál jen pro správce.
- Podoby plochy Místnosti a Funkce zmizely. Obojí je v navigaci vlevo,
  jako plocha to bylo totéž dvakrát. Kdo je měl zvolené, dostane Přehled.
- Zbylé podoby: Přehled, Nástěnný panel, Půdorys. Každá má vlastní
  sestavu bloků.

### Opraveno

- Přepnutí technického režimu už nevyhodí z nastavení na Domů.

## [0.10.3]

### Opraveno

- Vydání 0.10.2 vyšlo s červenou kontrolou. Test oblíbených padal,
  protože sám nevytvořil entitu, kterou pak očekával. Oprava je
  v testu, ne ve funkci - převod na stabilní reference fungoval.
- Převod uloženého rozvržení se teď dokončí. Běžel jen při startu
  integrace, kdy většina entit ještě neexistuje, takže neměl co
  převádět a data zůstávala na starých entity_id. Spustí se znovu,
  až je Home Assistant nastartovaný.
- Hledání entity podle reference procházelo celý registr. Teď používá
  rejstřík Home Assistanta. Hledá se u každé oblíbené položky, u každého
  bodu v půdorysu a při každém sestavení modelu.
- Přeskládání dlaždic v místnosti skončilo chybou, když jedno zařízení
  mezitím z Home Assistanta zmizelo. Odebraná zásuvka takhle znemožnila
  uložit pořadí zbytku. Co už neexistuje, se tiše vynechá.

## [0.10.2]

### Opraveno

- Úpravy dashboardu, oblíbené, velikosti dlaždic a body v půdorysu se ukládají
  přes stabilní identitu z registru entit, ne přes měnitelné `entity_id`.
  Když se entita přejmenuje v Home Assistantu, Smarthome4u si ji znovu najde
  a rozvržení se nerozpadne.
- Starší uložená data z verzí 0.10.1 a níž se při startu převedou na stabilní
  reference. Entity, které zrovna v Home Assistantu nejsou, se nemažou
  destruktivně.
- Frontend dál ovládá zařízení přes aktuální `entity_id`, ale rozvržení,
  oblíbené a výběry ukládá přes stabilní `ref`.

## [0.10.1]

### Opraveno

- Světlo je jen to, co se umí stmívat, měnit teplotu bílé nebo barvu.
  Home Assistant hlásí jako světlo i relé v prodlužce, zásuvku
  u televize nebo kontrolku na ESP čidle. Co umí jen zapnout a vypnout,
  se teď bere jako spínač a do počtu rozsvícených světel se nepočítá.
- Nová sekce Nastavení / Co je světlo. Vypíše všechno, co Home Assistant
  hlásí v doméně světel, a jedním přepnutím se to vrátí zpátky na světlo.
  Relé u stropního světla se takhle vrátí za dvě klepnutí, ne obcházením
  dlaždice po dlaždici.
- Přeřazení světla na spínač dřív rozbilo ovládání. Volala se služba
  switch.turn_on, jenže entita zůstala v doméně light a služba na ni
  nedosáhla. Teď se volá služba vlastní domény.

## [0.10.0]

### Změněno

- Plocha je teď složená z bloků a dá se skutečně upravovat. Dřív byl
  režim úprav z větší části jen nápis - editovatelná byla jediná mřížka
  a všechno ostatní si aplikace počítala sama.
- Bloky jdou přetáhnout, odebrat křížkem a přidat tlačítkem dole.
  Na výběr je deset druhů: hodiny, stav domu, upozornění, otevřená okna
  a dveře, právě hraje, rozsvícená světla, scény, místnosti, rychlé akce
  a vlastní výběr zařízení.
- Blok s vlastním výběrem se skládá po jednotlivých dlaždicích.
  Klepnutí na dlaždici otevře výběr s vyhledáváním.
- Sestava se ukládá zvlášť pro každou podobu plochy. Přehled si můžete
  poskládat jinak než Nástěnný panel.
- Každá podoba plochy má vlastní motiv, ne jen jiné pořadí: Přehled
  velké dlaždice a málo textu, Místnosti hustší a technické, Funkce
  největší dlaždice a nejvíc prázdna, Nástěnný panel velké písmo.
- Mimo režim úprav se prázdné bloky nevykreslují. Co nemá co ukázat,
  nezabírá místo.

### Opraveno

- Blok, který se nevykreslí, nepoloží celou plochu. Ostatní se vykreslí
  a na jeho místě je vysvětlení.

## [0.9.5]

### Přidáno

- Pomocníci z Home Assistanta se konečně zobrazují a ovládají: text,
  datum a čas, počítadlo, odpočet a týdenní rozvrh. Dřív propadli sítem,
  protože je aplikace neuměla zařadit, a tak je rovnou zahodila.
- Tlačítko Upravit plochu je v hlavičce na obrazovce Domů. Dřív bylo
  zahrabané v Nastavení a nikdo ho nenašel.

### Změněno

- Režim technika a uživatele se řídí přihlášeným účtem. Správce
  domácnosti začíná v technickém režimu, ostatní v uživatelském.
  Přepnutí platí do konce sezení, po dalším přihlášení zase rozhoduje
  účet. Dřív si prohlížeč pamatoval poslední volbu natrvalo.
- Věta o stavu domu vyjmenuje nejvýš tři věci a zbytek shrne. Osm
  jmen za sebou nikdo nečte a na nástěnném panelu to byl odstavec.

### Opraveno

- Výchozí hodnoty nastavení se kopírovaly mělce, takže zápis do
  rozvržení nebo půdorysu přepsal samotnou výchozí hodnotu.

## [0.9.4]

### Opraveno

- Pruh s posuvníkem mezi navigací a obsahem je pryč. Postranní pruh měl
  výšku celého okna, jenže panel celé okno nedrží - sedí v ploše, kterou
  mu Home Assistant vyhradí. Pruh proto přetekl a dostal vlastní
  posuvník, který neměl co posouvat. Nesouviselo to se zásuvkou
  Home Assistantu, byla to naše chyba ve vzhledu.
- Kiosk režim se dělá jinak. Dřív se panel měřil a přetahoval záporným
  okrajem - tím trčel ven ze své plochy a hostitel kolem něj vykreslil
  vodorovný posuvník. Teď se z rozvržení Home Assistantu vytrhne úplně
  a přilepí se na okno. Pak nezáleží na tom, jak široká je zásuvka.
- Posuvník dokumentu za panelem se v kiosku zamkne. Byl to jen pruh
  u pravého kraje, který nic nedělal.
- Měření zůstalo jako pojistka. Kdyby se panel na okno přilepit nedal,
  pozná se to a nastoupí původní postup. Do konzole se napíše proč.

## [0.9.3]

### Odstraněno

- Odznak „Připojeno / Bez spojení" je pryč. Neříkal nic užitečného a
  jen vyvolával otázku, s čím se aplikace spojuje. Spojuje se s vaším
  Home Assistantem, nic jiného tam není.

### Opraveno

- Místo hlášky „Unexpected non-whitespace character after JSON" se teď
  ukáže česky, co se stalo. Vypršelé přihlášení, restart Home Assistanta,
  chybějící část aplikace i proxy mezi prohlížečem a domem mají každá
  svoji větu a radu, co s tím.
- Vypršelý přihlašovací token se obnoví sám a požadavek se zopakuje.
  Token se navíc bere až v okamžiku odeslání, ne jednou při startu.
  Tohle byla příčina, proč rozhraní po čase přestalo odpovídat.
- Po výpadku se aplikace zkouší vrátit sama - po 3, 5, 10, 20 a 30
  vteřinách. Restart Home Assistanta po aktualizaci už nevyžaduje ruční
  načtení stránky.

### Odolnost

- Každé tlačítko v aplikaci má záchytnou síť. Když akce selže, ukáže se
  hláška. Dřív mohla tiše spadnout a vypadalo to, že tlačítko nefunguje.
- Když se nevykreslí jedna sekce, zbytek aplikace jede dál. Místo prázdné
  obrazovky je vysvětlení a tlačítko Zkusit znovu.
- Chybějící prvek v rozhraní už neshodí start celé aplikace.
- Jedna divná entita nezastaví promítání změn ze zbytku domu.
- Nic z panelu nemůže shodit stránku Home Assistanta.

## [0.9.2]

### Přidáno

- Výběr zařízení s vyhledáváním. Píše se název nebo místnost, u každé
  položky je vidět typ a kde je - samotný název často nestačí, protože
  "Světlo" může být v každé místnosti jiné.
- Často používané jdou v režimu úprav skládat po jednotlivých místech.
  Klepnutí na dlaždici otevře výběr a zařízení se na tom místě vymění.
  Přetažením se mění pořadí, křížkem se dlaždice odebere.
- Prázdné místo s přerušovaným rámečkem pro přidání dalšího zařízení.
- Nástěnný panel i Přehled jdou teď upravovat. Dřív režim úprav přeskakovaly.

## [0.9.1]

### Přidáno

- Pátá podoba dashboardu: Nástěnný panel. Velké hodiny, stav domu jednou
  větou a karty, které se objeví jen když je co ukázat.
- Kontextové karty: upozornění, otevřená okna a odemčené dveře v oranžové,
  právě hrající přehrávač, rozsvícená světla se zhasnutím jedním tlačítkem.
  Zavřený a zhasnutý dům žádné z těch karet nezobrazí.

Inspirace: Flux-UI staví na tom, že se prvky objeví jen když jsou relevantní.
Dashboard od jansindelar.com na tom, že panel je postavený pro zeď, ne do
kapsy, a otevřená okna hlásí oranžovou. Obojí dává smysl a obojí je tady.

## [0.9.0]

Přestavba dashboardů podle toho, co v diskuzích o Home Assistantu i jiných
systémech vychází opakovaně. Nejčastější selhání je, že každá entita skončí
jako karta a za měsíc je z toho nekonečná stránka, ve které se nedá nic najít.
Přesně to tu bylo.

### Přidáno

- Režim technika a režim uživatele. Uživatel vidí Domů, Místnosti a Scény.
  Automatizace, zařízení, integrace a nastavení jsou jen pro technika.
  Přepínač je v hlavičce a vidí ho jen správce.
- Často používané. Hvězdičkou v ovládání se zařízení dostane na domovskou
  obrazovku. To je jádro denního ovládání.
- Zvětšené ovládání jako volba v nastavení. Větší cíle i písmo pro starší
  uživatele a pro panel na zdi.

### Změněno

- Domovská obrazovka už není výpis všech zařízení. Ukazuje stav domu větami
  (nikde nesvítí, vše zamčené, otevřeno je okno v ložnici), upozornění,
  často používané, scény a rychlé akce.
- Místnosti jsou karty se stručným stavem - kolik svítí, jaká je teplota.
  Jednotlivá zařízení se ukážou teprve po klepnutí na místnost.
- Zhasnutí všech světel řekne, kolik jich zhaslo. Bez zpětné vazby si
  uživatel není jistý, jestli se něco stalo.

## [0.8.2]

### Opraveno

- Kiosk režim lištu schoval, ale vlevo zůstával prázdný pruh. Třikrát jsem
  se pokusil uhodnout, kterou proměnnou Home Assistant pro šířku zásuvky
  používá, a pokaždé špatně. Teď se místo hádání změří, kde panel doopravdy
  začíná, a ten rozdíl se srovná. Funguje to bez ohledu na to, co Home
  Assistant se svým rozvržením dělá a jak se to mezi verzemi mění.
- Měří se znovu po změně velikosti okna a třikrát po startu, protože
  zásuvka se dosouvá se zpožděním.
- Do konzole prohlížeče se zapíše naměřený odsazení. Kdyby to zase
  nevyšlo, je to jediné místo, kde se to pozná.

## [0.8.1]

### Opraveno

- Přetahování nefungovalo vůbec. Aplikace běží ve stínovém stromu a tam
  document.elementFromPoint vrací jen obal celého panelu, ne prvky uvnitř.
  Soused pod prstem se tedy nikdy nenašel a nic se nepřeskládalo.
  Hledá se teď od kořene stínového stromu.
- Kiosk režim lištu schoval, ale obsah se přes její místo neroztáhl.
  Zásuvka Home Assistantu drží šířku ve dvou proměnných a odsazení obsahu
  má ve svém vlastním stínovém stromu, kam zvenčí žádný selektor nedosáhne.
  Styl se teď vkládá i dovnitř zásuvky, stejně jako to dělá kiosk-mode.
  Panel se už neroztahuje přes position fixed - to uvnitř cizího rozvržení
  nefungovalo spolehlivě.

### Změněno

- V režimu úprav je úchytem celá dlaždice, jako ikona na telefonu.
  Chytne se kdekoliv, ostatní se rozestoupí a udělají místo.
- Klepnutí na tlačítko uvnitř dlaždice se nebere jako tažení.

## [0.8.0]

Dodělané věci ze zadání. Nic z toho zatím neběželo na reálném Home
Assistantu - kontrola na GitHubu je zelená, ale ověřit to musíte vy.

### Přidáno

- Editor automatizací KDYŽ / A ZÁROVEŇ / PAK. Pět spouštěčů, tři podmínky,
  šest akcí. Existující automatizaci lze otevřít a upravit.
- Skládačka: stejný model zobrazený jako bloky pod sebou se spojnicí,
  přetahování za úchyt. Obě cesty vyrobí v Home Assistantu totéž.
- Pomocníci: vlastní záložka, vytváří se stejným průvodcem jako integrace.
- Kamery: rozpoznají se a v dlaždici ukazují náhled.
- Velikost dlaždice: normální, široká, vysoká, velká.
- Půdorys bytu: nahrání plánku, rozmístění zařízení přetažením,
  ovládání klepnutím. Souřadnice se ukládají v procentech, takže plán
  sedí na telefonu i na nástěnném panelu.
- Zatížení procesoru a paměti v nastavení.

### Změněno

- Půdorys už není označený jako připravovaný a jde vybrat.
- Obrázek půdorysu se ukládá mimo složku integrace, takže přežije
  aktualizaci přes HACS.

## [0.6.1]

### Opraveno

- Kiosk režim schoval lištu Home Assistantu, ale obsah se přes její místo
  neroztáhl. Vlevo zůstával prázdný pruh. Panel teď v kiosk režimu vystoupí
  z rozvržení a zabere celou plochu, a zásuvce Home Assistantu se navíc
  vynuluje šířka přímo na jejím prvku.
- Na domovské obrazovce se místy zobrazoval text "null". Prázdná sekce se
  vkládala do stránky jako slovo.
- Přetahování v editoru nefungovalo. Tažený prvek byl sám pod kurzorem,
  takže se nikdy nenašel soused, pod který se má vložit. A na dotyku to
  přebíjelo posouvání stránky.

### Změněno

- Přetahuje se za úchyt v rohu dlaždice, ne za celou dlaždici. V režimu
  úprav tak jde prstem normálně scrollovat.
- Tažený prvek plave nad stránkou a na jeho místě zůstane zástupce
  s přerušovaným rámečkem, takže je vidět, kam prvek spadne.
- Místnosti se přetahují za úchyt v jejich hlavičce.

## [0.6.0]

### Přidáno

- Nastavení přestavěné na skutečné nastavení aplikace: Účet, Vzhled,
  Dashboard, Správce domácnosti a Systém.
- Kiosk režim jako přepínač v aplikaci, ve výchozím stavu zapnutý. Schová
  postranní lištu i horní pruh Home Assistantu. Přepnutí platí hned,
  bez restartu.
- Sekce Systém: čekající aktualizace i s možností je odsud nainstalovat,
  verze, počty zařízení a integrací, místo na disku.
- Výběr podoby dashboardu přímo v nastavení, čtyři možnosti.
- Editor rozvržení: přetažením se mění pořadí místností i dlaždic,
  křížkem se prvek schová, šipkami se opraví typ zařízení.
- Přetahování na Pointer Events, takže funguje myší i dotykem. HTML5 drag
  and drop by na tabletu nefungoval.
- Upozornění na domovské obrazovce mají vlastní zvýrazněný panel.

## [0.5.0]

### Opraveno

- Design tokeny byly deklarované jen na :root. Uvnitř stínového stromu, kde
  panel běží, :root neodpovídá ničemu - takže se nepoužila jediná barva ani
  rozměr a všechno padalo na výchozí hodnoty prohlížeče. Odtud ten vzhled.
  Tokeny jsou teď i na :host a .shell.

### Změněno

- Vzhled: tmavší a chladnější základ, tři úrovně ploch, čistší modrofialový
  accent. Aktivní položku navigace značí tenká lišta místo výplně.
- Dlaždice mají zaoblené podložky pod ikonou, která u zapnutého zařízení
  zežloutne. Zapnutý stav je jemný odstín, ne svítící plocha.
- Typografie: tabulkové číslice u hodnot, verzálková mikropísmena u popisků,
  sevřenější nadpisy, větší mezery mezi sekcemi.
- Mřížka dlaždic drží dva sloupce i na 360px telefonu.
- Přejezd myší je ve @media (hover: hover), aby na dotykovém panelu
  nezůstávaly zaseknuté stavy.

### Přidáno

- Role podle Loxone: jeden účet je správce a nastavuje, ostatní dům ovládají.
  Kontroluje to backend u každé zapisující operace.
- Správcem se stane první administrátor, který rozhraní otevře. Jde předat.
- Vlastní nastavení se ukládá přes úložiště Home Assistantu, je v záloze.
- Volba podoby dashboardu: Přehled, Místnosti, Funkce. Půdorys se připravuje.
- Ruční přeřazení entity. Home Assistant hlásí jako světlo i kontrolky
  a podle názvu to rozpoznávat nesmíme, takže to musí jít opravit ručně.
- Schování entity, která do rozhraní nepatří.

## [0.4.5]

### Opraveno

- Integrace se nespustila kvůli chybějícímu balíčku voluptuous-serialize.
  Považoval jsem ho za součást Home Assistantu, ale není. Teď je uvedený
  v manifestu jako požadavek, takže si ho Home Assistant doinstaluje sám.
- Balíček se navíc načítá až ve chvíli, kdy je potřeba. Kdyby přesto chyběl,
  průvodce přidáním integrace ukáže krok bez polí místo pádu celé integrace.

## [0.4.4]

### Opraveno

- Spuštění integrace selhávalo a v rozhraní se ukázalo jen "Nastavení se
  nezdařilo". Každý krok je teď v try/except a do logu píše přesný důvod.
- Registrace panelu se opakovaně nezhroutí. Kdyby po neúspěšném pokusu zůstal
  panel viset, nejdřív se odebere a pak zaregistruje znovu.
- Starší Home Assistant bez StaticPathConfig použije původní způsob
  servírování souborů.
- Opakovaná registrace cest a API už nevypne integraci. Při druhém spuštění
  v rámci jednoho běhu Home Assistantu je to očekávaný stav, ne chyba.

### Změněno

- Když se nepodaří schovat lištu Home Assistantu, rozhraní se už kvůli tomu
  nevypne. Jen se do logu zapíše varování.

### Přidáno

- Testy volají panel_custom doopravdy a odchytávají až poslední krok
  v Home Assistantu. Dřív mock zakrýval, že registrace panelu nefunguje.
- Test, že znovunačtení integrace nespadne

## [0.4.3]

### Opraveno

- README uváděl Home Assistant 2026.8, správně je 2024.8 stejně jako hacs.json
- Tabulka stavu vývoje ukazovala verzi 0.4 jako rozpracovanou

## [0.4.2]

První vydaná verze integrace. Verze 0.4.0 a 0.4.1 se nikdy nevydaly.

### Přidáno

- Označení verze tagem vytvoří vydání na GitHubu automaticky, takže HACS
  ukazuje skutečné číslo verze místo názvu větve
- Kontrola, že se číslo v tagu shoduje s manifestem, const.py i rozhraním

## [0.4.1]

### Opraveno

- Chyba "Invalid handler specified" při přidávání integrace. Home Assistant
  importuje __init__.py dřív než config_flow.py, takže pád importu shodil
  celou integraci ještě před tím, než se stihlo cokoliv zapsat do logu.
  Oba soubory teď nahoře importují jen jistoty a zbytek se načítá za běhu.
- Chybějící složka frontend se hlásí srozumitelně místo tichého pádu
- Každý krok spuštění se zapisuje do logu

### Změněno

- websocket_api odebráno ze závislostí, už se nepoužívá
- Minimální verze Home Assistantu snížena na 2024.8

### Přidáno

- Testy spouští skutečný Home Assistant: otevřou průvodce, přidají integraci,
  ověří registraci panelu, zavolají API a zkusí zakázanou akci
- Kontrola vypisuje skutečnou chybu místo pouhého návratového kódu

## [0.4.0]

Smarthome4u přestal být doplněk a stal se vlastní integrací. Tím se z něj
stala skutečná nadstavba - žádný iframe, žádná lišta Home Assistantu.

### Změněno

- Distribuce: z Home Assistant App na integraci v custom_components
- Panel se registruje přes panel_custom a běží ve stínovém stromu
- Registry, služby i config flow se čtou přes Python API Home Assistantu
  místo nedokumentovaných WebSocket commandů
- Realtime změny jdou přes spojení, které frontend Home Assistantu už má
- Automatizace a scény se zapisují do automations.yaml a scenes.yaml
  se standardním reloadem

### Přidáno

- Schování postranní lišty Home Assistantu, když běží Smarthome4u
- Přistání ve Smarthome4u hned po přihlášení
- Možnosti integrace pro vypnutí obojího
- Kontrola proti skutečnému Home Assistantu v CI včetně hassfest

### Odebráno

- Celá vrstva doplňku: Dockerfile, AppArmor profil, Ingress, Supervisor token
- Vlastní WebSocket klient a cache modelu - Home Assistant se ptá přímo

## [0.3.0]

Smarthome4u přestal být rozcestník. Uživatel se už nikdy nepřesune do
rozhraní Home Assistantu.

### Přidáno

- Vlastní sekce Integrace se seznamem připojených systémů
- Vlastní průvodce přidáním integrace - formuláře, nabídky, chyby i průběh
  se vykreslují ve Smarthome4u z dat Home Assistantu
- Vyhledávání v katalogu integrací, nejčastější nahoře
- Nalezená zařízení jdou dokončit přímo v aplikaci
- Odebrání integrace i s jejími zařízeními
- Popisky polí průvodce se berou z českých překladů Home Assistantu
- Záložky Zařízení / Integrace v sekci Zařízení

### Odebráno

- Všechna tlačítka "Otevřít v Home Assistantu"
- Odkaz na historii entity, na editor automatizací, scén a na nastavení HA
- Pomocná funkce haLink, aby se odkazy nemohly vrátit

## [0.2.1]

### Opraveno

- Prohlížeč si držel staré skripty, chyběla hlavička no-store
- Při selhání načtení dat se nevykreslila navigace
- Verze nebyla nikde vidět, teď je v hlavičce a hlídá ji CI

### Změněno

- Dlaždice v mřížce místo seznamu řádků
- 30 vlastních linkových ikon podle schopnosti a device_class
- Proužek úrovně pod dlaždicí
- Přepínač Podle místností / Podle funkcí
- Uvítací karta pro první spuštění

## [0.2.0]

Z prohlížečky se stalo rozhraní. Přibyla navigace a všechno, co uživatel
potřebuje, aby nemusel otevírat Home Assistant.

### Přidáno

- Navigace s pěti sekcemi: Domů, Místnosti, Scény, Automatizace, Zařízení
- Nastavení aplikace v hlavičce
- Domovská obrazovka se souhrnem domu, upozorněními a rychlou akcí
- Panel s plným ovládáním: stmívání, teplota bílé, barva, poloha žaluzie,
  natočení lamel, termostat, zámek, rychlost ventilátoru, hlasitost
- Správa místností a pater - vytvořit, přejmenovat, přesunout, smazat
- Seznam zařízení po místnostech, detail, přejmenování, přiřazení do místnosti
- Přidání zařízení - nalezená zařízení a nejčastější integrace
- Scény a skripty: seznam, spuštění, uložení stavu místnosti jako scény, mazání
- Automatizace: seznam, zapnutí a vypnutí, ruční spuštění, mazání
- Šest šablon automatizací s průvodcem výběru zařízení
- Hluboké odkazy "Otevřít v Home Assistantu" na přesnou obrazovku
- Vlastní sada linkových ikon

### Rozšířeno

- Capability Engine zná žaluzie, termostaty, zámky, ventilátory, scény,
  skripty, automatizace, tlačítka, číselné vstupy, výběry, média a přítomnost
- Adaptér umí zapisovat do registrů a pracovat s config API

## [0.1.0]

První technický spike. Prokázal architekturu.

### Přidáno

- Instalace jako Home Assistant App z tohoto repozitáře
- Přístup přes Ingress, bez druhého hesla a bez otevřeného portu
- Home Assistant Adapter - WebSocket klient přihlášený Supervisor tokenem
- Načtení pater, místností, zařízení a entit
- Realtime sledování změn stavů
- Capability Engine pro světla, zásuvky, senzory a binární senzory
- Jednoduchý přehled místností
- Ovládání světel a zásuvek
