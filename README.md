# CF-Control

Cloudflare multi-account management tool for listing zones and purging cache across multiple accounts.

- **CLI**: Python command-line tool for terminal usage
- **Web**: [SvelteKit web interface](web/README.md) deployed as Cloudflare Worker

## Features

- List all zones across multiple Cloudflare accounts
- Filter zones by account, status, or plan
- Purge cache for single or multiple zones
- Interactive zone selection
- JSON output for scripting
- Secure token management via environment or config file

## Installation

```bash
# Clone and install
git clone git@gitlab.com:BetaCompany/cloudflare/cf-control.git
cd cf-control
pip install -e .

# Or with uv
uv pip install -e .
```

## Configuration

### Environment Variable (simplest)

```bash
export CLOUDFLARE_API_TOKEN=your_api_token
```

### Config File (~/.cf-control.yaml)

```yaml
default_account: personal

accounts:
  - name: personal
    token: ${CF_PERSONAL_TOKEN}

  - name: client
    token: ${CF_CLIENT_TOKEN}

display:
  show_account: true
  show_plan: true

purge:
  confirm: true
```

### Create API Token

1. Go to [Cloudflare API Tokens](https://dash.cloudflare.com/profile/api-tokens)
2. Click "Create Token" → "Create Custom Token"
3. Add permission rows:
   - **Zone** → **Zone** → **Read** (required)
   - **Zone** → **Cache Purge** → **Purge** (required for cache purge)
   - **Zone** → **Zone Settings** → **Edit** (optional, for Dev Mode & Attack Mode)
4. Zone Resources: Include → All zones (or select specific zones)
5. Click "Continue to summary" → "Create Token"

> **Note**: Without the Zone Settings permission, Dev Mode and Under Attack Mode actions will be disabled in the web interface.

## Usage

### List Zones

```bash
# List all zones
cf-control zones list

# Filter by account
cf-control zones list --account personal

# Filter by status
cf-control zones list --status active

# JSON output
cf-control zones list --json
```

### Purge Cache

```bash
# Purge all cache for a zone
cf-control cache purge --zone example.com --all

# Purge specific URLs
cf-control cache purge --zone example.com --urls "https://example.com/page1"

# Interactive selection
cf-control cache purge --all

# Skip confirmation
cf-control cache purge --zone example.com --all --yes
```

## Development

```bash
# Install dev dependencies
pip install -e ".[dev]"

# Run tests
pytest

# Type check
mypy src/

# Lint
ruff check src/
ruff format src/
```

## License

MIT
