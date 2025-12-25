"""CLI interface for CF-Control."""

import asyncio
from collections.abc import Coroutine
from pathlib import Path
from typing import Any

import click
from rich.console import Console
from rich.prompt import Confirm
from rich.table import Table

from cf_control import __version__
from cf_control.client import CloudflareAuthError, CloudflareClient
from cf_control.config import Config
from cf_control.models import Zone, ZoneStatus

console = Console()


def run_async[T](coro: Coroutine[Any, Any, T]) -> T:
    """Run async function in sync context."""
    return asyncio.run(coro)


@click.group()
@click.version_option(__version__, prog_name="cf-control")
@click.option(
    "--config",
    "-c",
    type=click.Path(exists=False, path_type=Path),
    help="Path to config file",
)
@click.pass_context
def main(ctx: click.Context, config: Path | None) -> None:
    """CF-Control: Cloudflare multi-account management CLI."""
    ctx.ensure_object(dict)
    ctx.obj["config"] = Config.load(config)


@main.group()
def zones() -> None:
    """Manage Cloudflare zones."""


@zones.command("list")
@click.option("--account", "-a", help="Filter by account name")
@click.option(
    "--status",
    "-s",
    type=click.Choice(["active", "pending", "initializing", "moved", "deleted"]),
    help="Filter by zone status",
)
@click.option("--json", "as_json", is_flag=True, help="Output as JSON")
@click.pass_context
def zones_list(
    ctx: click.Context,
    account: str | None,
    status: str | None,
    as_json: bool,
) -> None:
    """List all zones across accounts."""
    cfg: Config = ctx.obj["config"]

    if not cfg.has_accounts():
        console.print("[red]No accounts configured.[/red]")
        console.print("Set CLOUDFLARE_API_TOKEN or create ~/.cf-control.yaml")
        raise SystemExit(1)

    zone_status = ZoneStatus(status) if status else None
    all_zones: list[tuple[str, Zone]] = []

    async def fetch_zones() -> None:
        if account is None:
            accounts = cfg.accounts
        else:
            accounts = [a for a in cfg.accounts if a.name == account]

        if not accounts:
            console.print(f"[red]Account '{account}' not found.[/red]")
            raise SystemExit(1)

        for acc in accounts:
            try:
                async with CloudflareClient(acc) as client:
                    async for zone in client.list_zones(status=zone_status):
                        all_zones.append((acc.name, zone))
            except CloudflareAuthError as e:
                console.print(f"[red]{e}[/red]")

    with console.status("[bold blue]Fetching zones..."):
        run_async(fetch_zones())

    if not all_zones:
        console.print("[yellow]No zones found.[/yellow]")
        return

    if as_json:
        import json

        data = [
            {
                "account": acc_name,
                "id": z.id,
                "name": z.name,
                "status": z.status.value,
                "plan": z.plan,
                "paused": z.paused,
            }
            for acc_name, z in all_zones
        ]
        console.print(json.dumps(data, indent=2))
        return

    table = Table(title="Cloudflare Zones", show_lines=False)

    if cfg.show_account and len(cfg.accounts) > 1:
        table.add_column("Account", style="cyan")
    table.add_column("Domain", style="bold white")
    table.add_column("Status")
    if cfg.show_plan:
        table.add_column("Plan", style="dim")
    table.add_column("Zone ID", style="dim")

    for acc_name, zone in sorted(all_zones, key=lambda x: x[1].name):
        row = []
        if cfg.show_account and len(cfg.accounts) > 1:
            row.append(acc_name)
        row.append(zone.name)
        row.append(zone.display_status)
        if cfg.show_plan:
            row.append(zone.plan)
        row.append(zone.id)
        table.add_row(*row)

    console.print(table)
    console.print(f"\n[dim]Total: {len(all_zones)} zone(s)[/dim]")


@main.group()
def cache() -> None:
    """Manage cache operations."""


@cache.command("purge")
@click.option("--zone", "-z", "zone_name", help="Zone name to purge (domain)")
@click.option("--all", "purge_all", is_flag=True, help="Purge all cached content")
@click.option("--urls", "-u", multiple=True, help="Specific URLs to purge")
@click.option("--yes", "-y", is_flag=True, help="Skip confirmation")
@click.option("--account", "-a", help="Account name")
@click.pass_context
def cache_purge(
    ctx: click.Context,
    zone_name: str | None,
    purge_all: bool,
    urls: tuple[str, ...],
    yes: bool,
    account: str | None,
) -> None:
    """Purge cache for a zone."""
    cfg: Config = ctx.obj["config"]

    if not cfg.has_accounts():
        console.print("[red]No accounts configured.[/red]")
        raise SystemExit(1)

    if not purge_all and not urls:
        console.print("[red]Specify --all or --urls[/red]")
        raise SystemExit(1)

    all_zones: list[tuple[str, Zone]] = []

    async def fetch_zones() -> None:
        if account is None:
            accounts = cfg.accounts
        else:
            accounts = [a for a in cfg.accounts if a.name == account]
        for acc in accounts:
            try:
                async with CloudflareClient(acc) as client:
                    async for zone in client.list_zones(status=ZoneStatus.ACTIVE):
                        all_zones.append((acc.name, zone))
            except CloudflareAuthError as e:
                console.print(f"[red]{e}[/red]")

    with console.status("[bold blue]Fetching zones..."):
        run_async(fetch_zones())

    if zone_name:
        matching = [(acc, z) for acc, z in all_zones if z.name == zone_name]
        if not matching:
            console.print(f"[red]Zone '{zone_name}' not found.[/red]")
            raise SystemExit(1)
        target_zones = matching
    else:
        target_zones = _select_zones_interactive(all_zones)
        if not target_zones:
            console.print("[yellow]No zones selected.[/yellow]")
            return

    if not yes and cfg.confirm_purge:
        zone_list = ", ".join(z.name for _, z in target_zones)
        action = "purge all cache" if purge_all else f"purge {len(urls)} URL(s)"
        if not Confirm.ask(f"[yellow]{action} for: {zone_list}?[/yellow]"):
            console.print("[dim]Cancelled.[/dim]")
            return

    async def do_purge() -> None:
        for acc_name, zone in target_zones:
            acc = next((a for a in cfg.accounts if a.name == acc_name), None)
            if not acc:
                continue

            async with CloudflareClient(acc) as client:
                if purge_all:
                    result = await client.purge_all(zone.id, zone.name)
                else:
                    result = await client.purge_urls(zone.id, zone.name, list(urls))

                if result.success:
                    console.print(f"[green]{zone.name}: Cache purged[/green]")
                else:
                    console.print(f"[red]{zone.name}: {result.error}[/red]")

    with console.status("[bold blue]Purging cache..."):
        run_async(do_purge())


def _select_zones_interactive(zones: list[tuple[str, Zone]]) -> list[tuple[str, Zone]]:
    """Interactive zone selection using Rich."""
    if not zones:
        return []

    console.print("\n[bold]Select zones to purge:[/bold]\n")

    for i, (acc_name, zone) in enumerate(zones, 1):
        console.print(f"  [dim]{i:3}.[/dim] {zone.name} [dim]({acc_name})[/dim]")

    console.print("\n[dim]Enter numbers separated by spaces, 'all', or 'q' to quit:[/dim]")

    try:
        selection = input("> ").strip().lower()
    except (KeyboardInterrupt, EOFError):
        return []

    if selection in ("q", "quit", ""):
        return []

    if selection == "all":
        return zones

    selected = []
    for part in selection.split():
        try:
            idx = int(part) - 1
            if 0 <= idx < len(zones):
                selected.append(zones[idx])
        except ValueError:
            continue

    return selected


if __name__ == "__main__":
    main()
