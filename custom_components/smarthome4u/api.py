"""Interní API Smarthome4u.

Frontend mluví jen s tímhle API. Nikdy přímo s Home Assistantem a nikdy
nevolá libovolnou službu - povolené akce jsou v capability.py.
"""

from __future__ import annotations

import base64
import binascii
import hashlib
import logging
import os
import re
import tempfile
import uuid
from functools import wraps
from pathlib import Path
from typing import Any

from aiohttp import web
from homeassistant.components.http import HomeAssistantView
from homeassistant.core import Context, HomeAssistant
from homeassistant.helpers import area_registry as ar
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers import floor_registry as fr
from homeassistant.helpers.translation import async_get_translations
from homeassistant.loader import async_get_config_flows, async_get_integrations

from . import builder, capability, config_files, floorplan_files, flows, refs, storage, system, templates
from .const import API_BASE, DASHBOARD_EVENT, DOMAIN, LANGUAGE, USER_DIR, VERSION
from .home import Home

_LOGGER = logging.getLogger(__name__)

MAX_NAME = 80

# Klíče kroku průvodce, které smí opustit backend. Nic jiného se neposílá,
# aby se ven nedostaly interní objekty Home Assistantu.
FLOW_KEYS = (
    "type",
    "flow_id",
    "handler",
    "step_id",
    "errors",
    "description_placeholders",
    "last_step",
    "menu_options",
    "url",
    "progress_action",
    "reason",
    "title",
)


class ApiError(Exception):
    """Chyba, kterou má vidět uživatel."""

    def __init__(self, message: str, status: int = 400, code: str = "invalid_request"):
        super().__init__(message)
        self.message = message
        self.status = status
        self.code = code


def handler(func):
    """Převede výjimky na srozumitelnou odpověď bez stack trace."""

    @wraps(func)
    async def wrapper(self, request: web.Request, *args, **kwargs):
        try:
            return await func(self, request, *args, **kwargs)
        except ApiError as err:
            return web.json_response(
                {"error": err.code, "message": err.message}, status=err.status
            )
        except capability.ActionNotAllowed:
            return web.json_response(
                {"error": "action_not_allowed", "message": "Tuto akci nelze provést."},
                status=400,
            )
        except templates.TemplateError as err:
            return web.json_response(
                {"error": "template_error", "message": str(err)}, status=400
            )
        except config_files.ConfigFileError as err:
            return web.json_response(
                {"error": "config_file", "message": str(err)}, status=500
            )
        except Exception:  # noqa: BLE001 - uživatel nikdy nevidí stack trace
            _LOGGER.exception("Chyba v %s", func.__name__)
            return web.json_response(
                {
                    "error": "internal",
                    "message": "Něco se nepovedlo. Zkuste to prosím znovu.",
                },
                status=500,
            )

    return wrapper


def admin(func):
    """Operace, kterou smí provést jen správce."""

    @wraps(func)
    async def wrapper(self, request: web.Request, *args, **kwargs):
        self.require_admin(request)
        return await func(self, request, *args, **kwargs)

    return wrapper


def ha_admin(func):
    """Registry, configuration and system operations also require HA admin."""
    @wraps(func)
    async def wrapper(self, request: web.Request, *args, **kwargs):
        if not request["hass_user"].is_admin:
            raise ApiError("Vyžaduje správce Home Assistantu.", 403, "forbidden")
        return await func(self, request, *args, **kwargs)

    return wrapper


def technician(func):
    """House setup is available to an assigned technician or administrator."""

    @wraps(func)
    async def wrapper(self, request: web.Request, *args, **kwargs):
        if self.role(request) not in ("technician", "admin"):
            raise ApiError("Tohle může měnit jen technik domácnosti.", 403, "forbidden")
        return await func(self, request, *args, **kwargs)

    return wrapper


class Sh4uView(HomeAssistantView):
    """Základ pro všechny naše pohledy."""

    requires_auth = True

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass

    @property
    def settings(self):
        """Nastavení Smarthome4u. Načítá se při spuštění integrace."""
        return self.hass.data.get(DOMAIN, {}).get("settings")

    def presentation(self, request: web.Request):
        settings = self.settings
        if settings is None:
            return None
        return settings.presentation(request["hass_user"].id, self.role(request))

    def home_for(self, request: web.Request) -> Home:
        return Home(self.hass, self.presentation(request), user=request["hass_user"])

    def role(self, request: web.Request) -> str:
        user = request["hass_user"]
        settings = self.settings
        if settings is None:
            return "admin" if user.is_admin else "user"
        return settings.role(user.id, user.is_admin)

    def require_admin(self, request: web.Request) -> None:
        """Nastavovat smí jen správce. Ostatní dům ovládají, ale nenastavují."""
        if self.role(request) != "admin":
            raise ApiError(
                "Tohle může měnit jen správce domácnosti.", 403, "forbidden"
            )

    def entity_ref(self, value: Any) -> str:
        """Accept a stable ref or old entity_id and return a valid ref."""
        if not isinstance(value, str):
            raise ApiError("Zařízení už neexistuje.", 404, "unknown_entity")
        entity_ref = refs.normalize_ref(self.hass, value)
        if entity_ref is None:
            raise ApiError("Zařízení už neexistuje.", 404, "unknown_entity")
        return entity_ref

    def entity_id_from_ref(self, value: Any) -> str:
        if not isinstance(value, str):
            raise ApiError("Zařízení už neexistuje.", 404, "unknown_entity")
        entity_id = refs.entity_id_for_ref(self.hass, value)
        if entity_id is None:
            raise ApiError("Zařízení už neexistuje.", 404, "unknown_entity")
        return entity_id

    async def body(self, request: web.Request) -> dict[str, Any]:
        try:
            payload = await request.json()
        except ValueError as err:
            raise ApiError("Neplatný požadavek.") from err
        if not isinstance(payload, dict):
            raise ApiError("Neplatný požadavek.")
        return payload

    @staticmethod
    def name_of(payload: dict, key: str = "name") -> str:
        value = payload.get(key)
        if not isinstance(value, str) or not value.strip():
            raise ApiError("Zadejte prosím název.")
        if len(value) > MAX_NAME:
            raise ApiError(f"Název může mít nejvýš {MAX_NAME} znaků.")
        return value.strip()


# ----------------------------------------------------------------------
# Čtení
# ----------------------------------------------------------------------


class WeatherView(Sh4uView):
    url = f"{API_BASE}/weather"
    name = "api:smarthome4u:weather"

    @handler
    async def get(self, request: web.Request) -> web.Response:
        return web.json_response(await self.home_for(request).weather_forecast() or {})


class ModelView(Sh4uView):
    url = f"{API_BASE}/model"
    name = "api:smarthome4u:model"

    @handler
    async def get(self, request: web.Request) -> web.Response:
        user = request["hass_user"]
        settings = self.settings

        # První administrátor Home Assistantu se stane správcem.
        if settings is not None and settings.admin_user_id is None and user.is_admin:
            await settings.claim_admin(user.id)

        presentation = self.presentation(request)
        home = Home(self.hass, presentation, user=user)
        visible = settings.dashboards_for(user.id, self.role(request)) if settings else []
        selected = presentation.preset if presentation else "overview"
        # A local screen preference may only select an already visible dashboard.
        preferred = request.query.get("board")
        if preferred and any(item["id"] == preferred for item in visible):
            selected = preferred
        elif request.query.get("initial") == "1" and any(
                item["id"] == "overview" for item in visible):
            if selected != "overview" and presentation is not None:
                await presentation.set_preset("overview")
            selected = "overview"
        if selected not in {item["id"] for item in visible}:
            selected = visible[0]["id"] if visible else ""
        scene_choices = home.by_kind("scene")
        return web.json_response(
            {
                "version": VERSION,
                "haVersion": self.hass.config.as_dict().get("version"),
                "loaded": True,
                "connected": True,
                "user": {
                    "id": user.id,
                    "name": user.name,
                    "role": self.role(request),
                    "haAdmin": user.is_admin,
                },
                "preset": selected,
                "dashboards": visible,
                "dashboardTemplate": next((item["template"] for item in visible
                                           if item["id"] == selected), "overview"),
                "canEditDashboard": settings.can_edit_dashboard(
                    user.id, self.role(request), selected) if settings else False,
                "bigControls": presentation.big_controls if presentation else False,
                # Sestava plochy. None znamená "použij výchozí sestavu".
                "board": settings.board(selected) if settings and visible else None,
                "favorites": home.favorites(),
                "summary": home.summary(),
                "weather": home.weather_summary(),
                "roomSummaries": home.room_summaries(),
                "rooms": home.rooms(),
                "scenes": scene_choices[:8],
                "sceneChoices": scene_choices + home.by_kind("script"),
                "nowPlaying": home.now_playing(),
                "attention": home.attention(),
            }
        )


class SectionView(Sh4uView):
    url = f"{API_BASE}/sections/{{kind}}"
    name = "api:smarthome4u:sections"

    @handler
    async def get(self, request: web.Request, kind: str) -> web.Response:
        home = self.home_for(request)
        if kind == "scenes":
            return web.json_response(
                {
                    "scenes": home.by_kind("scene"),
                    "scripts": home.by_kind("script"),
                }
            )
        if kind == "automations":
            return web.json_response({"automations": home.by_kind("automation")})
        raise ApiError("Neznámá sekce.", 404, "unknown_section")


class EntityBatchView(Sh4uView):
    """Hromadné načtení změněných entit po realtime události."""

    url = f"{API_BASE}/entities/batch"
    name = "api:smarthome4u:entities:batch"

    @handler
    async def post(self, request: web.Request) -> web.Response:
        payload = await self.body(request)
        ids = payload.get("ids")
        if not isinstance(ids, list) or len(ids) > 500:
            raise ApiError("Neplatný požadavek.")

        home = self.home_for(request)
        entities = [
            view
            for entity_id in ids
            if isinstance(entity_id, str)
            and (view := home.entity(entity_id)) is not None
        ]
        return web.json_response({"entities": entities})


class StructureView(Sh4uView):
    url = f"{API_BASE}/structure"
    name = "api:smarthome4u:structure"

    @handler
    async def get(self, request: web.Request) -> web.Response:
        return web.json_response(self.home_for(request).structure())


class TemplatesView(Sh4uView):
    url = f"{API_BASE}/templates"
    name = "api:smarthome4u:templates"

    @handler
    async def get(self, request: web.Request) -> web.Response:
        return web.json_response({"templates": templates.TEMPLATES})


# ----------------------------------------------------------------------
# Ovládání
# ----------------------------------------------------------------------


class ActionView(Sh4uView):
    url = f"{API_BASE}/action"
    name = "api:smarthome4u:action"

    @handler
    async def post(self, request: web.Request) -> web.Response:
        payload = await self.body(request)
        entity_id = payload.get("entityId")
        action = payload.get("action")

        if not isinstance(entity_id, str) or not isinstance(action, str):
            raise ApiError("Chybí zařízení nebo akce.")

        home = self.home_for(request)
        view = home.entity(entity_id)
        if view is None:
            raise ApiError("Zařízení už neexistuje.", 404, "unknown_entity")

        if not home.can_control(entity_id):
            raise ApiError("K ovládání nemáte oprávnění.", 403, "forbidden")

        domain, service, data = capability.resolve_action(
            view["capability"].get("kind", "unsupported"),
            view["domain"],
            action,
            payload.get("value"),
        )

        await self.hass.services.async_call(
            domain, service, data, blocking=False, target={"entity_id": entity_id},
            context=Context(user_id=request["hass_user"].id),
        )
        return web.json_response({"ok": True})


# ----------------------------------------------------------------------
# Zařízení
# ----------------------------------------------------------------------


class DevicesView(Sh4uView):
    url = f"{API_BASE}/devices"
    name = "api:smarthome4u:devices"

    @handler
    async def get(self, request: web.Request) -> web.Response:
        devices = self.home_for(request).device_list()
        info = await _configured_integrations(self.hass)
        for device in devices:
            domain = device.pop("integrationDomain", None)
            device["integrationName"] = info.get(domain, {}).get("name") if domain else None
        return web.json_response({"devices": devices})


class HelpersView(Sh4uView):
    url = f"{API_BASE}/helpers"
    name = "api:smarthome4u:helpers"

    @handler
    async def get(self, request: web.Request) -> web.Response:
        return web.json_response({"helpers": self.home_for(request).helpers()})


class DeviceView(Sh4uView):
    url = f"{API_BASE}/devices/{{device_id}}"
    name = "api:smarthome4u:device"

    @handler
    async def get(self, request: web.Request, device_id: str) -> web.Response:
        detail = self.home_for(request).device_detail(device_id)
        if detail is None:
            raise ApiError("Zařízení už neexistuje.", 404, "unknown_device")
        return web.json_response(detail)

    @handler
    @technician
    @ha_admin
    async def post(self, request: web.Request, device_id: str) -> web.Response:
        devices = dr.async_get(self.hass)
        if devices.async_get(device_id) is None:
            raise ApiError("Zařízení už neexistuje.", 404, "unknown_device")

        payload = await self.body(request)
        changes: dict[str, Any] = {}

        if "name" in payload:
            changes["name_by_user"] = self.name_of(payload)
        if "areaId" in payload:
            changes["area_id"] = _area_or_none(self.hass, payload["areaId"])

        if not changes:
            raise ApiError("Není co uložit.")

        devices.async_update_device(device_id, **changes)
        return web.json_response({"ok": True})


class EntityView(Sh4uView):
    url = f"{API_BASE}/entities/{{entity_id}}"
    name = "api:smarthome4u:entity"

    @handler
    @technician
    @ha_admin
    async def post(self, request: web.Request, entity_id: str) -> web.Response:
        registry = er.async_get(self.hass)
        if registry.async_get(entity_id) is None:
            raise ApiError(
                "Tuhle položku nejde přejmenovat. Vznikla mimo registr "
                "Home Assistantu.",
                400,
                "not_in_registry",
            )

        payload = await self.body(request)
        changes: dict[str, Any] = {}

        if "name" in payload:
            changes["name"] = self.name_of(payload)
        if "areaId" in payload:
            changes["area_id"] = _area_or_none(self.hass, payload["areaId"])

        if not changes:
            raise ApiError("Není co uložit.")

        registry.async_update_entity(entity_id, **changes)
        return web.json_response({"ok": True})


def _area_or_none(hass: HomeAssistant, value: Any) -> str | None:
    if value in (None, ""):
        return None
    if not isinstance(value, str) or ar.async_get(hass).async_get_area(value) is None:
        raise ApiError("Taková místnost neexistuje.")
    return value


# ----------------------------------------------------------------------
# Místnosti a patra
# ----------------------------------------------------------------------


class AreasView(Sh4uView):
    url = f"{API_BASE}/structure/areas"
    name = "api:smarthome4u:areas"

    @handler
    @technician
    @ha_admin
    async def post(self, request: web.Request) -> web.Response:
        payload = await self.body(request)
        floor_id = payload.get("floorId")
        if floor_id not in (None, "") and _floor(self.hass, floor_id) is None:
            raise ApiError("Takové patro neexistuje.")

        ar.async_get(self.hass).async_create(
            self.name_of(payload), floor_id=floor_id or None
        )
        return web.json_response({"ok": True})


class AreaView(Sh4uView):
    url = f"{API_BASE}/structure/areas/{{area_id}}"
    name = "api:smarthome4u:area"

    @handler
    @technician
    @ha_admin
    async def post(self, request: web.Request, area_id: str) -> web.Response:
        areas = ar.async_get(self.hass)
        if areas.async_get_area(area_id) is None:
            raise ApiError("Místnost už neexistuje.", 404, "unknown_area")

        payload = await self.body(request)
        changes: dict[str, Any] = {}

        if "name" in payload:
            changes["name"] = self.name_of(payload)
        if "floorId" in payload:
            floor_id = payload["floorId"]
            if floor_id not in (None, "") and _floor(self.hass, floor_id) is None:
                raise ApiError("Takové patro neexistuje.")
            changes["floor_id"] = floor_id or None

        if not changes:
            raise ApiError("Není co uložit.")

        areas.async_update(area_id, **changes)
        return web.json_response({"ok": True})


class AreaDeleteView(Sh4uView):
    url = f"{API_BASE}/structure/areas/{{area_id}}/delete"
    name = "api:smarthome4u:area:delete"

    @handler
    @technician
    @ha_admin
    async def post(self, request: web.Request, area_id: str) -> web.Response:
        areas = ar.async_get(self.hass)
        if areas.async_get_area(area_id) is None:
            raise ApiError("Místnost už neexistuje.", 404, "unknown_area")
        # Smazání místnosti nemaže zařízení. Zůstanou nezařazená.
        areas.async_delete(area_id)
        return web.json_response({"ok": True})


class FloorsView(Sh4uView):
    url = f"{API_BASE}/structure/floors"
    name = "api:smarthome4u:floors"

    @handler
    @technician
    @ha_admin
    async def post(self, request: web.Request) -> web.Response:
        payload = await self.body(request)
        fr.async_get(self.hass).async_create(
            self.name_of(payload), level=_level(payload.get("level", 0))
        )
        return web.json_response({"ok": True})


class FloorView(Sh4uView):
    url = f"{API_BASE}/structure/floors/{{floor_id}}"
    name = "api:smarthome4u:floor"

    @handler
    @technician
    @ha_admin
    async def post(self, request: web.Request, floor_id: str) -> web.Response:
        floors = fr.async_get(self.hass)
        if floors.async_get_floor(floor_id) is None:
            raise ApiError("Patro už neexistuje.", 404, "unknown_floor")

        payload = await self.body(request)
        changes: dict[str, Any] = {}

        if "name" in payload:
            changes["name"] = self.name_of(payload)
        if "level" in payload:
            changes["level"] = _level(payload["level"])

        if not changes:
            raise ApiError("Není co uložit.")

        floors.async_update(floor_id, **changes)
        return web.json_response({"ok": True})


class FloorDeleteView(Sh4uView):
    url = f"{API_BASE}/structure/floors/{{floor_id}}/delete"
    name = "api:smarthome4u:floor:delete"

    @handler
    @technician
    @ha_admin
    async def post(self, request: web.Request, floor_id: str) -> web.Response:
        floors = fr.async_get(self.hass)
        if floors.async_get_floor(floor_id) is None:
            raise ApiError("Patro už neexistuje.", 404, "unknown_floor")
        floors.async_delete(floor_id)
        return web.json_response({"ok": True})


def _floor(hass: HomeAssistant, floor_id: str):
    return fr.async_get(hass).async_get_floor(floor_id)


def _level(value: Any) -> int:
    if not isinstance(value, int) or isinstance(value, bool) or not -10 <= value <= 50:
        raise ApiError("Podlaží musí být celé číslo.")
    return value


# ----------------------------------------------------------------------
# Integrace a průvodce přidáním
# ----------------------------------------------------------------------


async def _integration_catalog(hass: HomeAssistant) -> list[dict]:
    """Co jde přidat průvodcem. Manifestů jsou stovky, načítá se to jednou.

    Entity a systémové integrace se nenabízejí - laika by jen mátly.
    Pomocníci zůstávají, jen se poznají podle typu.
    """
    store = hass.data.setdefault(DOMAIN, {})
    if "catalog" in store:
        return store["catalog"]

    domains = await async_get_config_flows(hass)
    loaded = await async_get_integrations(hass, domains)

    katalog: list[dict] = []
    names: dict[str, str] = {}

    for domain, item in loaded.items():
        if isinstance(item, Exception):
            continue

        name = getattr(item, "name", domain) or domain
        typ = getattr(item, "integration_type", None) or "integration"
        names[domain] = name

        if typ in ("entity", "system"):
            continue
        katalog.append({"domain": domain, "name": name, "type": typ})

    katalog.sort(key=lambda polozka: polozka["name"].lower())
    store["catalog"] = katalog
    store["names"] = names
    return katalog


async def _integration_names(hass: HomeAssistant) -> dict[str, str]:
    """Názvy integrací podle domény."""
    await _integration_catalog(hass)
    return hass.data.get(DOMAIN, {}).get("names", {})


async def _render(hass: HomeAssistant, result: dict) -> web.Response:
    domain = result.get("handler") or ""
    names = await _integration_names(hass)

    resources = {}
    if domain:
        try:
            resources = await async_get_translations(
                hass, LANGUAGE, "config", {domain}
            )
        except Exception:  # noqa: BLE001 - bez překladů to jde taky
            _LOGGER.debug("Překlady pro %s se nepodařilo načíst", domain)

    payload = flows.normalize_step(
        _serialize(result), resources, names.get(domain, domain)
    )
    payload["domain"] = domain
    return web.json_response(payload)


def _serialize(result: dict) -> dict:
    """Vybere z výsledku jen to, co smí ven, a přeloží schéma na seznam polí."""
    data = {}
    for key in FLOW_KEYS:
        if key in result:
            value = result[key]
            data[key] = getattr(value, "value", value) if key == "type" else value

    data["data_schema"] = _convert_schema(result.get("data_schema"))
    return data


def _convert_schema(schema) -> list:
    """Převede voluptuous schéma na seznam polí pro frontend.

    Balíček voluptuous_serialize je deklarovaný v manifestu, takže si ho
    Home Assistant doinstaluje. Kdyby přesto chyběl, průvodce ukáže krok bez
    polí místo toho, aby spadla celá integrace.
    """
    if schema is None:
        return []

    try:
        import voluptuous_serialize
    except ImportError:
        _LOGGER.error(
            "Chybí balíček voluptuous-serialize. Průvodce přidáním integrace "
            "nemůže zobrazit formuláře. Zkuste restartovat Home Assistant."
        )
        return []

    try:
        return voluptuous_serialize.convert(
            schema, custom_serializer=cv.custom_serializer
        )
    except Exception:  # noqa: BLE001 - neznámé schéma nesmí shodit průvodce
        _LOGGER.warning("Schéma kroku se nepodařilo přeložit")
        return []


# Součásti Home Assistantu, které laik nepřidával a nemá je mazat.
SYSTEM_DOMAINS = frozenset({
    "analytics", "backup", "cloud", "go2rtc", "hassio", "sun",
    "homeassistant_hardware", "homeassistant_green", "homeassistant_yellow",
    "homeassistant_sky_connect", "radio_browser", "shopping_list",
})


async def _configured_integrations(hass: HomeAssistant) -> dict[str, dict]:
    """Název a druh jen u připojených integrací. Manifesty už má HA v paměti."""
    domains = {entry.domain for entry in hass.config_entries.async_entries()}
    loaded = await async_get_integrations(hass, domains)
    info: dict[str, dict] = {}
    for domain in domains:
        item = loaded.get(domain)
        if item is None or isinstance(item, Exception):
            info[domain] = {"name": domain, "system": domain in SYSTEM_DOMAINS}
            continue
        typ = getattr(item, "integration_type", None)
        info[domain] = {
            "name": getattr(item, "name", domain) or domain,
            "system": domain in SYSTEM_DOMAINS or typ == "system",
        }
    return info


class IntegrationsView(Sh4uView):
    url = f"{API_BASE}/integrations"
    name = "api:smarthome4u:integrations"

    @handler
    @technician
    @ha_admin
    async def get(self, request: web.Request) -> web.Response:
        # Na pouhý seznam nenačítejte stovky manifestů katalogu,
        # jen manifesty toho, co je opravdu připojené.
        info = await _configured_integrations(self.hass)
        devices = dr.async_get(self.hass)

        per_entry: dict[str, int] = {}
        for device in devices.devices.values():
            if device.primary_config_entry:
                per_entry[device.primary_config_entry] = (
                    per_entry.get(device.primary_config_entry, 0) + 1
                )

        configured = [
            {
                "entryId": entry.entry_id,
                "domain": entry.domain,
                "title": entry.title,
                "name": info.get(entry.domain, {}).get("name", entry.domain),
                "system": info.get(entry.domain, {}).get("system", False),
                "state": entry.state.value if entry.state else None,
                "deviceCount": per_entry.get(entry.entry_id, 0),
            }
            for entry in self.hass.config_entries.async_entries()
            if entry.source != "ignore"
        ]
        configured.sort(key=lambda item: (item["name"] or "").lower())

        discovered = [
            {
                "flowId": flow["flow_id"],
                "handler": flow["handler"],
                "name": info.get(flow["handler"], {}).get("name", flow["handler"]),
                "title": (flow.get("context") or {})
                .get("title_placeholders", {})
                .get("name"),
            }
            for flow in self.hass.config_entries.flow.async_progress()
            if flow.get("context", {}).get("source") != "user"
        ]

        return web.json_response(
            {"configured": configured, "discovered": discovered}
        )


class AvailableView(Sh4uView):
    url = f"{API_BASE}/integrations/available"
    name = "api:smarthome4u:integrations:available"

    @handler
    @technician
    @ha_admin
    async def get(self, request: web.Request) -> web.Response:
        katalog = await _integration_catalog(self.hass)
        return web.json_response(
            {
                "available": [i for i in katalog if i["type"] != "helper"],
                "helpers": [i for i in katalog if i["type"] == "helper"],
            }
        )


class FlowStartView(Sh4uView):
    url = f"{API_BASE}/integrations/flow"
    name = "api:smarthome4u:flow:start"

    @handler
    @technician
    @ha_admin
    async def post(self, request: web.Request) -> web.Response:
        payload = await self.body(request)
        handler_domain = payload.get("handler")
        if not isinstance(handler_domain, str) or not handler_domain:
            raise ApiError("Vyberte prosím, co chcete přidat.")

        result = await self.hass.config_entries.flow.async_init(
            handler_domain,
            context={"source": "user", "show_advanced_options": False},
        )
        return await _render(self.hass, result)


class FlowStepView(Sh4uView):
    url = f"{API_BASE}/integrations/flow/{{flow_id}}"
    name = "api:smarthome4u:flow:step"

    @handler
    @technician
    @ha_admin
    async def get(self, request: web.Request, flow_id: str) -> web.Response:
        for flow in self.hass.config_entries.flow.async_progress():
            if flow["flow_id"] == flow_id:
                result = await self.hass.config_entries.flow.async_configure(flow_id)
                return await _render(self.hass, result)
        raise ApiError("Průvodce už skončil.", 404, "flow_gone")

    @handler
    @technician
    @ha_admin
    async def post(self, request: web.Request, flow_id: str) -> web.Response:
        payload = await self.body(request)
        data = payload.get("data")
        if not isinstance(data, dict):
            raise ApiError("Neplatný požadavek.")

        result = await self.hass.config_entries.flow.async_configure(flow_id, data)
        return await _render(self.hass, result)


class FlowAbortView(Sh4uView):
    url = f"{API_BASE}/integrations/flow/{{flow_id}}/abort"
    name = "api:smarthome4u:flow:abort"

    @handler
    @technician
    @ha_admin
    async def post(self, request: web.Request, flow_id: str) -> web.Response:
        try:
            self.hass.config_entries.flow.async_abort(flow_id)
        except Exception:  # noqa: BLE001 - průvodce mohl skončit sám
            _LOGGER.debug("Průvodce %s už neexistuje", flow_id)
        return web.json_response({"ok": True})


class EntryDeleteView(Sh4uView):
    url = f"{API_BASE}/integrations/{{entry_id}}/delete"
    name = "api:smarthome4u:integration:delete"

    @handler
    @technician
    @ha_admin
    async def post(self, request: web.Request, entry_id: str) -> web.Response:
        if self.hass.config_entries.async_get_entry(entry_id) is None:
            raise ApiError("Tenhle systém už připojený není.", 404, "unknown_entry")
        await self.hass.config_entries.async_remove(entry_id)
        return web.json_response({"ok": True})


# ----------------------------------------------------------------------
# Automatizace a scény
# ----------------------------------------------------------------------


class AutomationsView(Sh4uView):
    url = f"{API_BASE}/automations"
    name = "api:smarthome4u:automations"

    @handler
    @technician
    @ha_admin
    async def post(self, request: web.Request) -> web.Response:
        payload = await self.body(request)
        template_id = payload.get("templateId")
        data = payload.get("data")

        if not isinstance(template_id, str) or not isinstance(data, dict):
            raise ApiError("Chybí šablona nebo výběr zařízení.")

        automation_id, config = templates.build(
            template_id, self.name_of(payload), data
        )
        config["id"] = automation_id
        await config_files.save_automation(self.hass, Context(user_id=request["hass_user"].id), config)
        return web.json_response({"ok": True, "id": automation_id})


class AutomationBuildView(Sh4uView):
    """Vytvoření a úprava automatizace z editoru.

    Stejný model používá jednoduchý editor KDYŽ / A ZÁROVEŇ / PAK i skládačka,
    takže obě cesty vyrobí stejnou automatizaci.
    """

    url = f"{API_BASE}/automations/build"
    name = "api:smarthome4u:automations:build"

    @handler
    @technician
    @ha_admin
    async def post(self, request: web.Request) -> web.Response:
        payload = await self.body(request)
        model = payload.get("model")
        if not isinstance(model, dict):
            raise ApiError("Chybí popis automatizace.")

        try:
            automation_id, config = builder.build(model)
        except builder.BuilderError as err:
            raise ApiError(str(err)) from err

        await config_files.save_automation(self.hass, Context(user_id=request["hass_user"].id), config)
        return web.json_response({"ok": True, "id": automation_id})


class AutomationModelView(Sh4uView):
    """Načte automatizaci zpátky do editoru.

    Co se nevejde do našeho modelu, se neupravuje. Nikdy nic
    nezjednodušujeme destruktivně.
    """

    url = f"{API_BASE}/automations/{{automation_id}}/model"
    name = "api:smarthome4u:automation:model"

    @handler
    @technician
    @ha_admin
    async def get(self, request: web.Request, automation_id: str) -> web.Response:
        config = await config_files.read_automation(self.hass, automation_id)
        if config is None:
            raise ApiError(
                "Tuhle automatizaci jsme nenašli. Možná vznikla jinde.",
                404,
                "unknown_automation",
            )

        model = builder.parse(config)
        if model is None:
            return web.json_response({"advanced": True, "alias": config.get("alias")})

        return web.json_response({"advanced": False, "model": model})


class AutomationDeleteView(Sh4uView):
    url = f"{API_BASE}/automations/{{automation_id}}/delete"
    name = "api:smarthome4u:automation:delete"

    @handler
    @technician
    @ha_admin
    async def post(self, request: web.Request, automation_id: str) -> web.Response:
        await config_files.delete_automation(self.hass, Context(user_id=request["hass_user"].id), automation_id)
        return web.json_response({"ok": True})


# Schopnosti, jejichž stav má smysl uložit do scény.
SNAPSHOT_KINDS = frozenset({"light", "switch", "cover", "climate", "fan"})

SNAPSHOT_ATTRIBUTES = {
    "light": ("brightness", "color_temp_kelvin", "rgb_color"),
    "cover": ("current_position",),
    "climate": ("temperature",),
    "fan": ("percentage",),
}


class ScenesView(Sh4uView):
    url = f"{API_BASE}/scenes"
    name = "api:smarthome4u:scenes"

    @handler
    @technician
    @ha_admin
    async def post(self, request: web.Request) -> web.Response:
        payload = await self.body(request)
        selected = payload.get("entityRefs")
        views = []
        if selected is not None:
            if not isinstance(selected, list) or not 1 <= len(selected) <= 100:
                raise ApiError("Vyberte alespoň jedno zařízení, nejvýš 100.")
            home = self.home_for(request)
            for entity_ref in selected:
                view = home.entity(self.entity_id_from_ref(entity_ref))
                if view is None or view["capability"].get("kind") not in SNAPSHOT_KINDS:
                    raise ApiError("Tohle zařízení nejde uložit do scény.")
                if not view["available"]:
                    raise ApiError("Nedostupné zařízení nejde uložit do scény.")
                views.append(view)
        else:
            # Starší verze frontendu posílají celou místnost.
            area_id = payload.get("areaId")
            if not isinstance(area_id, str) or _area_or_none(self.hass, area_id) is None:
                raise ApiError("Vyberte prosím místnost.")
            views = [view for room in self.home_for(request).rooms()
                     if room["id"] == area_id for view in room["entities"]]

        snapshot: dict[str, Any] = {}
        for view in views:
            kind = view["capability"].get("kind")
            if kind not in SNAPSHOT_KINDS or not view["available"]:
                continue
            record: dict[str, Any] = {"state": view["state"]}
            for key in SNAPSHOT_ATTRIBUTES.get(kind, ()):
                if view["attributes"].get(key) is not None:
                    record[key] = view["attributes"][key]
            snapshot[view["id"]] = record

        if not snapshot:
            raise ApiError("Vybraná zařízení nemají stav, který lze uložit.")
        if not self.hass.services.has_service("scene", "reload"):
            raise ApiError("Scény nejsou v Home Assistantu aktivní.", 503, "scene_unavailable")

        scene_id = uuid.uuid4().hex
        await config_files.save_scene(
            self.hass, Context(user_id=request["hass_user"].id),
            {"id": scene_id, "name": self.name_of(payload), "entities": snapshot},
        )
        return web.json_response(
            {"ok": True, "id": scene_id, "count": len(snapshot)}
        )


class SceneDeleteView(Sh4uView):
    url = f"{API_BASE}/scenes/{{scene_id}}/delete"
    name = "api:smarthome4u:scene:delete"

    @handler
    @technician
    @ha_admin
    async def post(self, request: web.Request, scene_id: str) -> web.Response:
        await config_files.delete_scene(self.hass, Context(user_id=request["hass_user"].id), scene_id)
        return web.json_response({"ok": True})


# Krátké bezpečné akce, které mají ve skriptu jednoznačný význam bez hodnoty.
SCRIPT_ACTIONS = {
    "light": frozenset({"turn_on", "turn_off"}),
    "switch": frozenset({"turn_on", "turn_off"}),
    "cover": frozenset({"open", "close"}),
    "fan": frozenset({"turn_on", "turn_off"}),
    "climate": frozenset({"turn_on", "turn_off"}),
    "lock": frozenset({"lock", "unlock"}),
    "scene": frozenset({"activate"}),
    "script": frozenset({"run"}),
    "button": frozenset({"press"}),
    "media_player": frozenset({"play_pause", "stop"}),
}


class ScriptsView(Sh4uView):
    url = f"{API_BASE}/scripts"
    name = "api:smarthome4u:scripts"

    @handler
    @technician
    @ha_admin
    async def post(self, request: web.Request) -> web.Response:
        payload = await self.body(request)
        name = self.name_of(payload)
        steps = payload.get("steps")
        if not isinstance(steps, list) or not 1 <= len(steps) <= 20:
            raise ApiError("Přidejte 1 až 20 kroků skriptu.")

        home = self.home_for(request)
        sequence = []
        for step in steps:
            if not isinstance(step, dict) or not isinstance(step.get("action"), str):
                raise ApiError("Neplatný krok skriptu.")
            view = home.entity(self.entity_id_from_ref(step.get("entityRef")))
            if view is None:
                raise ApiError("Zařízení už neexistuje.")
            kind = view["capability"].get("kind")
            action = step["action"]
            if action not in SCRIPT_ACTIONS.get(kind, ()):
                raise ApiError("Tuto akci nelze přidat do skriptu.")
            domain, service, data = capability.resolve_action(kind, view["domain"], action)
            item = {"action": f"{domain}.{service}", "target": {"entity_id": view["id"]}}
            if data:
                item["data"] = data
            sequence.append(item)

        script_id = f"sh4u_{uuid.uuid4().hex[:16]}"
        if not self.hass.services.has_service("script", "reload"):
            raise ApiError("Skripty nejsou v Home Assistantu aktivní.", 503, "script_unavailable")
        await config_files.save_script(
            self.hass, Context(user_id=request["hass_user"].id), script_id, {"alias": name, "sequence": sequence, "mode": "single"}
        )
        return web.json_response({"ok": True, "id": script_id})


class ScriptDeleteView(Sh4uView):
    url = f"{API_BASE}/scripts/{{script_id}}/delete"
    name = "api:smarthome4u:script:delete"

    @handler
    @technician
    @ha_admin
    async def post(self, request: web.Request, script_id: str) -> web.Response:
        if not script_id.startswith("sh4u_") or len(script_id) != 21:
            raise ApiError("Tento skript nelze smazat z této aplikace.")
        await config_files.delete_script(self.hass, Context(user_id=request["hass_user"].id), script_id)
        return web.json_response({"ok": True})


# ----------------------------------------------------------------------
# Nastavení Smarthome4u
# ----------------------------------------------------------------------


class SettingsView(Sh4uView):
    url = f"{API_BASE}/settings"
    name = "api:smarthome4u:settings"

    @handler
    async def get(self, request: web.Request) -> web.Response:
        settings = self.settings
        presentation = self.presentation(request)
        if settings is None:
            raise ApiError("Nastavení není k dispozici.", 503, "not_ready")

        visible = settings.dashboards_for(request["hass_user"].id, self.role(request))
        is_owner = self.role(request) == "admin"
        users = {}
        if is_owner:
            for user in await self.hass.auth.async_get_users():
                if not user.system_generated and user.is_active:
                    users[user.id] = user.name

        return web.json_response(
            {
                "role": self.role(request),
                "preset": presentation.preset if any(
                    item["id"] == presentation.preset for item in visible
                ) else (visible[0]["id"] if visible else ""),
                "presets": [item["id"] for item in visible],
                "dashboards": visible,
                "dashboardAssignments": (
                    settings.data.get("dashboardAssignments", {}) if is_owner else {}
                ),
                "unavailable": list(storage.PRIPRAVUJE_SE),
                "adminUserId": settings.admin_user_id if is_owner else None,
                "roles": settings.data.get("roles", {}) if is_owner else {},
                "kiosk": presentation.kiosk,
                "landing": presentation.landing,
                "bigControls": presentation.big_controls,
                "hasLayout": bool(
                    presentation.layout["rooms"] or presentation.layout["entities"]
                ),
                "users": [{"id": uid, "name": name} for uid, name in users.items()],
                "kinds": list(capability.PRERADITELNE),
                "overrides": settings.overrides if is_owner else {},
                "lights": self.home_for(request).light_candidates() if is_owner else [],
            }
        )

    @handler
    async def post(self, request: web.Request) -> web.Response:
        settings = self.settings
        presentation = self.presentation(request)
        if settings is None:
            raise ApiError("Nastavení není k dispozici.", 503, "not_ready")

        payload = await self.body(request)

        # Validate owner-only changes before writing any personal preferences.
        if "adminUserId" in payload:
            self.require_admin(request)

        if "preset" in payload:
            allowed = settings.dashboards_for(request["hass_user"].id, self.role(request))
            if payload["preset"] not in {item["id"] for item in allowed}:
                raise ApiError("Neznámá podoba dashboardu.")
            try:
                await presentation.set_preset(payload["preset"])
            except ValueError as err:
                raise ApiError("Tahle podoba dashboardu zatím nejde vybrat.") from err

        if "kiosk" in payload or "landing" in payload:
            kiosk = payload.get("kiosk", presentation.kiosk)
            landing = payload.get("landing", presentation.landing)
            if not isinstance(kiosk, bool) or not isinstance(landing, bool):
                raise ApiError("Neplatný požadavek.")
            await presentation.set_kiosk(kiosk, landing)
            self.hass.bus.async_fire(DASHBOARD_EVENT, {
                "user_id": request["hass_user"].id, "preferences": True,
            })

        if "bigControls" in payload:
            hodnota = payload["bigControls"]
            if not isinstance(hodnota, bool):
                raise ApiError("Neplatný požadavek.")
            await presentation.set_big_controls(hodnota)

        if "adminUserId" in payload:
            novy = payload["adminUserId"]
            if not isinstance(novy, str) or not novy:
                raise ApiError("Vyberte prosím účet správce.")

            uzivatel = await self.hass.auth.async_get_user(novy)
            if uzivatel is None:
                raise ApiError("Takový účet neexistuje.")
            if not uzivatel.is_admin:
                raise ApiError(
                    "Správcem Smarthome4u může být jen administrátor "
                    "Home Assistantu."
                )
            await settings.set_admin(novy)

        return web.json_response({"ok": True})


class PresetView(Sh4uView):
    """A member may choose a dashboard without changing anyone else's view."""

    url = f"{API_BASE}/preset"
    name = "api:smarthome4u:preset"

    @handler
    async def post(self, request: web.Request) -> web.Response:
        presentation = self.presentation(request)
        if presentation is None:
            raise ApiError("Nastavení není k dispozici.", 503, "not_ready")
        payload = await self.body(request)
        preset = payload.get("preset")
        allowed = self.settings.dashboards_for(request["hass_user"].id, self.role(request))
        if preset not in {item["id"] for item in allowed}:
            raise ApiError("Neznámá podoba plochy.")
        await presentation.set_preset(preset)
        return web.json_response({"ok": True})


class DashboardCatalogView(Sh4uView):
    """Accounts manage their own dashboards; the owner assigns shared ones."""

    url = f"{API_BASE}/dashboards"
    name = "api:smarthome4u:dashboards"

    @handler
    async def post(self, request: web.Request) -> web.Response:
        payload = await self.body(request)
        action = payload.get("action")
        settings = self.settings
        if settings is None:
            raise ApiError("Nastavení není k dispozici.", 503, "not_ready")
        user_id = request["hass_user"].id
        role = self.role(request)
        if action == "create":
            name = self.name_of(payload)
            template = payload.get("template", "blank")
            if template not in ("blank", "overview", *storage.PRESETY):
                raise ApiError("Neznámá šablona.")
            ident = await settings.create_dashboard(
                name, template, None if role == "admin" else user_id)
            await self.presentation(request).set_preset(ident)
        elif action == "restoreOverview":
            self.require_admin(request)
            ident = await settings.restore_overview()
        elif action in ("rename", "delete", "assign"):
            ident = payload.get("id")
            if ident not in settings.dashboard_ids():
                raise ApiError("Dashboard už neexistuje.", 404, "unknown_dashboard")
            if action == "assign":
                self.require_admin(request)
            elif not settings.can_edit_dashboard(user_id, role, ident):
                raise ApiError("Tento dashboard nemůžete upravit.", 403, "forbidden")
            if action == "rename":
                await settings.rename_dashboard(ident, self.name_of(payload))
            elif action == "delete":
                try:
                    await settings.delete_dashboard(ident)
                except ValueError as err:
                    raise ApiError("Poslední dashboard nelze smazat.") from err
            else:
                user_id = payload.get("userId")
                if not isinstance(user_id, str) or not user_id:
                    raise ApiError("Vyberte účet.")
                user = await self.hass.auth.async_get_user(user_id)
                if user is None or not user.is_active or user.system_generated:
                    raise ApiError("Takový účet neexistuje.", 404, "unknown_user")
                await settings.assign_dashboard(user_id, ident)
        else:
            raise ApiError("Neznámá akce.")
        self.hass.bus.async_fire(DASHBOARD_EVENT, {"user_id": None, "preset": None})
        return web.json_response({"ok": True, "id": ident})


class RoleView(Sh4uView):
    """Only the owner can grant or revoke installer privileges."""

    url = f"{API_BASE}/roles/{{user_id}}"
    name = "api:smarthome4u:roles"

    @handler
    @admin
    async def post(self, request: web.Request, user_id: str) -> web.Response:
        settings = self.settings
        payload = await self.body(request)
        role = payload.get("role")
        if role not in ("user", "technician"):
            raise ApiError("Neplatná role.")
        user = await self.hass.auth.async_get_user(user_id)
        if user is None or not user.is_active or user.system_generated:
            raise ApiError("Takový účet neexistuje.", 404, "unknown_user")
        if user_id == settings.admin_user_id:
            raise ApiError("Roli správce zde nelze změnit.")
        await settings.set_role(user_id, role)
        return web.json_response({"ok": True})


class SystemView(Sh4uView):
    """Stav systému - verze, aktualizace, místo na disku."""

    url = f"{API_BASE}/system"
    name = "api:smarthome4u:system"

    @handler
    @technician
    @ha_admin
    async def get(self, request: web.Request) -> web.Response:
        return web.json_response(system.overview(self.hass))


class UpdateInstallView(Sh4uView):
    url = f"{API_BASE}/system/update/{{entity_id}}"
    name = "api:smarthome4u:system:update"

    @handler
    @admin
    async def post(self, request: web.Request, entity_id: str) -> web.Response:
        if not entity_id.startswith("update."):
            raise ApiError("Tohle není aktualizace.")
        if self.home_for(request).entity(entity_id) is None:
            raise ApiError("Aktualizace už není k dispozici.", 404, "unknown_entity")

        if not self.home_for(request).can_control(entity_id):
            raise ApiError("Chybí oprávnění.", 403, "forbidden")
        await self.hass.services.async_call(
            "update", "install", {}, blocking=False, target={"entity_id": entity_id},
            context=Context(user_id=request["hass_user"].id),
        )
        return web.json_response({"ok": True})


class KioskView(Sh4uView):
    """Čte takeover.js, který běží ve frontendu Home Assistantu.

    Musí být dostupné i běžnému uživateli - jinak by se mu lišta neschovala.
    """

    url = f"{API_BASE}/kiosk"
    name = "api:smarthome4u:kiosk"

    @handler
    async def get(self, request: web.Request) -> web.Response:
        settings = self.presentation(request)
        return web.json_response(
            {
                "kiosk": settings.kiosk if settings else False,
                "landing": settings.landing if settings else True,
            }
        )


class LayoutView(Sh4uView):
    """Ruční rozvržení dashboardu z editoru."""

    url = f"{API_BASE}/layout"
    name = "api:smarthome4u:layout"

    @handler
    async def post(self, request: web.Request) -> web.Response:
        settings = self.presentation(request)
        if settings is None:
            raise ApiError("Nastavení není k dispozici.", 503, "not_ready")

        payload = await self.body(request)

        if payload.get("reset"):
            await settings.reset_layout()
            return web.json_response({"ok": True})

        if "rooms" in payload:
            rooms = payload["rooms"]
            if not isinstance(rooms, list) or not all(
                isinstance(r, str) for r in rooms
            ):
                raise ApiError("Neplatné pořadí místností.")
            await settings.set_room_order(rooms)

        entity_key = payload.get("entityRef", payload.get("entityId"))
        if "size" in payload and entity_key is not None:
            entity_ref = self.entity_ref(entity_key)
            size = payload["size"]
            if size not in (None, "", "wide", "tall", "big"):
                raise ApiError("Takovou velikost neznáme.")
            await settings.set_size(entity_ref, size or None)

        if "areaId" in payload and "entities" in payload:
            area_id = payload["areaId"]
            entities = payload["entities"]
            if not isinstance(area_id, str) or not isinstance(entities, list):
                raise ApiError("Neplatné pořadí zařízení.")
            if not all(isinstance(e, str) for e in entities):
                raise ApiError("Neplatné pořadí zařízení.")
            # Co mezitím z Home Assistanta zmizelo, se tiše vynechá.
            # Odmítnout celé přeskládání kvůli jedné odebrané zásuvce by
            # znamenalo, že si správce po výměně zařízení pořadí neuloží.
            poradi = []
            for item in entities:
                entity_ref = refs.normalize_ref(self.hass, item)
                if entity_ref is not None:
                    poradi.append(entity_ref)
            await settings.set_entity_order(area_id, poradi)

        return web.json_response({"ok": True})


class FloorplanView(Sh4uView):
    """Půdorys bytu - obrázek a rozmístění zařízení."""

    url = f"{API_BASE}/floorplan"
    name = "api:smarthome4u:floorplan"

    @handler
    async def get(self, request: web.Request) -> web.Response:
        settings = self.settings
        if settings is None:
            return web.json_response({"image": None, "points": [], "rooms": []})

        plan = settings.floorplan
        home = self.home_for(request)
        body = []
        for point in plan["points"]:
            entity_ref = point.get("entityRef") or point.get("entityId")
            entity_id = refs.entity_id_for_ref(self.hass, entity_ref)
            if not home.can_read(entity_id):
                continue
            body.append(
                {
                    "entityRef": refs.normalize_ref(self.hass, entity_ref),
                    "entityId": entity_id,
                    "x": point.get("x"),
                    "y": point.get("y"),
                    **floorplan_style(self.home_for(request), point, owner_ref=entity_ref, strict=False),
                }
            )
        areas = ar.async_get(self.hass)
        rooms = []
        for marker in plan.get("rooms", []):
            area_id = marker.get("roomId")
            if not isinstance(area_id, str) or areas.async_get_area(area_id) is None:
                continue
            rooms.append({
                "roomId": area_id,
                "x": marker.get("x"),
                "y": marker.get("y"),
                **floorplan_style(self.home_for(request), marker, room=True, strict=False),
            })
        entity_refs = set()
        for marker in [*body, *rooms]:
            if marker.get("entityRef"):
                entity_refs.add(marker["entityRef"])
            if marker.get("feedbackRef"):
                entity_refs.add(marker["feedbackRef"])
            for action in marker.get("actions", {}).values():
                if action.get("entityRef"):
                    entity_refs.add(action["entityRef"])
        entities = []
        for ref in entity_refs:
            entity_id = refs.entity_id_for_ref(self.hass, ref)
            view = home.entity(entity_id) if entity_id else None
            if view:
                entities.append(view)
        return web.json_response(
            {
                "image": f"{API_BASE}/floorplan/image" if plan["image"] else None,
                "points": body,
                "rooms": rooms,
                "entities": entities,
                "availableRooms": [
                    {"id": area.id, "name": area.name}
                    for area in sorted(areas.areas.values(), key=lambda item: item.name.lower())
                ],
                "board": settings.board(storage.PRESET_PUDORYS),
            }
        )

    @handler
    @admin
    async def post(self, request: web.Request) -> web.Response:
        settings = self.settings
        if settings is None:
            raise ApiError("Nastavení není k dispozici.", 503, "not_ready")

        payload = await self.body(request)
        ocistene = None
        clean = None

        if "points" in payload:
            body = payload["points"]
            if not isinstance(body, list) or len(body) > 200:
                raise ApiError("Neplatné rozmístění.")

            ocistene = []
            for bod in body:
                if not isinstance(bod, dict):
                    raise ApiError("Neplatné rozmístění.")
                entity_ref = bod.get("entityRef", bod.get("entityId"))
                x = bod.get("x")
                y = bod.get("y")
                entity_ref = self.entity_ref(entity_ref)
                if not isinstance(x, (int, float)) or not 0 <= x <= 100:
                    raise ApiError("Neplatné rozmístění.")
                if not isinstance(y, (int, float)) or not 0 <= y <= 100:
                    raise ApiError("Neplatné rozmístění.")
                ocistene.append(
                    {
                        "entityRef": entity_ref,
                        "x": round(x, 2),
                        "y": round(y, 2),
                        **floorplan_style(self.home_for(request), bod, owner_ref=entity_ref),
                    }
                )

        if "rooms" in payload:
            markers = payload["rooms"]
            if not isinstance(markers, list) or len(markers) > 100:
                raise ApiError("Neplatné rozmístění místností.")
            areas = ar.async_get(self.hass)
            clean = []
            seen = set()
            for marker in markers:
                if not isinstance(marker, dict):
                    raise ApiError("Neplatné rozmístění místností.")
                room_id = marker.get("roomId")
                x, y = marker.get("x"), marker.get("y")
                if (not isinstance(room_id, str) or room_id in seen
                    or areas.async_get_area(room_id) is None):
                    raise ApiError("Taková místnost neexistuje nebo je na plánku dvakrát.")
                if (not isinstance(x, (int, float)) or isinstance(x, bool)
                    or not 0 <= x <= 100 or not isinstance(y, (int, float))
                    or isinstance(y, bool) or not 0 <= y <= 100):
                    raise ApiError("Neplatné rozmístění místností.")
                seen.add(room_id)
                clean.append({
                    "roomId": room_id,
                    "x": round(x, 2),
                    "y": round(y, 2),
                    **floorplan_style(self.home_for(request), marker, room=True),
                })
        await settings.set_floorplan_markers(ocistene, clean)
        self.hass.bus.async_fire(DASHBOARD_EVENT, {
            "user_id": None, "preset": None,
        })

        return web.json_response({"ok": True})


class FloorplanTargetsView(Sh4uView):
    url = f"{API_BASE}/floorplan/targets"
    name = "api:smarthome4u:floorplan:targets"

    @handler
    async def get(self, request: web.Request) -> web.Response:
        return web.json_response({"entities": self.home_for(request).floorplan_targets()})


def floorplan_roots(hass: HomeAssistant) -> dict[str, Path]:
    """HA media directories plus locally stored public images."""
    roots = {f"media:{key}": Path(path) for key, path in hass.config.media_dirs.items()}
    roots["www"] = Path(hass.config.path("www"))
    return roots


class FloorplanFilesView(Sh4uView):
    """Images available for the floorplan from HA-managed local files."""

    url = f"{API_BASE}/floorplan/files"
    name = "api:smarthome4u:floorplan:files"

    @handler
    @admin
    async def get(self, request: web.Request) -> web.Response:
        files = await self.hass.async_add_executor_job(
            floorplan_files.list_images, floorplan_roots(self.hass)
        )
        return web.json_response({"files": files})


class FloorplanImageView(Sh4uView):
    """Nahrání obrázku půdorysu.

    Ukládá se mimo složku integrace, aby přežil aktualizaci přes HACS.
    """

    url = f"{API_BASE}/floorplan/image"
    name = "api:smarthome4u:floorplan:image"

    # Co Home Assistant bezpečně zobrazí v prohlížeči.
    POVOLENE = {"image/png": "png", "image/jpeg": "jpg", "image/webp": "webp"}
    MAX_BYTU = 8 * 1024 * 1024

    @handler
    async def get(self, request: web.Request) -> web.Response:
        filename = self.settings.floorplan.get("image") if self.settings else None
        if not isinstance(filename, str) or not filename.startswith("pudorys-"):
            raise ApiError("Chybí obrázek.", 404, "missing_image")
        try:
            content, ext = await self.hass.async_add_executor_job(
                floorplan_files.read_image,
                {"plan": Path(self.hass.config.path(USER_DIR))},
                {"source": "plan", "path": filename},
            )
        except ValueError as err:
            raise ApiError("Chybí obrázek.", 404, "missing_image") from err
        mime = "image/jpeg" if ext == "jpg" else f"image/{ext}"
        return web.json_response(
            {"data": f"data:{mime};base64," + base64.b64encode(content).decode("ascii")},
            headers={"Cache-Control": "private, no-store"},
        )

    @handler
    @admin
    async def post(self, request: web.Request) -> web.Response:
        settings = self.settings
        if settings is None:
            raise ApiError("Nastavení není k dispozici.", 503, "not_ready")

        payload = await self.body(request)
        if "file" in payload:
            try:
                obsah, pripona = await self.hass.async_add_executor_job(
                    floorplan_files.read_image,
                    floorplan_roots(self.hass),
                    payload["file"],
                )
            except ValueError as err:
                raise ApiError(str(err)) from err
        else:
            data = payload.get("data")
            if not isinstance(data, str) or not data.startswith("data:"):
                raise ApiError("Vyberte prosím obrázek.")

            hlavicka, _, telo = data.partition(",")
            typ = hlavicka[5:].split(";")[0]

            pripona = self.POVOLENE.get(typ)
            if pripona is None:
                raise ApiError("Podporujeme PNG, JPG a WEBP.")

            try:
                obsah = base64.b64decode(telo, validate=True)
            except (ValueError, binascii.Error) as err:
                raise ApiError("Obrázek se nepodařilo přečíst.") from err

            if len(obsah) > self.MAX_BYTU:
                raise ApiError("Obrázek je větší než 8 MB.")

        if floorplan_files.image_extension(obsah) != pripona:
            raise ApiError("Neplatný formát obrázku.")
        slozka = Path(self.hass.config.path(USER_DIR))
        nazev = f"pudorys-{hashlib.sha256(obsah).hexdigest()[:16]}.{pripona}"

        def zapsat() -> None:
            slozka.mkdir(parents=True, exist_ok=True)
            # Název podle obsahu obnoví obrázek v prohlížeči i při stejné příponě.
            soubor = slozka / nazev
            if not soubor.exists():
                with tempfile.NamedTemporaryFile(dir=slozka, delete=False) as temp:
                    temp.write(obsah)
                    temp_name = temp.name
                try:
                    os.replace(temp_name, soubor)
                finally:
                    if os.path.exists(temp_name):
                        os.unlink(temp_name)

        await self.hass.async_add_executor_job(zapsat)
        await settings.set_floorplan_image(nazev)
        self.hass.bus.async_fire(DASHBOARD_EVENT, {
            "user_id": None, "preset": None,
        })

        def uklidit() -> None:
            stare = list(slozka.glob("pudorys-*"))
            stare.extend(slozka / f"pudorys.{ext}" for ext in self.POVOLENE.values())
            for soubor in stare:
                if soubor.is_file() and soubor.name != nazev:
                    soubor.unlink()

        await self.hass.async_add_executor_job(uklidit)

        return web.json_response({"ok": True, "image": f"{API_BASE}/floorplan/image"})


# Kolik bloků a kolik dlaždic v bloku má ještě smysl. Nad tím už to není
# plocha, ale seznam - a ten patří do Místností.
MAX_BLOKU = 30
MAX_V_BLOKU = 60
# Sloupce plochy. Víc než čtyři se nevejdou ani na velkou obrazovku.
MAX_SLOUPCU = 4
VELIKOSTI_DLAZDIC = ("s", "m", "l", "xl")
BARVY_DLAZDIC = frozenset({"default", "mint", "blue", "violet", "amber", "rose"})
IKONY_DLAZDIC = frozenset({
    "home", "rooms", "lighting", "switch", "cover", "climate", "lock",
    "fan", "media", "security", "temperature", "humidity", "power",
    "door", "window", "water", "smoke", "sensor", "person", "scenes",
    "devices", "camera", "automations",
})


def tile_icon(value: Any) -> bool:
    return isinstance(value, str) and (
        value in IKONY_DLAZDIC or
        re.fullmatch(r"[a-zA-Z0-9_-]{1,40}:[a-zA-Z0-9_.-]{1,100}", value) is not None
    )


def tile_gestures(raw: dict) -> dict[str, Any]:
    """Store declarative settings only. Actions still use the permission-checked API."""
    clean = {}
    for key in ("tapAction", "doubleTapAction", "holdAction"):
        action = raw.get(key)
        if action in ("default", "details", "more-info", "none",
                      "toggle", "turn_on", "turn_off"):
            clean[key] = action
            continue
        if not isinstance(action, dict):
            continue
        mode = action.get("action")
        item = {"action": mode, "confirmation": action.get("confirmation") is True}
        if mode == "navigate":
            board = action.get("dashboard")
            if board is None or board == "":
                clean[key] = item
                continue
            if not isinstance(board, str) or not 1 <= len(board) <= 120:
                clean[key] = "none"
                continue
            item["dashboard"] = board
        elif mode == "perform-action":
            target = action.get("entityRef")
            command = action.get("command")
            if not target and not command:
                clean[key] = item
                continue
            if isinstance(target, str) and 1 <= len(target) <= 160 and not command:
                clean[key] = {**item, "entityRef": target}
                continue
            if not isinstance(target, str) or not 1 <= len(target) <= 160 or command not in (
                "toggle", "turn_on", "turn_off", "brightness", "position", "speed",
                "open", "close", "stop", "activate", "run", "press", "temperature",
                "play", "pause", "start", "cancel", "set"
            ):
                clean[key] = "none"
                continue
            item.update(entityRef=target, command=command)
            if command in ("brightness", "position", "speed", "temperature", "set"):
                value = action.get("value")
                low, high = (0, 100) if command in ("brightness", "position", "speed") else (-1000000, 1000000)
                if type(value) not in (int, float) or not low <= value <= high:
                    clean[key] = "none"
                    continue
                item["value"] = value
        elif mode not in ("default", "details", "more-info", "none", "toggle", "turn_on", "turn_off"):
            clean[key] = "none"
            continue
        clean[key] = item
    return clean


def dashboard_tile_style(raw: Any) -> dict[str, str | int]:
    style: dict[str, str | int] = {**tile_style(raw)}
    if isinstance(raw, dict):
        style.update(tile_gestures(raw))
        for key, low, high in (("widthPct", 10, 100), ("heightPx", 46, 2000)):
            value = raw.get(key)
            if isinstance(value, int) and low <= value <= high:
                style[key] = value
    return style


def tile_style(raw: Any) -> dict[str, str]:
    """Only presentation values from a small allowlist reach the browser."""
    if not isinstance(raw, dict):
        return {}
    result: dict[str, str] = {}
    label = raw.get("label")
    if isinstance(label, str) and label.strip():
        result["label"] = label.strip()[:80]
    for key, allowed in (
        ("icon", IKONY_DLAZDIC),
        ("color", BARVY_DLAZDIC),
        ("size", VELIKOSTI_DLAZDIC),
    ):
        value = raw.get(key)
        if isinstance(value, str) and (value in allowed or (key == "icon" and tile_icon(value))):
            result[key] = value
    return result


FLOORPLAN_ACTIONS = frozenset({
    "none", "details", "room", "toggle", "turn_on", "turn_off",
    "activate", "run", "increment", "decrement", "reset",
    "start", "pause", "cancel", "press", "open", "close", "stop",
})


def floorplan_style(
    home: Home, raw: dict, *, owner_ref: str | None = None,
    room: bool = False, strict: bool = True,
) -> dict:
    """Validated presentation and gesture actions; HA resolves all targets."""
    hass = home.hass
    style = tile_style(raw)
    scale = raw.get("scale", 100)
    if (not isinstance(scale, (int, float)) or isinstance(scale, bool)
        or not 50 <= scale <= 250):
        if strict:
            raise ApiError("Velikost značky musí být mezi 50 a 250 %.")
        scale = 100
    style["scale"] = round(scale, 1)
    display = raw.get("display", "both")
    if display not in ("icon", "label", "both"):
        if strict:
            raise ApiError("Neplatné zobrazení značky.")
        display = "both"
    style["display"] = display

    feedback = raw.get("feedback", "state" if owner_ref else "none")
    if feedback not in ("none", "state", "light_color"):
        if strict:
            raise ApiError("Neplatné zvýraznění značky.")
        feedback = "none"
    feedback_ref = raw.get("feedbackRef") or owner_ref
    if feedback != "none":
        resolved = refs.normalize_ref(hass, feedback_ref) if feedback_ref else None
        entity_id = refs.entity_id_for_ref(hass, resolved) if resolved else None
        state = hass.states.get(entity_id) if entity_id and home.can_read(entity_id) else None
        if state is None or (feedback == "light_color" and state.domain != "light"):
            if strict:
                raise ApiError("Pro zvýraznění vyberte existující světlo nebo entitu.")
            feedback = "none"
        else:
            style["feedbackRef"] = resolved
    style["feedback"] = feedback

    actions = raw.get("actions", {})
    if not isinstance(actions, dict):
        if strict:
            raise ApiError("Neplatné akce značky.")
        actions = {}
    clean_actions = {}
    for gesture in ("single", "double", "hold"):
        action = actions.get(gesture)
        if action is None:
            continue
        if not isinstance(action, dict) or action.get("mode") not in FLOORPLAN_ACTIONS:
            if strict:
                raise ApiError("Neplatná akce značky.")
            continue
        mode = action["mode"]
        if mode == "none":
            clean_actions[gesture] = {"mode": mode}
            continue
        if mode == "room":
            if not room:
                if strict:
                    raise ApiError("Místnost lze otevřít jen její značkou.")
                continue
            clean_actions[gesture] = {"mode": mode}
            continue
        target_ref = action.get("entityRef") or owner_ref
        resolved = refs.normalize_ref(hass, target_ref) if target_ref else None
        entity_id = refs.entity_id_for_ref(hass, resolved) if resolved else None
        state = hass.states.get(entity_id) if entity_id and home.can_read(entity_id) else None
        if state is None:
            if strict:
                raise ApiError("Cíl akce už neexistuje.")
            clean_actions[gesture] = {"mode": "none"}
            continue
        if mode != "details":
            view = home.entity(entity_id)
            try:
                capability.resolve_action(
                    view["capability"].get("kind", "unsupported"),
                    view["domain"], mode, None,
                )
            except capability.ActionNotAllowed as err:
                if strict:
                    raise ApiError("Tuto akci vybrané zařízení neumí.") from err
                clean_actions[gesture] = {"mode": "none"}
                continue
        clean_actions[gesture] = {"mode": mode, "entityRef": resolved}
    if clean_actions:
        style["actions"] = clean_actions
    return style


class DashboardView(Sh4uView):
    """Owner saves the whole shared block layout for one dashboard ID."""

    url = f"{API_BASE}/dashboard"
    name = "api:smarthome4u:dashboard"

    @handler
    async def post(self, request: web.Request) -> web.Response:
        settings = self.settings
        if settings is None:
            raise ApiError("Nastavení není k dispozici.", 503, "not_ready")

        payload = await self.body(request)
        preset = payload.get("preset")
        bloky = payload.get("blocks")
        sloupce = payload.get("columns", 1)

        if preset not in settings.dashboard_ids() and preset != storage.PRESET_PUDORYS:
            raise ApiError("Neznámá podoba plochy.")
        if not settings.can_edit_dashboard(request["hass_user"].id,
                                            self.role(request), preset):
            if preset != storage.PRESET_PUDORYS or self.role(request) != "admin":
                raise ApiError("Tento dashboard nemůžete upravit.", 403, "forbidden")
        if not isinstance(bloky, list) or len(bloky) > MAX_BLOKU:
            raise ApiError("Neplatná sestava plochy.")
        if not isinstance(sloupce, int) or not 1 <= sloupce <= MAX_SLOUPCU:
            raise ApiError("Počet sloupců musí být 1 až 4.")

        ocistene = []
        for blok in bloky:
            if not isinstance(blok, dict):
                raise ApiError("Neplatný blok.")

            typ = blok.get("type")
            ident = blok.get("id")
            if not isinstance(typ, str) or not isinstance(ident, str):
                raise ApiError("Neplatný blok.")

            novy: dict[str, Any] = {"id": ident[:40], "type": typ[:40]}

            nadpis = blok.get("title")
            if isinstance(nadpis, str) and nadpis.strip():
                novy["title"] = nadpis.strip()[:60]
            if isinstance(blok.get("subtitle"), str):
                novy["subtitle"] = blok["subtitle"].strip()[:120]
            if tile_icon(blok.get("icon")):
                novy["icon"] = blok["icon"]
            if isinstance(blok.get("color"), str) and blok["color"] in BARVY_DLAZDIC:
                novy["color"] = blok["color"]
            if blok.get("height") in ("compact", "normal", "large"):
                novy["height"] = blok["height"]
            if typ == "auto_rooms" and blok.get("roomView") in (
                "grid", "sidebar", "list", "focus"
            ):
                novy["roomView"] = blok["roomView"]
            if isinstance(blok.get("minHeight"), int) and 120 <= blok["minHeight"] <= 900:
                novy["minHeight"] = blok["minHeight"]
            if isinstance(blok.get("fontSize"), int) and 12 <= blok["fontSize"] <= 72:
                novy["fontSize"] = blok["fontSize"]
            if blok.get("phoneSize") == "compact":
                novy["phoneSize"] = "compact"
            for position_key in ("position", "positionPhone", "positionDesktop"):
                place = blok.get(position_key)
                if isinstance(place, dict) and all(isinstance(place.get(key), int)
                                                   for key in ("x", "y", "w", "h")):
                    x, y, width, height = (place[key] for key in ("x", "y", "w", "h"))
                    if (0 <= x and 0 <= y <= 10000 and 50 <= width <= 1000
                            and 64 <= height <= 2000 and x + width <= 1000):
                        novy[position_key] = {"x": x, "y": y, "w": width, "h": height}
                        if place.get("fixed") is True:
                            novy[position_key]["fixed"] = True
            if blok.get("metric") in (
                "lightsOn", "openCount", "unlockedCount", "rooms", "devices"
            ):
                novy["metric"] = blok["metric"]
            if isinstance(blok.get("roomId"), str):
                novy["roomId"] = blok["roomId"][:80]
            if isinstance(blok.get("entityRef"), str):
                ref = refs.normalize_ref(self.hass, blok["entityRef"])
                entity_id = refs.entity_id_for_ref(self.hass, ref) if ref and typ == "irrigation" else None
                if ref and (typ != "irrigation" or (entity_id or "").startswith("sensor.")):
                    novy["entityRef"] = ref
            if typ == "irrigation" and isinstance(blok.get("statusRef"), str):
                ref = refs.normalize_ref(self.hass, blok["statusRef"])
                entity_id = refs.entity_id_for_ref(self.hass, ref) if ref else None
                if (entity_id or "").startswith("sensor."):
                    novy["statusRef"] = ref
            if typ == "playing" and isinstance(blok.get("mediaRef"), str):
                ref = refs.normalize_ref(self.hass, blok["mediaRef"])
                entity_id = refs.entity_id_for_ref(self.hass, ref) if ref else None
                if entity_id and entity_id.startswith("media_player."):
                    novy["mediaRef"] = ref
            if typ == "entity":
                novy.update(tile_gestures(blok))
                if isinstance(blok.get("extraRef"), str) and blok["extraRef"]:
                    extra = refs.normalize_ref(self.hass, blok["extraRef"])
                    if extra and extra != novy.get("entityRef"):
                        novy["extraRef"] = extra
                for field, limit in (("phoneColumns", 2), ("phoneRows", 15)):
                    value = blok.get(field)
                    if type(value) is int and 1 <= value <= limit:
                        novy[field] = value
            elif blok.get("tapAction") in ("default", "details", "none") or (
                typ == "playing" and blok.get("tapAction") == "play_pause"
            ):
                novy["tapAction"] = blok["tapAction"]

            if typ != "entity" and isinstance(blok.get("backgroundActions"), dict):
                actions = tile_gestures(blok["backgroundActions"])
                novy["backgroundActions"] = {
                    key: value for key, value in actions.items()
                    if isinstance(value, dict) and value.get("action") in ("navigate", "perform-action")
                }

            # Šířka bloku ve sloupcích. Víc než má plocha sloupců nejde.
            sirka = blok.get("cols")
            if isinstance(sirka, int) and 1 <= sirka <= sloupce:
                novy["cols"] = sirka

            entity = blok.get("entities")
            if isinstance(entity, list):
                # Co už v Home Assistantu není, se tiše vynechá.
                novy["entities"] = [
                    ref
                    for item in entity[:MAX_V_BLOKU]
                    if isinstance(item, str)
                    and (ref := refs.normalize_ref(self.hass, item)) is not None
                ]
                if typ == "scenes":
                    novy["entities"] = [
                        ref for ref in dict.fromkeys(novy["entities"])
                        if (refs.entity_id_for_ref(self.hass, ref) or "").split(".", 1)[0]
                        in ("scene", "script")
                    ]

            # Velikost jednotlivých dlaždic. Klíčem je stabilní reference.
            velikosti = blok.get("sizes")
            if isinstance(velikosti, dict):
                novy["sizes"] = {
                    ref: velikost
                    for klic, velikost in velikosti.items()
                    if isinstance(klic, str)
                    and velikost in VELIKOSTI_DLAZDIC
                    and (ref := refs.normalize_ref(self.hass, klic)) is not None
                }

            styles = blok.get("tileStyles")
            if isinstance(styles, dict):
                novy["tileStyles"] = {
                    ref: clean
                    for key, raw in styles.items()
                    if isinstance(key, str)
                    and (ref := refs.normalize_ref(self.hass, key)) is not None
                    and (clean := dashboard_tile_style(raw))
                }

            if typ == "auto_rooms" and isinstance(blok.get("roomLayouts"), dict):
                room_layouts = {}
                for room_id, raw in list(blok["roomLayouts"].items())[:60]:
                    if not isinstance(room_id, str) or len(room_id) > 80 \
                            or not isinstance(raw, dict):
                        continue
                    layout = {}
                    if isinstance(raw.get("title"), str):
                        layout["title"] = raw["title"].strip()[:60]
                    for dimension, minimum, maximum in (
                        ("widthPct", 25, 100), ("heightPx", 180, 2000),
                    ):
                        value = raw.get(dimension)
                        if isinstance(value, int) and minimum <= value <= maximum:
                            layout[dimension] = value
                    if raw.get("cols") in (1, 2):
                        layout["cols"] = raw["cols"]
                    if isinstance(raw.get("fontSize"), int) and 12 <= raw["fontSize"] <= 48:
                        layout["fontSize"] = raw["fontSize"]
                    if isinstance(raw.get("order"), int) and 0 <= raw["order"] <= 60:
                        layout["order"] = raw["order"]
                    for key in ("entities", "excluded"):
                        items = raw.get(key)
                        if isinstance(items, list):
                            layout[key] = [ref for item in items[:MAX_V_BLOKU]
                                           if isinstance(item, str)
                                           and (ref := refs.normalize_ref(self.hass, item))]
                    sizes = raw.get("sizes")
                    if isinstance(sizes, dict):
                        layout["sizes"] = {
                            ref: size for item, size in list(sizes.items())[:MAX_V_BLOKU]
                            if isinstance(item, str) and size in VELIKOSTI_DLAZDIC
                            and (ref := refs.normalize_ref(self.hass, item))
                        }
                    styles = raw.get("tileStyles")
                    if isinstance(styles, dict):
                        layout["tileStyles"] = {
                            ref: clean for item, value in list(styles.items())[:MAX_V_BLOKU]
                            if isinstance(item, str)
                            and (ref := refs.normalize_ref(self.hass, item))
                            and (clean := dashboard_tile_style(value))
                        }
                    room_layouts[room_id] = layout
                novy["roomLayouts"] = room_layouts

            ocistene.append(novy)

        await settings.set_board(preset, sloupce, ocistene)
        self.hass.bus.async_fire(DASHBOARD_EVENT, {
            "user_id": None, "preset": preset,
        })
        return web.json_response({"ok": True})


class DashboardHistoryView(Sh4uView):
    """Undo/redo of presentation only, keyed by shared dashboard ID."""

    url = f"{API_BASE}/dashboard/history"
    name = "api:smarthome4u:dashboard:history"

    @handler
    async def get(self, request: web.Request) -> web.Response:
        settings = self.settings
        if settings is None:
            raise ApiError("Nastavení není k dispozici.", 503, "not_ready")
        preset = request.query.get("preset")
        if preset not in settings.dashboard_ids() and preset != storage.PRESET_PUDORYS:
            raise ApiError("Neznámá podoba plochy.")
        if not settings.can_edit_dashboard(request["hass_user"].id,
                                            self.role(request), preset):
            if preset != storage.PRESET_PUDORYS or self.role(request) != "admin":
                raise ApiError("Tento dashboard nemůžete upravit.", 403, "forbidden")
        return web.json_response(settings.board_history(preset))

    @handler
    async def post(self, request: web.Request) -> web.Response:
        settings = self.settings
        if settings is None:
            raise ApiError("Nastavení není k dispozici.", 503, "not_ready")
        payload = await self.body(request)
        preset = payload.get("preset")
        direction = payload.get("direction")
        if (preset not in settings.dashboard_ids() and preset != storage.PRESET_PUDORYS
                or direction not in ("undo", "redo")):
            raise ApiError("Neplatný požadavek.")
        if not settings.can_edit_dashboard(request["hass_user"].id,
                                            self.role(request), preset):
            if preset != storage.PRESET_PUDORYS or self.role(request) != "admin":
                raise ApiError("Tento dashboard nemůžete upravit.", 403, "forbidden")
        if not await settings.restore_board(preset, direction):
            raise ApiError("Není co vrátit.")
        self.hass.bus.async_fire(DASHBOARD_EVENT, {
            "user_id": None, "preset": preset,
        })
        return web.json_response(settings.board_history(preset))


class FavoritesView(Sh4uView):
    """Celý seznam často používaných.

    Používá se při výměně jednoho místa i při přeskládání. Posílá se vždy
    celý seznam, takže se nemůže rozejít pořadí s obsahem.
    """

    url = f"{API_BASE}/favorites"
    name = "api:smarthome4u:favorites"

    @handler
    async def post(self, request: web.Request) -> web.Response:
        settings = self.presentation(request)
        if settings is None:
            raise ApiError("Nastavení není k dispozici.", 503, "not_ready")

        payload = await self.body(request)
        seznam = payload.get("entities")

        if not isinstance(seznam, list) or len(seznam) > 60:
            raise ApiError("Neplatný seznam.")

        ocistene = []
        for item in seznam:
            if not isinstance(item, str):
                raise ApiError("Neplatný seznam.")
            # Co už v Home Assistantu není, se tiše vynechá.
            entity_ref = refs.normalize_ref(self.hass, item)
            if entity_ref is not None and self.home_for(request).can_read(
                    refs.entity_id_for_ref(self.hass, entity_ref)):
                ocistene.append(entity_ref)

        await settings.set_favorites(ocistene)
        return web.json_response({"ok": True})


class ClassifyView(Sh4uView):
    """Ruční oprava zařazení entity.

    Home Assistant hlásí jako světlo i kontrolky. Podle názvu to poznat
    nesmíme, takže to musí jít opravit ručně.
    """

    url = f"{API_BASE}/entities/{{entity_id}}/classify"
    name = "api:smarthome4u:entity:classify"

    @handler
    @technician
    @ha_admin
    async def post(self, request: web.Request, entity_id: str) -> web.Response:
        settings = self.settings
        if settings is None:
            raise ApiError("Nastavení není k dispozici.", 503, "not_ready")

        if self.home_for(request).entity(entity_id) is None:
            raise ApiError("Zařízení už neexistuje.", 404, "unknown_entity")

        payload = await self.body(request)

        kind = payload.get("kind")
        if kind is not None and kind not in capability.PRERADITELNE:
            raise ApiError("Na tenhle typ to přeřadit nejde.")

        hidden = payload.get("hidden")
        if hidden is not None and not isinstance(hidden, bool):
            raise ApiError("Neplatný požadavek.")

        await settings.set_override(self.entity_ref(entity_id), kind, hidden)
        return web.json_response({"ok": True})


class FavoriteView(Sh4uView):
    url = f"{API_BASE}/favorites/{{entity_id}}"
    name = "api:smarthome4u:favorite"

    @handler
    async def post(self, request: web.Request, entity_id: str) -> web.Response:
        settings = self.presentation(request)
        if settings is None:
            raise ApiError("Nastavení není k dispozici.", 503, "not_ready")

        if self.home_for(request).entity(entity_id) is None:
            raise ApiError("Zařízení už neexistuje.", 404, "unknown_entity")

        pridano = await settings.toggle_favorite(self.entity_ref(entity_id))
        return web.json_response({"ok": True, "favorite": pridano})


# ----------------------------------------------------------------------
# Registrace
# ----------------------------------------------------------------------

VIEWS = (
    ModelView,
    WeatherView,
    SectionView,
    EntityBatchView,
    StructureView,
    TemplatesView,
    ActionView,
    DevicesView,
    HelpersView,
    DeviceView,
    EntityView,
    AreasView,
    AreaView,
    AreaDeleteView,
    FloorsView,
    FloorView,
    FloorDeleteView,
    IntegrationsView,
    AvailableView,
    FlowStartView,
    FlowStepView,
    FlowAbortView,
    EntryDeleteView,
    AutomationsView,
    AutomationBuildView,
    AutomationModelView,
    AutomationDeleteView,
    ScenesView,
    SceneDeleteView,
    ScriptsView,
    ScriptDeleteView,
    SettingsView,
    PresetView,
    DashboardCatalogView,
    RoleView,
    SystemView,
    UpdateInstallView,
    KioskView,
    LayoutView,
    FloorplanView,
    FloorplanTargetsView,
    FloorplanFilesView,
    FloorplanImageView,
    ClassifyView,
    FavoriteView,
    FavoritesView,
    DashboardView,
    DashboardHistoryView,
)


def register(hass: HomeAssistant) -> None:
    for view in VIEWS:
        hass.http.register_view(view(hass))
