"""Data models for CF-Control."""

from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum


class ZoneStatus(StrEnum):
    """Cloudflare zone status."""

    ACTIVE = "active"
    PENDING = "pending"
    INITIALIZING = "initializing"
    MOVED = "moved"
    DELETED = "deleted"
    DEACTIVATED = "deactivated"


class PlanType(StrEnum):
    """Cloudflare plan types."""

    FREE = "free"
    PRO = "pro"
    BUSINESS = "business"
    ENTERPRISE = "enterprise"


@dataclass
class Account:
    """Cloudflare account."""

    id: str
    name: str
    token_name: str | None = None


@dataclass
class Zone:
    """Cloudflare zone (site)."""

    id: str
    name: str
    status: ZoneStatus
    account_id: str
    account_name: str
    plan: str
    paused: bool
    created_on: datetime | None = None
    modified_on: datetime | None = None

    @property
    def display_status(self) -> str:
        """Get display-friendly status."""
        status_icons = {
            ZoneStatus.ACTIVE: "[green]active[/green]",
            ZoneStatus.PENDING: "[yellow]pending[/yellow]",
            ZoneStatus.INITIALIZING: "[blue]initializing[/blue]",
            ZoneStatus.MOVED: "[dim]moved[/dim]",
            ZoneStatus.DELETED: "[red]deleted[/red]",
            ZoneStatus.DEACTIVATED: "[dim]deactivated[/dim]",
        }
        return status_icons.get(self.status, str(self.status))


@dataclass
class PurgeResult:
    """Result of a cache purge operation."""

    zone_id: str
    zone_name: str
    success: bool
    purge_id: str | None = None
    error: str | None = None


@dataclass
class AccountConfig:
    """Configuration for a single Cloudflare account."""

    name: str
    token: str

    def __repr__(self) -> str:
        """Hide token in repr."""
        return f"AccountConfig(name={self.name!r}, token='***')"
