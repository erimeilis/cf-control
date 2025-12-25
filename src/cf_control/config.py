"""Configuration management for CF-Control."""

from __future__ import annotations

import json
import os
import re
from dataclasses import dataclass, field
from pathlib import Path

import yaml
from dotenv import load_dotenv

from cf_control.models import AccountConfig

DEFAULT_CONFIG_PATH = Path.home() / ".cf-control.yaml"
ENV_VAR_PATTERN = re.compile(r"\$\{(\w+)\}")


@dataclass
class Config:
    """Application configuration."""

    accounts: list[AccountConfig] = field(default_factory=list)
    default_account: str | None = None
    show_account: bool = True
    show_plan: bool = True
    confirm_purge: bool = True

    @classmethod
    def load(cls, config_path: Path | None = None) -> Config:
        """Load configuration from file and environment."""
        load_dotenv()

        config = cls()

        if config_path is None:
            config_path = DEFAULT_CONFIG_PATH

        if config_path.exists():
            config = cls._load_from_file(config_path)

        config._load_from_env()

        return config

    @classmethod
    def _load_from_file(cls, path: Path) -> Config:
        """Load configuration from YAML file."""
        with open(path) as f:
            data = yaml.safe_load(f) or {}

        accounts = []
        for acc_data in data.get("accounts", []):
            token = acc_data.get("token", "")
            token = cls._resolve_env_vars(token)

            if token_file := acc_data.get("token_file"):
                token_path = Path(token_file).expanduser()
                if token_path.exists():
                    token = token_path.read_text().strip()

            if token:
                accounts.append(AccountConfig(name=acc_data.get("name", "unnamed"), token=token))

        display = data.get("display", {})
        purge = data.get("purge", {})

        return cls(
            accounts=accounts,
            default_account=data.get("default_account"),
            show_account=display.get("show_account", True),
            show_plan=display.get("show_plan", True),
            confirm_purge=purge.get("confirm", True),
        )

    @staticmethod
    def _resolve_env_vars(value: str) -> str:
        """Resolve environment variable references in string."""

        def replace(match: re.Match[str]) -> str:
            var_name = match.group(1)
            return os.environ.get(var_name, "")

        return ENV_VAR_PATTERN.sub(replace, value)

    def _load_from_env(self) -> None:
        """Load additional accounts from environment variables."""
        if token := os.environ.get("CLOUDFLARE_API_TOKEN"):
            has_default = any(acc.name == "default" for acc in self.accounts)
            if not has_default:
                self.accounts.insert(0, AccountConfig(name="default", token=token))
                if self.default_account is None:
                    self.default_account = "default"

        if accounts_json := os.environ.get("CLOUDFLARE_ACCOUNTS"):
            try:
                accounts_data = json.loads(accounts_json)
                for acc_data in accounts_data:
                    name = acc_data.get("name", f"account_{len(self.accounts)}")
                    exists = any(acc.name == name for acc in self.accounts)
                    if not exists and acc_data.get("token"):
                        self.accounts.append(AccountConfig(name=name, token=acc_data["token"]))
            except json.JSONDecodeError:
                pass

    def get_account(self, name: str | None = None) -> AccountConfig | None:
        """Get account by name or default."""
        if not self.accounts:
            return None

        if name is None:
            name = self.default_account

        if name:
            for acc in self.accounts:
                if acc.name == name:
                    return acc

        return self.accounts[0] if self.accounts else None

    def has_accounts(self) -> bool:
        """Check if any accounts are configured."""
        return len(self.accounts) > 0
