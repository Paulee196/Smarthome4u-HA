"""Zápis automatizací, scén a skriptů.

Píšeme do `automations.yaml`, `scenes.yaml` a `scripts.yaml`, tedy do běžných konfiguračních
souborů, které Home Assistant sám používá pro své editory. Po zápisu se volá
standardní služba reload.

Do `.storage` se nesahá nikdy.
"""

from __future__ import annotations

import logging
import os
from typing import Any

from homeassistant.core import Context, HomeAssistant
from homeassistant.util.yaml import dump, load_yaml

_LOGGER = logging.getLogger(__name__)

AUTOMATIONS = "automations.yaml"
SCENES = "scenes.yaml"
SCRIPTS = "scripts.yaml"


class ConfigFileError(Exception):
    """Soubor nejde přečíst nebo zapsat."""


def _read(path: str) -> list[dict[str, Any]]:
    if not os.path.isfile(path):
        return []
    try:
        content = load_yaml(path)
    except Exception as err:  # noqa: BLE001 - poškozený soubor nesmí shodit HA
        raise ConfigFileError(f"Soubor {os.path.basename(path)} nejde přečíst") from err

    if content is None:
        return []
    if not isinstance(content, list):
        raise ConfigFileError(
            f"Soubor {os.path.basename(path)} nemá očekávaný tvar seznamu"
        )
    return content


def _write(path: str, items: list[dict[str, Any]]) -> None:
    tmp = f"{path}.sh4u.tmp"
    with open(tmp, "w", encoding="utf-8") as handle:
        handle.write(dump(items))
    os.replace(tmp, path)


def _read_scripts(path: str) -> dict[str, Any]:
    if not os.path.isfile(path):
        return {}
    try:
        content = load_yaml(path)
    except Exception as err:  # noqa: BLE001
        raise ConfigFileError("Soubor scripts.yaml nejde přečíst") from err
    if content is None:
        return {}
    if not isinstance(content, dict):
        raise ConfigFileError("Soubor scripts.yaml nemá očekávaný tvar slovníku")
    return content


def _write_scripts(path: str, items: dict[str, Any]) -> None:
    tmp = f"{path}.sh4u.tmp"
    with open(tmp, "w", encoding="utf-8") as handle:
        handle.write(dump(items))
    os.replace(tmp, path)


def _upsert(items: list[dict], item: dict, key: str = "id") -> list[dict]:
    for index, existing in enumerate(items):
        if isinstance(existing, dict) and existing.get(key) == item.get(key):
            items[index] = item
            return items
    items.append(item)
    return items


def _remove(items: list[dict], item_id: str, key: str = "id") -> list[dict]:
    return [
        existing
        for existing in items
        if not (isinstance(existing, dict) and existing.get(key) == item_id)
    ]


async def read_automation(hass: HomeAssistant, automation_id: str) -> dict | None:
    """Načte jednu automatizaci k úpravě."""
    path = hass.config.path(AUTOMATIONS)

    def work() -> dict | None:
        for polozka in _read(path):
            if isinstance(polozka, dict) and polozka.get("id") == automation_id:
                return polozka
        return None

    return await hass.async_add_executor_job(work)


async def save_automation(hass: HomeAssistant, context: Context, config: dict) -> None:
    path = hass.config.path(AUTOMATIONS)

    def work() -> None:
        _write(path, _upsert(_read(path), config))

    await hass.async_add_executor_job(work)
    await hass.services.async_call("automation", "reload", blocking=True, context=context)


async def delete_automation(hass: HomeAssistant, context: Context, automation_id: str) -> None:
    path = hass.config.path(AUTOMATIONS)

    def work() -> None:
        _write(path, _remove(_read(path), automation_id))

    await hass.async_add_executor_job(work)
    await hass.services.async_call("automation", "reload", blocking=True, context=context)


async def save_scene(hass: HomeAssistant, context: Context, config: dict) -> None:
    path = hass.config.path(SCENES)

    def work() -> None:
        _write(path, _upsert(_read(path), config))

    await hass.async_add_executor_job(work)
    await hass.services.async_call("scene", "reload", blocking=True, context=context)


async def delete_scene(hass: HomeAssistant, context: Context, scene_id: str) -> None:
    path = hass.config.path(SCENES)

    def work() -> None:
        _write(path, _remove(_read(path), scene_id))

    await hass.async_add_executor_job(work)
    await hass.services.async_call("scene", "reload", blocking=True, context=context)


async def save_script(hass: HomeAssistant, context: Context, script_id: str, config: dict) -> None:
    path = hass.config.path(SCRIPTS)

    def work() -> None:
        scripts = _read_scripts(path)
        if script_id in scripts:
            raise ConfigFileError("Skript s tímto ID už existuje")
        scripts[script_id] = config
        _write_scripts(path, scripts)

    await hass.async_add_executor_job(work)
    await hass.services.async_call("script", "reload", blocking=True, context=context)


async def delete_script(hass: HomeAssistant, context: Context, script_id: str) -> None:
    path = hass.config.path(SCRIPTS)

    def work() -> None:
        scripts = _read_scripts(path)
        if script_id not in scripts:
            raise ConfigFileError("Skript už v souboru není")
        del scripts[script_id]
        _write_scripts(path, scripts)

    await hass.async_add_executor_job(work)
    await hass.services.async_call("script", "reload", blocking=True, context=context)
