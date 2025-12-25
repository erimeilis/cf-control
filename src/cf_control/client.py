"""Cloudflare API client wrapper."""

from __future__ import annotations

from collections.abc import AsyncIterator
from datetime import datetime

import cloudflare
from cloudflare import AsyncCloudflare

from cf_control.models import AccountConfig, PurgeResult, Zone, ZoneStatus


class CloudflareClient:
    """Wrapper for Cloudflare API operations."""

    def __init__(self, account: AccountConfig) -> None:
        self.account = account
        self._client = AsyncCloudflare(api_token=account.token)

    async def __aenter__(self) -> CloudflareClient:
        return self

    async def __aexit__(self, *_: object) -> None:
        await self._client.close()

    async def list_zones(self, status: ZoneStatus | None = None) -> AsyncIterator[Zone]:
        """List all zones accessible by this account's token."""
        try:
            async for zone in self._client.zones.list():
                zone_status = ZoneStatus(zone.status) if zone.status else ZoneStatus.ACTIVE

                if status and zone_status != status:
                    continue

                created_on = None
                if zone.created_on:
                    created_on = (
                        datetime.fromisoformat(zone.created_on.replace("Z", "+00:00"))
                        if isinstance(zone.created_on, str)
                        else zone.created_on
                    )

                modified_on = None
                if zone.modified_on:
                    modified_on = (
                        datetime.fromisoformat(zone.modified_on.replace("Z", "+00:00"))
                        if isinstance(zone.modified_on, str)
                        else zone.modified_on
                    )

                account_id = ""
                account_name = self.account.name
                if zone.account:
                    account_id = zone.account.id or ""
                    account_name = zone.account.name or self.account.name

                plan_name = zone.plan.name if zone.plan and zone.plan.name else "unknown"

                yield Zone(
                    id=zone.id or "",
                    name=zone.name or "",
                    status=zone_status,
                    account_id=account_id,
                    account_name=account_name,
                    plan=plan_name,
                    paused=zone.paused or False,
                    created_on=created_on,
                    modified_on=modified_on,
                )
        except cloudflare.AuthenticationError as e:
            raise CloudflareAuthError(f"Authentication failed for {self.account.name}: {e}") from e
        except cloudflare.APIError as e:
            raise CloudflareAPIError(f"API error: {e}") from e

    async def purge_all(self, zone_id: str, zone_name: str) -> PurgeResult:
        """Purge all cached content for a zone."""
        try:
            result = await self._client.cache.purge(
                zone_id=zone_id,
                purge_everything=True,
            )
            purge_id = getattr(result, "id", None) if result else None
            return PurgeResult(
                zone_id=zone_id,
                zone_name=zone_name,
                success=True,
                purge_id=purge_id,
            )
        except cloudflare.PermissionDeniedError as e:
            return PurgeResult(
                zone_id=zone_id,
                zone_name=zone_name,
                success=False,
                error=f"Permission denied: {e}",
            )
        except cloudflare.NotFoundError:
            return PurgeResult(
                zone_id=zone_id,
                zone_name=zone_name,
                success=False,
                error="Zone not found",
            )
        except cloudflare.RateLimitError:
            return PurgeResult(
                zone_id=zone_id,
                zone_name=zone_name,
                success=False,
                error="Rate limited - try again later",
            )
        except cloudflare.APIError as e:
            return PurgeResult(
                zone_id=zone_id,
                zone_name=zone_name,
                success=False,
                error=str(e),
            )

    async def purge_urls(self, zone_id: str, zone_name: str, urls: list[str]) -> PurgeResult:
        """Purge specific URLs from cache (max 30 per request)."""
        if len(urls) > 30:
            return PurgeResult(
                zone_id=zone_id,
                zone_name=zone_name,
                success=False,
                error="Maximum 30 URLs per request",
            )

        try:
            result = await self._client.cache.purge(
                zone_id=zone_id,
                files=urls,
            )
            purge_id = getattr(result, "id", None) if result else None
            return PurgeResult(
                zone_id=zone_id,
                zone_name=zone_name,
                success=True,
                purge_id=purge_id,
            )
        except cloudflare.APIError as e:
            return PurgeResult(
                zone_id=zone_id,
                zone_name=zone_name,
                success=False,
                error=str(e),
            )


class CloudflareAuthError(Exception):
    """Authentication error with Cloudflare API."""


class CloudflareAPIError(Exception):
    """General Cloudflare API error."""
