# CF-Control Project

Cloudflare multi-account management tool for listing zones and purging cache across multiple accounts.

## Project Overview

**Purpose**: Manage multiple Cloudflare accounts from a single interface
**Core Features**:
1. List all zones (sites) across multiple Cloudflare accounts
2. Selective cache purging for any zone
3. Interactive CLI with rich terminal UI
4. Optional: Cloudflare Worker for web API access

## Tech Stack

- **Language**: Python 3.11+
- **SDK**: cloudflare-python (official Cloudflare SDK)
- **CLI**: Click + Rich
- **Config**: YAML + environment variables
- **Optional**: TypeScript + Hono for Worker

## Project Structure

```
cf-control/
├── src/
│   └── cf_control/
│       ├── __init__.py
│       ├── cli.py          # Click CLI commands
│       ├── client.py       # Cloudflare API client wrapper
│       ├── config.py       # Configuration management
│       └── models.py       # Data models
├── tests/
├── docs/
│   └── CLOUDFLARE_MULTI_ACCOUNT_RESEARCH.md
├── .claude/
│   └── skills/
│       └── cloudflare-api.md
├── pyproject.toml
├── .env.example
└── README.md
```

## Development Standards

### Code Style
- Type hints required for all functions
- Async patterns for bulk operations
- Proper error handling with cloudflare exceptions
- PEP 8 compliance via ruff

### Security
- Never hardcode API tokens
- Use environment variables: `CLOUDFLARE_API_TOKEN`
- Support multiple tokens via config file
- Minimal API permissions: Zone:Read, Zone:Cache Purge

### Testing
- pytest for unit tests
- Mock Cloudflare API responses
- Integration tests with test account

## Key Commands

```bash
# List zones
cf-control zones list

# Purge cache (interactive)
cf-control cache purge

# Purge specific zone
cf-control cache purge --zone example.com --all
```

## Configuration

### Environment Variables
```bash
CLOUDFLARE_API_TOKEN=your_token
```

### Config File (~/.cf-control.yaml)
```yaml
accounts:
  - name: personal
    token: ${CF_PERSONAL_TOKEN}
  - name: client
    token: ${CF_CLIENT_TOKEN}
```

## Skills

- **cloudflare-api**: Cloudflare API Senior Professional (see .claude/skills/cloudflare-api.md)

## References

- [Research Document](docs/CLOUDFLARE_MULTI_ACCOUNT_RESEARCH.md)
- [Cloudflare API Docs](https://developers.cloudflare.com/api/)
- [cloudflare-python SDK](https://github.com/cloudflare/cloudflare-python)
