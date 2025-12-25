"""Tests for configuration management."""

from pathlib import Path

import pytest

from cf_control.config import Config
from cf_control.models import AccountConfig


class TestConfig:
    """Test configuration loading."""

    def test_load_from_env(self, monkeypatch: pytest.MonkeyPatch) -> None:
        """Test loading config from environment variable."""
        monkeypatch.setenv("CLOUDFLARE_API_TOKEN", "test_token_123")

        config = Config.load(Path("/nonexistent"))

        assert config.has_accounts()
        assert len(config.accounts) == 1
        assert config.accounts[0].name == "default"
        assert config.accounts[0].token == "test_token_123"

    def test_load_from_json_env(self, monkeypatch: pytest.MonkeyPatch) -> None:
        """Test loading multiple accounts from JSON env var."""
        accounts_json = '[{"name": "acc1", "token": "tok1"}, {"name": "acc2", "token": "tok2"}]'
        monkeypatch.setenv("CLOUDFLARE_ACCOUNTS", accounts_json)

        config = Config.load(Path("/nonexistent"))

        assert len(config.accounts) == 2
        assert config.accounts[0].name == "acc1"
        assert config.accounts[1].name == "acc2"

    def test_load_from_yaml_file(self, monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
        """Test loading config from YAML file."""
        monkeypatch.delenv("CLOUDFLARE_API_TOKEN", raising=False)
        monkeypatch.delenv("CLOUDFLARE_ACCOUNTS", raising=False)
        monkeypatch.setenv("MY_TOKEN", "yaml_token_456")

        config_file = tmp_path / "config.yaml"
        config_file.write_text("""
default_account: myaccount
accounts:
  - name: myaccount
    token: ${MY_TOKEN}
display:
  show_account: false
  show_plan: true
purge:
  confirm: false
""")

        config = Config.load(config_file)

        assert config.has_accounts()
        assert config.accounts[0].name == "myaccount"
        assert config.accounts[0].token == "yaml_token_456"
        assert config.default_account == "myaccount"
        assert config.show_account is False
        assert config.show_plan is True
        assert config.confirm_purge is False

    def test_get_account_default(self) -> None:
        """Test getting default account."""
        config = Config(
            accounts=[
                AccountConfig(name="first", token="t1"),
                AccountConfig(name="second", token="t2"),
            ],
            default_account="second",
        )

        account = config.get_account()

        assert account is not None
        assert account.name == "second"

    def test_get_account_by_name(self) -> None:
        """Test getting account by name."""
        config = Config(
            accounts=[
                AccountConfig(name="first", token="t1"),
                AccountConfig(name="second", token="t2"),
            ],
        )

        account = config.get_account("first")

        assert account is not None
        assert account.name == "first"

    def test_get_account_fallback_to_first(self) -> None:
        """Test fallback to first account when no default."""
        config = Config(
            accounts=[
                AccountConfig(name="first", token="t1"),
                AccountConfig(name="second", token="t2"),
            ],
        )

        account = config.get_account()

        assert account is not None
        assert account.name == "first"

    def test_no_accounts(self) -> None:
        """Test behavior with no accounts."""
        config = Config()

        assert not config.has_accounts()
        assert config.get_account() is None
