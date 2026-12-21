"""Role boundaries and per-account presentation settings."""

import json
from types import SimpleNamespace

import pytest
from homeassistant.core import HomeAssistant

from custom_components.smarthome4u import api
from custom_components.smarthome4u.const import DOMAIN
from custom_components.smarthome4u.storage import Settings


async def test_personal_layouts_do_not_change_the_shared_dashboard(
    hass: HomeAssistant,
) -> None:
    settings = Settings(hass)
    await settings.load()
    await settings.set_favorites(["entity:light.shared"])

    first = settings.presentation("first", "user")
    # Viewing the default must not freeze it for a user who has not edited it.
    assert first.favorites == ["entity:light.shared"]
    assert "first" not in settings.data["profiles"]

    await settings.set_favorites(["entity:light.updated"])
    assert settings.presentation("first", "user").favorites == ["entity:light.updated"]

    first = settings.presentation("first", "user")
    await first.set_favorites(["entity:light.first"])
    await first.set_board("prehled", 1, [{"id": "a", "type": "entities"}])
    await first.set_room_order(["kitchen"])

    assert settings.favorites == ["entity:light.updated"]
    assert settings.board("prehled") is None
    assert settings.layout["rooms"] == []
    assert settings.presentation("second", "user").favorites == ["entity:light.updated"]

    reloaded = Settings(hass)
    await reloaded.load()
    assert reloaded.presentation("first", "user").favorites == ["entity:light.first"]
    assert (
        reloaded.presentation("first", "user").board("prehled")["blocks"][0]["id"]
        == "a"
    )
    assert reloaded.presentation("first", "user").layout["rooms"] == ["kitchen"]
    assert reloaded.presentation("second", "user").favorites == ["entity:light.updated"]


async def test_technician_role_does_not_grant_admin(hass: HomeAssistant) -> None:
    settings = Settings(hass)
    await settings.load()
    await settings.claim_admin("owner")
    await settings.set_role("installer", "technician")

    assert settings.role("owner", True) == "admin"
    assert settings.role("installer", False) == "technician"
    assert settings.role("member", False) == "user"
    assert settings.role("owner", False) == "user"
    assert settings.presentation("installer", "technician") is not settings

    await settings.set_role("installer", "user")
    assert settings.role("installer", False) == "user"


async def test_each_full_account_has_own_kiosk_setting(hass: HomeAssistant) -> None:
    settings = Settings(hass)
    await settings.load()
    await settings.claim_admin("owner")

    first = settings.presentation("first", settings.role("first", False))
    second = settings.presentation("second", settings.role("second", False))
    assert first.kiosk is settings.kiosk
    assert second.kiosk is settings.kiosk

    await first.set_kiosk(False)
    assert settings.presentation("first", "technician").kiosk is False
    assert settings.presentation("second", "technician").kiosk is True
    assert settings.kiosk is True


async def test_full_account_can_change_own_kiosk_through_settings_api(
    hass: HomeAssistant,
) -> None:
    class Request(dict):
        async def json(self):
            return {"kiosk": False, "landing": False, "bigControls": True}

    settings = Settings(hass)
    await settings.load()
    await settings.claim_admin("owner")
    hass.data.setdefault(DOMAIN, {})["settings"] = settings
    request = Request(hass_user=SimpleNamespace(id="member", is_admin=False))

    response = await api.SettingsView(hass).post(request)
    assert response.status == 200
    profile = settings.presentation("member", "technician")
    assert (profile.kiosk, profile.landing, profile.big_controls) == (
        False, False, True,
    )
    assert settings.kiosk is True


async def test_write_permissions_use_the_server_role() -> None:
    class View:
        current_role = "user"

        def role(self, _request):
            return self.current_role

        def require_admin(self, request):
            if self.role(request) != "admin":
                raise api.ApiError("forbidden", 403)

        @api.technician
        async def manage_device(self, _request):
            return True

        @api.admin
        async def grant_role(self, _request):
            return True

    view = View()
    with pytest.raises(api.ApiError) as denied:
        await view.manage_device({})
    assert denied.value.status == 403

    view.current_role = "technician"
    assert await view.manage_device({}) is True
    with pytest.raises(api.ApiError) as denied:
        await view.grant_role({})
    assert denied.value.status == 403


async def test_user_cannot_edit_shared_board_or_devices(hass: HomeAssistant) -> None:
    class Request(dict):
        def __init__(self, user_id: str, payload: dict):
            super().__init__(hass_user=SimpleNamespace(id=user_id, is_admin=False))
            self.payload = payload

        async def json(self):
            return self.payload

    settings = Settings(hass)
    await settings.load()
    await settings.claim_admin("owner")
    await settings.set_role("member", "user")
    hass.data.setdefault(DOMAIN, {})["settings"] = settings

    response = await api.DashboardView(hass).post(
        Request("member", {"preset": "overview", "blocks": []})
    )
    assert response.status == 403
    assert settings.board("overview") is None

    response = await api.DeviceView(hass).post(Request("member", {}), "missing")
    assert response.status == 403
    assert json.loads(response.body)["error"] == "forbidden"

    await settings.set_role("installer", "technician")
    response = await api.RoleView(hass).post(
        Request("installer", {"role": "technician"}), "member"
    )
    assert response.status == 403


async def test_user_can_create_and_edit_own_dashboard(hass: HomeAssistant) -> None:
    class Request(dict):
        def __init__(self, user_id: str, payload: dict):
            super().__init__(hass_user=SimpleNamespace(id=user_id, is_admin=False))
            self.payload = payload

        async def json(self):
            return self.payload

    settings = Settings(hass)
    await settings.load()
    await settings.claim_admin("owner")
    await settings.set_role("member", "user")
    hass.data.setdefault(DOMAIN, {})["settings"] = settings

    response = await api.DashboardCatalogView(hass).post(Request("member", {
        "action": "create", "name": "Můj panel", "template": "blank",
    }))
    assert response.status == 200
    ident = json.loads(response.body)["id"]
    assert settings.dashboards_for("member", "user")[-1]["id"] == ident
    assert settings.presentation("member", "user").preset == ident
    settings_view = await api.SettingsView(hass).get(Request("member", {}))
    assert settings_view.status == 200
    assert [item["id"] for item in json.loads(settings_view.body)["dashboards"]] == [
        "overview", ident]

    edited = await api.DashboardView(hass).post(Request("member", {
        "preset": ident, "columns": 2,
        "blocks": [{"id": "clock", "type": "clock"}],
    }))
    assert edited.status == 200
    assert settings.board(ident)["blocks"][0]["type"] == "clock"
    denied = await api.DashboardView(hass).post(Request("other", {
        "preset": ident, "blocks": [],
    }))
    assert denied.status == 403


async def test_entity_permissions_and_service_context(hass: HomeAssistant) -> None:
    from unittest.mock import AsyncMock, patch
    from homeassistant.auth.permissions.const import POLICY_READ, POLICY_CONTROL

    allowed = set()
    user = SimpleNamespace(
        id="limited", is_admin=False,
        permissions=SimpleNamespace(check_entity=lambda entity, policy: (entity, policy) in allowed),
    )

    class Request(dict):
        async def json(self):
            return {"entityId": "light.private", "action": "toggle"}

    request = Request(hass_user=user)
    hass.states.async_set("light.private", "on")
    hass.states.async_set("weather.private", "sunny")
    view = api.ActionView(hass)
    home = view.home_for(request)
    assert home.entity("light.private") is None
    assert home.weather_summary() is None
    assert not any(e["id"] == "light.private" for e in home.floorplan_targets())
    with patch.object(type(hass.services), "async_call", new_callable=AsyncMock) as call:
        assert (await view.post(request)).status == 404
        allowed.add(("light.private", POLICY_READ))
        assert not home.entity("light.private")["canControl"]
        assert (await view.post(request)).status == 403
        call.assert_not_awaited()
        allowed.add(("light.private", POLICY_CONTROL))
        assert (await view.post(request)).status == 200
        call.assert_awaited_once()
        assert call.await_args.kwargs["context"].user_id == user.id
        assert call.await_args.kwargs["target"] == {"entity_id": "light.private"}


async def test_technician_cannot_change_ha_configuration(hass: HomeAssistant) -> None:
    settings = Settings(hass)
    await settings.load()
    await settings.set_role("installer", "technician")
    hass.data.setdefault(DOMAIN, {})["settings"] = settings
    request = {"hass_user": SimpleNamespace(id="installer", is_admin=False)}
    assert (await api.DeviceView(hass).post(request, "missing")).status == 403
    assert (await api.AutomationsView(hass).post(request)).status == 403


async def test_private_dashboard_never_becomes_public_default(hass: HomeAssistant) -> None:
    settings = Settings(hass)
    await settings.load()
    settings.data["dashboards"] = [
        {"id": "private", "ownerId": "alice", "name": "Private", "template": "blank"}
    ]
    assert not settings.dashboards_for("bob", "user")
    settings.dashboards.append({"id": "shared", "name": "Shared", "template": "blank"})
    assert [item["id"] for item in settings.dashboards_for("bob", "user")] == ["shared"]
