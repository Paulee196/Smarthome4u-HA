"""Pohled na domácnost.

Jako integrace čteme registry Home Assistantu přímo. Odpadá tím vlastní kopie
stavu i hádání nedokumentovaných WebSocket commandů - Home Assistant je
jediný zdroj pravdy a my se ho jen ptáme.
"""

from __future__ import annotations

from typing import Any

from homeassistant.auth.permissions.const import POLICY_CONTROL, POLICY_READ
from homeassistant.core import Context, HomeAssistant, State
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import area_registry as ar
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers import floor_registry as fr

from . import capability, refs

# Pořadí, v jakém se zobrazují schopnosti v místnosti.
KIND_ORDER = {
    "light": 0,
    "switch": 1,
    "cover": 2,
    "climate": 3,
    "lock": 4,
    "fan": 5,
    "media_player": 6,
    "camera": 6,
    "number": 7,
    "select": 8,
    "button": 9,
    "binary_sensor": 10,
    "sensor": 11,
    "presence": 12,
    "scene": 20,
    "script": 21,
    "automation": 22,
    "unsupported": 99,
}

# Schopnosti, které mají vlastní sekci a nepatří na dlaždice místnosti.
SECTION_KINDS = frozenset({"scene", "script", "automation"})

# Atributy, které frontend potřebuje pro ovládání a zobrazení stavu.
FORWARDED_ATTRIBUTES = (
    "brightness",
    "color_temp_kelvin",
    "rgb_color",
    "current_position",
    "current_tilt_position",
    "current_temperature",
    "temperature",
    "hvac_action",
    "preset_mode",
    "percentage",
    "unit_of_measurement",
    "volume_level",
    "media_title",
    "entity_picture",
)

HIDDEN_CATEGORIES = {"config", "diagnostic"}
TECHNICAL_PLATFORMS = frozenset({"browser_mod"})

# Co znamená "je otevřené" - zajímá to na první pohled při odchodu z domu.
OPENING_CLASSES = frozenset({"door", "window", "garage_door", "opening"})
HELPER_DOMAINS = frozenset({
    "input_boolean", "input_number", "input_select", "input_text",
    "input_datetime", "counter", "timer", "schedule",
})


class Home:
    """Čte strukturu domácnosti z registrů Home Assistantu."""

    def __init__(self, hass: HomeAssistant, settings=None, *, user) -> None:
        self.user = user
        self.hass = hass
        self.settings = settings
        # Platí pouze pro jeden HTTP požadavek. Další požadavek čte živý HA stav.
        self._visible_cache: dict[bool, list[dict]] = {}
        self._rooms_cache: dict[bool, list[dict]] = {}

    def _velikost(self, entity_id: str) -> str | None:
        """Velikost dlaždice zvolená správcem."""
        if self.settings is None:
            return None
        entity_ref = refs.ref_for_entity(self.hass, entity_id)
        return self.settings.layout["sizes"].get(entity_ref)

    def _override(self, entity_id: str) -> dict:
        """Ruční oprava zařazení od správce."""
        if self.settings is None:
            return {}
        entity_ref = refs.ref_for_entity(self.hass, entity_id)
        return self.settings.overrides.get(entity_ref, {})

    # ------------------------------------------------------------------
    # Jedna entita
    # ------------------------------------------------------------------

    def can_read(self, entity_id: str) -> bool:
        return bool(entity_id and self.user.permissions.check_entity(entity_id.lower(), POLICY_READ))

    def can_control(self, entity_id: str) -> bool:
        return self.can_read(entity_id) and self.user.permissions.check_entity(
            entity_id.lower(), POLICY_CONTROL
        )

    def entity(self, entity_id: str) -> dict[str, Any] | None:
        if not self.can_read(entity_id):
            return None
        state = self.hass.states.get(entity_id)
        if state is None:
            return None

        registry = er.async_get(self.hass)
        entry = registry.async_get(entity_id)
        return self._entity_view(state, entry)

    def _entity_view(self, state: State, entry: er.RegistryEntry | None) -> dict:
        attributes = state.attributes
        domain = state.domain

        device_class = (
            (entry.device_class or entry.original_device_class if entry else None)
            or attributes.get("device_class")
        )

        area_id = None
        device_id = None
        device = None
        if entry is not None:
            device_id = entry.device_id
            area_id = entry.area_id
            if device_id:
                device = dr.async_get(self.hass).async_get(device_id)
                if area_id is None and device:
                    area_id = device.area_id

        device_name = (device.name_by_user or device.name) if device else None
        name = _display_name(
            attributes.get("friendly_name"),
            (entry.name or entry.original_name) if entry else None,
            device_name,
        ) or state.entity_id

        schopnost = capability.classify(domain, device_class, attributes)

        # Home Assistant hlásí jako světlo i věci, které světlo nejsou.
        # Správce to může přeřadit ručně.
        oprava = self._override(state.entity_id)
        if oprava.get("kind"):
            schopnost = capability.reclassify(schopnost, oprava["kind"], attributes)

        forwarded = {key: attributes[key] for key in FORWARDED_ATTRIBUTES if key in attributes}
        if state.entity_id == "sensor.zahradni_zavlaha_stav":
            for key in ("message", "next_run"):
                value = attributes.get(key)
                if isinstance(value, str):
                    forwarded[key] = value[:240]
            remaining = attributes.get("remaining_seconds")
            if type(remaining) in (int, float) and 0 <= remaining <= 86400:
                forwarded["remaining_seconds"] = remaining

        return {
            "id": state.entity_id,
            "canControl": self.can_control(state.entity_id),
            # Persistentní identita. entity_id je jen měnitelný atribut.
            "ref": entry.id if entry else refs.ref_for_entity(self.hass, state.entity_id),
            "name": name,
            "deviceName": device_name.strip() if device_name else None,
            "domain": domain,
            "deviceClass": device_class,
            "deviceId": device_id,
            "areaId": area_id,
            "state": state.state,
            "available": state.state not in ("unavailable", "unknown"),
            "capability": schopnost,
            "overridden": bool(oprava.get("kind")),
            "size": self._velikost(state.entity_id),
            "attributes": forwarded,
            "category": entry.entity_category.value
            if entry and entry.entity_category
            else None,
        }

    # ------------------------------------------------------------------
    # Všechny viditelné entity
    # ------------------------------------------------------------------

    def _visible(self, *, technical: bool = False) -> list[dict]:
        if technical in self._visible_cache:
            return self._visible_cache[technical]
        registry = er.async_get(self.hass)
        result = []

        for state in self.hass.states.async_all():
            if not self.can_read(state.entity_id):
                continue
            entry = registry.async_get(state.entity_id)

            if entry is not None and (entry.disabled_by or entry.hidden_by):
                continue

            if self._override(state.entity_id).get("hidden"):
                continue

            # Obrazovky prohlížečů z browser_mod nejsou zařízení domácnosti.
            # Jinak je Stav domu počítá jako rozsvícená světla.
            if not technical and entry is not None and entry.platform in TECHNICAL_PLATFORMS:
                continue

            view = self._entity_view(state, entry)

            if not technical:
                if view["category"] in HIDDEN_CATEGORIES:
                    continue
                if view["capability"].get("kind") == "unsupported":
                    continue

            result.append(view)

        self._visible_cache[technical] = result
        return result

    def helpers(self) -> list[dict]:
        """Live helper entities, including ones not assigned to any room."""
        registry = er.async_get(self.hass)
        areas = ar.async_get(self.hass)
        result = []
        for state in self.hass.states.async_all():
            if not self.can_read(state.entity_id):
                continue
            if state.domain not in HELPER_DOMAINS:
                continue
            entry = registry.async_get(state.entity_id)
            if entry is not None and entry.disabled_by:
                continue
            view = self._entity_view(state, entry)
            view["editable"] = self.user.is_admin and entry is not None
            area = areas.async_get_area(view["areaId"]) if view["areaId"] else None
            view["areaName"] = area.name if area else None
            result.append(view)
        return sorted(result, key=lambda item: (item["name"].casefold(), item["id"]))

    def floorplan_targets(self) -> list[dict]:
        """Entities usable as a floorplan icon, action or state indicator."""
        allowed = {
            "light", "switch", "cover", "climate", "lock", "fan",
            "media_player", "camera", "scene", "script", "automation",
            "button", "number", "select", "text", "datetime",
            "counter", "timer", "sensor", "binary_sensor",
        }
        result = [view for view in self._visible(technical=True)
                  if view["capability"].get("kind") in allowed]
        return sorted(result, key=lambda item: (item["name"].casefold(), item["id"]))

    # ------------------------------------------------------------------
    # Místnosti
    # ------------------------------------------------------------------

    def rooms(self, *, technical: bool = False) -> list[dict]:
        if technical in self._rooms_cache:
            return self._rooms_cache[technical]
        areas = ar.async_get(self.hass)
        floors = fr.async_get(self.hass)

        buckets: dict[str | None, list[dict]] = {}
        for view in self._visible(technical=technical):
            if view["capability"].get("kind") in SECTION_KINDS:
                continue
            buckets.setdefault(view["areaId"], []).append(view)

        payload = []
        for area_id, entities in buckets.items():
            area = areas.async_get_area(area_id) if area_id else None
            floor = (
                floors.async_get_floor(area.floor_id)
                if area and area.floor_id
                else None
            )

            payload.append(
                {
                    "id": area_id,
                    "name": area.name if area else None,
                    "icon": area.icon if area else None,
                    "floorId": floor.floor_id if floor else None,
                    "floorName": floor.name if floor else None,
                    "floorLevel": floor.level if floor else None,
                    "entities": self._serad_entity(area_id, entities),
                }
            )

        payload.sort(key=_room_sort_key)
        ordered = self._serad_mistnosti(payload)
        self._rooms_cache[technical] = ordered
        return ordered

    # ------------------------------------------------------------------
    # Ruční rozvržení
    #
    # Co správce přetáhl, má přednost. Co v uloženém pořadí není (nové
    # zařízení), se přidá na konec podle výchozího řazení.
    # ------------------------------------------------------------------

    def _layout(self) -> dict:
        if self.settings is None:
            return {"rooms": [], "entities": {}}
        return self.settings.layout

    def _serad_entity(self, area_id: str | None, entities: list[dict]) -> list[dict]:
        vychozi = sorted(entities, key=_entity_sort_key)
        poradi = self._layout()["entities"].get(area_id or "", [])
        if not poradi:
            return vychozi

        index = {entity_ref: i for i, entity_ref in enumerate(poradi)}
        return sorted(vychozi, key=lambda v: index.get(v["ref"], len(index)))

    def _serad_mistnosti(self, rooms: list[dict]) -> list[dict]:
        poradi = self._layout()["rooms"]
        if not poradi:
            return rooms

        index = {area_id: i for i, area_id in enumerate(poradi)}
        return sorted(rooms, key=lambda r: index.get(r["id"] or "", len(index)))

    def by_kind(self, kind: str) -> list[dict]:
        found = [
            view
            for view in self._visible()
            if view["capability"].get("kind") == kind
        ]
        return sorted(found, key=lambda item: (not item["available"], item["name"].lower()))

    # ------------------------------------------------------------------
    # Zařízení
    # ------------------------------------------------------------------

    def _integration_titles(self) -> dict[str, str]:
        return {
            entry.entry_id: entry.title or entry.domain
            for entry in self.hass.config_entries.async_entries()
        }

    def _integration_domains(self) -> dict[str, str]:
        return {
            entry.entry_id: entry.domain
            for entry in self.hass.config_entries.async_entries()
        }

    def device_list(self) -> list[dict]:
        devices = dr.async_get(self.hass)
        entities = er.async_get(self.hass)
        areas = ar.async_get(self.hass)
        titles = self._integration_titles()
        domains = self._integration_domains()

        counts: dict[str, int] = {}
        for entry in entities.entities.values():
            if entry.device_id and not entry.disabled_by and self.can_read(entry.entity_id):
                counts[entry.device_id] = counts.get(entry.device_id, 0) + 1

        payload = []
        for device in devices.devices.values():
            if device.disabled_by or (not self.user.is_admin and device.id not in counts):
                continue

            area = areas.async_get_area(device.area_id) if device.area_id else None
            payload.append(
                {
                    "id": device.id,
                    "name": device.name_by_user or device.name or device.id,
                    "manufacturer": device.manufacturer,
                    "model": device.model,
                    "areaId": device.area_id,
                    "areaName": area.name if area else None,
                    # Zařízení patří právě jedné config entry (HA 2026.8+).
                    "integration": titles.get(device.primary_config_entry or ""),
                    "integrationDomain": domains.get(device.primary_config_entry or ""),
                    "viaDeviceId": device.via_device_id if device.via_device_id in counts else None,
                    "entityCount": counts.get(device.id, 0),
                }
            )

        payload.sort(key=lambda d: ((d["areaName"] or "￿").lower(), d["name"].lower()))
        return payload

    def device_detail(self, device_id: str) -> dict | None:
        devices = dr.async_get(self.hass)
        device = devices.async_get(device_id)
        if device is None:
            return None

        areas = ar.async_get(self.hass)
        titles = self._integration_titles()
        area = areas.async_get_area(device.area_id) if device.area_id else None

        registry = er.async_get(self.hass)
        entities = []
        for entry in er.async_entries_for_device(registry, device_id):
            if not self.can_read(entry.entity_id):
                continue
            if entry.disabled_by or entry.hidden_by:
                continue
            state = self.hass.states.get(entry.entity_id)
            if state is not None:
                entities.append(self._entity_view(state, entry))

        if not entities and not self.user.is_admin:
            return None
        return {
            "id": device.id,
            "name": device.name_by_user or device.name or device.id,
            "manufacturer": device.manufacturer,
            "model": device.model,
            "areaId": device.area_id,
            "areaName": area.name if area else None,
            "integration": titles.get(device.primary_config_entry or ""),
            "entities": sorted(entities, key=_entity_sort_key),
        }

    # ------------------------------------------------------------------
    # Struktura a souhrn
    # ------------------------------------------------------------------

    def structure(self) -> dict:
        areas = ar.async_get(self.hass)
        floors = fr.async_get(self.hass)
        devices = dr.async_get(self.hass)

        per_area: dict[str, int] = {}
        visible_ids = None if self.user.is_admin else {d["id"] for d in self.device_list()}
        for device in devices.devices.values():
            if visible_ids is not None and device.id not in visible_ids:
                continue
            if device.area_id:
                per_area[device.area_id] = per_area.get(device.area_id, 0) + 1

        return {
            "floors": [
                {"id": floor.floor_id, "name": floor.name, "level": floor.level or 0}
                for floor in sorted(
                    floors.floors.values(), key=lambda f: (f.level or 0, f.name)
                )
            ],
            "areas": [
                {
                    "id": area.id,
                    "name": area.name,
                    "floorId": area.floor_id,
                    "deviceCount": per_area.get(area.id, 0),
                }
                for area in sorted(
                    areas.areas.values(), key=lambda a: a.name.lower()
                )
            ],
        }

    def summary(self) -> dict:
        """Stav domu jednou větou.

        Ne výpis všeho. Člověk chce vědět: svítí někde, je zamčeno, je něco
        otevřené a neděje se něco zlého. Nic víc na domovskou obrazovku
        nepatří - jinak z ní je nekonečný seznam, ve kterém se nedá nic najít.
        """
        svetla: list[dict] = []
        otevrene: list[dict] = []
        odemcene: list[dict] = []
        upozorneni: list[dict] = []

        for view in self._visible():
            kind = view["capability"].get("kind")
            stav = view["state"]

            if kind == "light" and stav == "on":
                svetla.append(view)
            elif kind == "lock" and stav == "unlocked":
                odemcene.append(view)
            elif kind == "cover" and stav in ("open", "opening"):
                otevrene.append(view)
            elif kind == "binary_sensor" and stav == "on":
                if view["capability"].get("safety"):
                    upozorneni.append(view)
                elif view["deviceClass"] in OPENING_CLASSES:
                    otevrene.append(view)

        devices = dr.async_get(self.hass)
        areas = ar.async_get(self.hass)

        return {
            "lightsOn": len(svetla),
            "lightNames": [v["name"] for v in svetla[:5]],
            "openCount": len(otevrene),
            "openNames": [v["name"] for v in otevrene[:5]],
            "unlockedCount": len(odemcene),
            "unlockedNames": [v["name"] for v in odemcene[:5]],
            "alerts": upozorneni,
            "deviceCount": sum(
                1 for device in devices.devices.values() if not device.disabled_by
            ),
            "areaCount": len(areas.areas),
        }

    def weather_summary(self) -> dict | None:
        """Weather from the local HA weather entity, without a second provider."""
        states = [state for state in self.hass.states.async_all("weather")
                  if self.can_read(state.entity_id) and state.state not in ("unknown", "unavailable")]
        current = next((state for state in states if state.entity_id in
                        ("weather.forecast_home", "weather.home")), None)
        current = current or next(iter(states), None)
        if current is None:
            return None
        attrs = current.attributes
        forecast = attrs.get("forecast")
        upcoming = next((item for item in forecast if isinstance(item, dict)), None) \
            if isinstance(forecast, list) else None
        return {
            "entityId": current.entity_id,
            "location": self.hass.config.location_name or attrs.get("friendly_name", ""),
            "condition": current.state,
            "temperature": attrs.get("temperature"),
            "unit": attrs.get("temperature_unit", "°C"),
            "nextCondition": upcoming.get("condition") if upcoming else None,
            "nextTemperature": upcoming.get("temperature") if upcoming else None,
        }

    async def weather_forecast(self) -> dict | None:
        """Fetch HA's daily forecast independently of the main home model."""
        current = self.weather_summary()
        if current is None or not self.hass.services.has_service(
                "weather", "get_forecasts"):
            return current
        try:
            response = await self.hass.services.async_call(
                "weather", "get_forecasts", {"type": "daily"},
                target={"entity_id": current["entityId"]},
                blocking=True, return_response=True, context=Context(user_id=self.user.id),
            )
        except HomeAssistantError:
            return current
        data = response.get(current["entityId"], {}) if isinstance(response, dict) else {}
        forecast = data.get("forecast") if isinstance(data, dict) else None
        upcoming = next((item for item in forecast if isinstance(item, dict)), None) \
            if isinstance(forecast, list) else None
        if upcoming:
            current["nextCondition"] = upcoming.get("condition")
            current["nextTemperature"] = upcoming.get("temperature")
        return current

    def light_candidates(self) -> list[dict]:
        """Vše, co Home Assistant hlásí v doméně light.

        Správce tu vidí i to, co jsme zařadili jako spínač, a může nám to
        vrátit. Bez tohohle seznamu by musel obcházet jednu dlaždici po
        druhé a to u třiceti zásuvek nikdo dělat nebude.
        """
        areas = ar.async_get(self.hass)
        registry = er.async_get(self.hass)
        seznam = []

        for view in self._visible(technical=True):
            if view["domain"] != "light":
                continue
            entry = registry.async_get(view["id"])
            if entry is not None and entry.platform in TECHNICAL_PLATFORMS:
                continue

            area = areas.async_get_area(view["areaId"]) if view["areaId"] else None
            seznam.append(
                {
                    "id": view["id"],
                    "name": view["name"],
                    "room": area.name if area else None,
                    "kind": view["capability"].get("kind"),
                    "dimmable": bool(view["capability"].get("dimmable")),
                    "overridden": view["overridden"],
                }
            )

        seznam.sort(key=lambda p: ((p["room"] or "").lower(), p["name"].lower()))
        return seznam

    def favorites(self) -> list[dict]:
        """Co si správce označil jako často používané.

        Tohle je jádro domovské obrazovky. Běžný člen domácnosti dělá jen pár
        věcí - ty mají být na jedno klepnutí, zbytek se hledá v místnostech.
        """
        if self.settings is None:
            return []

        vybrane = []
        for entity_ref in self.settings.favorites:
            entity_id = refs.entity_id_for_ref(self.hass, entity_ref)
            if entity_id is None:
                continue
            view = self.entity(entity_id)
            if view is not None:
                vybrane.append(view)
        return vybrane

    def now_playing(self) -> list[dict]:
        """Co právě hraje.

        Přehled aktivních přehrávačů v modelu. Karta dashboardu si může
        nabídnout i neaktivní přehrávače, aby je šlo spustit.
        """
        return [
            view
            for view in self._visible()
            if view["capability"].get("kind") == "media_player"
            and view["state"] in ("playing", "paused")
        ]

    def attention(self) -> list[dict]:
        """Co je otevřené nebo odemčené.

        Taky se ukazuje jen když je co ukázat. Zavřený dům nepotřebuje
        kartu, která říká, že je zavřený - to už je ve stavu nahoře.
        """
        nalezene = []

        for view in self._visible():
            kind = view["capability"].get("kind")
            stav = view["state"]

            if kind == "lock" and stav == "unlocked":
                nalezene.append(view)
            elif kind == "cover" and stav in ("open", "opening"):
                nalezene.append(view)
            elif (
                kind == "binary_sensor"
                and stav == "on"
                and view["deviceClass"] in OPENING_CLASSES
            ):
                nalezene.append(view)

        return nalezene

    def room_summaries(self) -> list[dict]:
        """Místnosti jako karty se stručným stavem.

        Lidé myslí v místnostech, ne v entitách. Nejdřív dostanou přehled
        místností, teprve po klepnutí konkrétní ovládání.
        """
        souhrny = []

        for room in self.rooms():
            svetla = 0
            teplota = None
            problem = False

            for view in room["entities"]:
                kind = view["capability"].get("kind")
                if kind == "light" and view["state"] == "on":
                    svetla += 1
                elif kind == "sensor" and view["deviceClass"] == "temperature":
                    try:
                        teplota = round(float(view["state"]))
                    except (TypeError, ValueError):
                        teplota = None
                elif (
                    kind == "binary_sensor"
                    and view["state"] == "on"
                    and view["capability"].get("safety")
                ):
                    problem = True

            souhrny.append(
                {
                    "id": room["id"],
                    "name": room["name"],
                    "floorName": room["floorName"],
                    "count": len(room["entities"]),
                    "lightsOn": svetla,
                    "temperature": teplota,
                    "alert": problem,
                }
            )

        return souhrny


def _entity_sort_key(view: dict) -> tuple[int, int, str]:
    # Nedostupná zařízení až na konec, ať nepřekážejí funkčním.
    kind = view["capability"].get("kind", "unsupported")
    return (0 if view["available"] else 1, KIND_ORDER.get(kind, 99), view["name"].lower())


def _display_name(
    friendly: str | None, entity_name: str | None, device_name: str | None
) -> str | None:
    """Název, pod kterým zařízení zná uživatel.

    Home Assistant skládá friendly_name z názvu zařízení a názvu entity
    ("Světlo 1 ložnice Světlo"). Samotný název entity ("Světlo") je pro
    dvacet dlaždic stejný. Když název zařízení už slovo z názvu entity
    obsahuje, stačí název zařízení.
    """
    text = " ".join((friendly or entity_name or device_name or "").split())
    if not text:
        return None
    device = " ".join((device_name or "").split())
    entity = " ".join((entity_name or "").split())
    if (
        device
        and entity
        and text.casefold() == f"{device} {entity}".casefold()
        and entity.casefold() in device.casefold()
    ):
        text = device
    return text[0].upper() + text[1:]


def _room_sort_key(room: dict) -> tuple[int, int, str]:
    # Nezařazené entity vždy na konec.
    if room["id"] is None:
        return (1, 0, "")
    return (0, room["floorLevel"] or 0, (room["name"] or "").lower())
