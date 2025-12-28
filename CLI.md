# CF-Control CLI

Python command-line interface for Cloudflare multi-account management.

## Installation

```bash
# Install with pip
pip install -e .

# Or with uv
uv pip install -e .
```

## Configuration

The CLI looks for configuration in this order:

1. `--config` flag (explicit path)
2. `~/.cf-control.yaml`
3. `CLOUDFLARE_API_TOKEN` environment variable

### Config File Format

```yaml
accounts:
  - name: personal
    token: your_api_token_here
  - name: work
    token: another_token_here

display:
  show_account: true
  show_plan: true
  confirm_purge: true
```

### Environment Variable

```bash
export CLOUDFLARE_API_TOKEN=your_token_here
```

## Commands

### List Zones

```bash
# List all zones across all accounts
cf-control zones list

# Filter by account
cf-control zones list --account personal

# Filter by status
cf-control zones list --status active

# Output as JSON
cf-control zones list --json
```

### Purge Cache

```bash
# Purge all cache for a zone
cf-control cache purge --zone example.com --all

# Purge specific URLs
cf-control cache purge --zone example.com --urls https://example.com/page1 --urls https://example.com/page2

# Skip confirmation
cf-control cache purge --zone example.com --all --yes

# Interactive zone selection (omit --zone)
cf-control cache purge --all
```

## Options

| Option | Short | Description |
|--------|-------|-------------|
| `--config` | `-c` | Path to config file |
| `--version` | | Show version |
| `--help` | | Show help |

### zones list

| Option | Short | Description |
|--------|-------|-------------|
| `--account` | `-a` | Filter by account name |
| `--status` | `-s` | Filter by status (active, pending, etc.) |
| `--json` | | Output as JSON |

### cache purge

| Option | Short | Description |
|--------|-------|-------------|
| `--zone` | `-z` | Zone name (domain) to purge |
| `--all` | | Purge all cached content |
| `--urls` | `-u` | Specific URLs to purge (repeatable) |
| `--yes` | `-y` | Skip confirmation prompt |
| `--account` | `-a` | Account name |

## Examples

```bash
# Quick zone overview
cf-control zones list

# Purge everything for a domain
cf-control cache purge -z mydomain.com --all -y

# Purge specific pages
cf-control cache purge -z mydomain.com -u https://mydomain.com/api/data -u https://mydomain.com/assets/main.css
```
