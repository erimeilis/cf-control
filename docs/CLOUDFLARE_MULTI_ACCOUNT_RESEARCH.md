# Cloudflare Multi-Account Management: Research & Implementation Plan

## Executive Summary

This document outlines the research findings and implementation plan for a Cloudflare multi-account management tool that enables:
1. Listing all zones (sites) across multiple Cloudflare accounts
2. Selective cache purging for any of these zones

## Research Findings

### 1. Cloudflare API Overview

**Base URL**: `https://api.cloudflare.com/client/v4/`

**Authentication Methods**:
| Method | Header | Use Case |
|--------|--------|----------|
| API Token (Recommended) | `Authorization: Bearer <token>` | Scoped permissions, rotatable |
| API Key + Email | `X-Auth-Key: <key>` + `X-Auth-Email: <email>` | Legacy, full account access |

**Rate Limits**: 1200 requests per 5 minutes per user

### 2. Key API Endpoints

#### Accounts Management
```
GET /accounts                    # List all accounts accessible by token
GET /accounts/{account_id}       # Get specific account details
```

#### Zones (Sites) Management
```
GET /zones                       # List all zones (with pagination)
GET /zones?account.id={id}       # Filter zones by account
GET /zones/{zone_id}             # Get specific zone details
```

**Zone List Response Fields**:
- `id` - Zone identifier
- `name` - Domain name
- `status` - active, pending, initializing, moved, deleted
- `account.id` - Parent account ID
- `account.name` - Parent account name
- `plan.name` - Plan type (Free, Pro, Business, Enterprise)

#### Cache Purge Operations
```
POST /zones/{zone_id}/purge_cache
```

**Purge Options**:
```json
// Purge everything
{"purge_everything": true}

// Purge by URL (max 30 URLs per request)
{"files": ["https://example.com/page1", "https://example.com/page2"]}

// Purge by tag (Enterprise only)
{"tags": ["header-image", "footer-content"]}

// Purge by host (Enterprise only)
{"hosts": ["www.example.com", "images.example.com"]}

// Purge by prefix (Enterprise only)
{"prefixes": ["www.example.com/images/"]}
```

### 3. Multi-Account Strategy

**Challenge**: Single API token may not have access to multiple accounts.

**Solutions**:

#### Option A: Super Admin Token (Recommended for personal use)
- Create API token with access to all accounts you manage
- Works if you're the owner/admin of all accounts
- Single token manages everything

#### Option B: Multiple Tokens Configuration
```yaml
accounts:
  - name: "Personal Account"
    token: "token_1"
  - name: "Client Account A"
    token: "token_2"
  - name: "Client Account B"
    token: "token_3"
```

#### Option C: OAuth (for SaaS applications)
- Use Cloudflare OAuth flow
- Users authorize access to their accounts
- Tokens stored per-user

### 4. Required API Token Permissions

For this tool, create a token with:
- **Zone:Read** - List zones and their settings
- **Zone:Cache Purge** - Purge cache for zones

Optional permissions:
- **Account:Read** - List accounts
- **Zone Settings:Read** - View zone configuration

### 5. Python SDK (cloudflare-python)

Official SDK provides typed access to all APIs:

```python
from cloudflare import Cloudflare

# Initialize with token
client = Cloudflare(api_token="your_token")

# List all accounts
for account in client.accounts.list():
    print(f"{account.id}: {account.name}")

# List zones (auto-paginated)
for zone in client.zones.list():
    print(f"{zone.name} ({zone.status}) - Account: {zone.account.name}")

# Filter zones by account
for zone in client.zones.list(account={"id": "account_id"}):
    print(zone.name)

# Purge cache - everything
client.cache.purge(
    zone_id="zone_id",
    purge_everything=True
)

# Purge cache - specific URLs
client.cache.purge(
    zone_id="zone_id",
    files=["https://example.com/page1.html"]
)
```

### 6. TypeScript SDK (@cloudflare/cloudflare)

For Cloudflare Workers or Node.js:

```typescript
import Cloudflare from 'cloudflare';

const client = new Cloudflare({
  apiToken: process.env.CLOUDFLARE_API_TOKEN,
});

// List zones
const zones = await client.zones.list();
for (const zone of zones) {
  console.log(`${zone.name} - ${zone.status}`);
}

// Purge cache
await client.cache.purge({
  zone_id: 'zone_id',
  purge_everything: true,
});
```

---

## Implementation Options

### Option 1: CLI Script (Python)

**Pros**: Simple, cross-platform, rich interactive features
**Cons**: Requires Python environment

**Features**:
- Interactive TUI with [rich](https://github.com/Textualize/rich) library
- Multi-select zones for batch operations
- Account filtering
- Cache purge with confirmation
- Configuration file for multiple tokens

### Option 2: Cloudflare Worker (TypeScript)

**Pros**: Runs on edge, accessible via URL, can be scheduled
**Cons**: Less interactive, requires Cloudflare account

**Features**:
- Web UI for zone listing and cache purge
- API endpoints for automation
- Scheduled cache purges
- Webhook triggers

### Option 3: Hybrid Approach (Recommended)

- **CLI Tool** for local management and interactive use
- **Worker** for automated/scheduled operations and API access

---

## Recommended Implementation Plan

### Phase 1: Core CLI Tool

```
cf-control/
├── src/
│   └── cf_control/
│       ├── __init__.py
│       ├── cli.py          # Click CLI commands
│       ├── client.py       # Cloudflare API client wrapper
│       ├── config.py       # Configuration management
│       └── models.py       # Data models
├── pyproject.toml
├── .env.example
└── README.md
```

**Commands**:
```bash
# List all zones across accounts
cf-control zones list

# List zones with filtering
cf-control zones list --account "account_name" --status active

# Purge cache (interactive selection)
cf-control cache purge

# Purge specific zone
cf-control cache purge --zone example.com --all

# Purge specific URLs
cf-control cache purge --zone example.com --urls "https://example.com/page1"
```

### Phase 2: Web Interface (Worker)

```
cf-control-worker/
├── src/
│   ├── index.ts           # Worker entry point
│   ├── api/
│   │   ├── zones.ts       # Zone listing API
│   │   └── cache.ts       # Cache purge API
│   └── ui/
│       └── index.html     # Simple web UI
├── wrangler.toml
└── package.json
```

**API Endpoints**:
```
GET  /api/zones              # List all zones
GET  /api/zones/:id          # Get zone details
POST /api/zones/:id/purge    # Purge zone cache
```

### Phase 3: Advanced Features

- Scheduled cache purges (cron triggers)
- Webhook integrations (GitHub, GitLab deploy hooks)
- Cache analytics dashboard
- Batch operations with progress tracking

---

## Configuration Design

### Environment Variables
```bash
# Single account
CLOUDFLARE_API_TOKEN=your_api_token

# Multiple accounts (JSON)
CLOUDFLARE_ACCOUNTS='[
  {"name": "Personal", "token": "token1"},
  {"name": "Client A", "token": "token2"}
]'
```

### Configuration File (~/.cf-control.yaml)
```yaml
# Default account
default_account: personal

# Account configurations
accounts:
  - name: personal
    token: ${CF_PERSONAL_TOKEN}  # Environment variable reference

  - name: client_a
    token: ${CF_CLIENT_A_TOKEN}

  - name: client_b
    token_file: ~/.cloudflare/client_b.token  # File reference

# Display preferences
display:
  show_account: true
  show_plan: true
  date_format: "%Y-%m-%d %H:%M"

# Cache purge defaults
purge:
  confirm: true
  batch_size: 30
```

---

## Security Considerations

### API Token Best Practices

1. **Minimal Permissions**: Only grant Zone:Read and Zone:Cache Purge
2. **IP Restrictions**: Limit token usage to known IPs
3. **Token Rotation**: Rotate tokens periodically
4. **Secure Storage**: Use environment variables or secret managers
5. **Audit Logging**: Log all purge operations with timestamps

### Worker Security

1. **Authentication**: Require API key or JWT for worker endpoints
2. **Rate Limiting**: Prevent abuse
3. **CORS**: Restrict origins for web UI
4. **Audit Trail**: Log all operations

---

## Error Handling

### Common API Errors

| Code | Meaning | Handling |
|------|---------|----------|
| 400 | Bad Request | Validate input parameters |
| 401 | Unauthorized | Check API token validity |
| 403 | Forbidden | Verify token permissions |
| 404 | Not Found | Zone doesn't exist or no access |
| 429 | Rate Limited | Implement exponential backoff |
| 500 | Server Error | Retry with backoff |

### Python Error Handling
```python
import cloudflare
from cloudflare import Cloudflare

try:
    result = client.cache.purge(zone_id=zone_id, purge_everything=True)
except cloudflare.AuthenticationError:
    print("Invalid API token")
except cloudflare.PermissionDeniedError:
    print("Token lacks cache purge permission")
except cloudflare.NotFoundError:
    print("Zone not found")
except cloudflare.RateLimitError:
    print("Rate limited, waiting...")
    time.sleep(60)
except cloudflare.APIError as e:
    print(f"API error: {e}")
```

---

## Testing Strategy

### Unit Tests
- Mock API responses
- Test configuration parsing
- Test error handling

### Integration Tests
- Use Cloudflare test account
- Create test zone
- Verify list and purge operations

### E2E Tests
- Full workflow testing
- CLI command verification
- Worker endpoint testing

---

## Dependencies

> **Last Updated**: December 25, 2025 (verified from PyPI/npm registry)

### Python CLI (Python 3.13+)

> **Note**: Python 3.13 is required. The cloudflare SDK's pydantic dependency
> does not yet support Python 3.14.

```toml
[project]
requires-python = ">=3.13"
dependencies = [
    "cloudflare>=4.3.1",       # Official SDK
    "click>=8.3.1",            # CLI framework
    "rich>=14.2.0",            # Terminal UI
    "pyyaml>=6.0.3",           # Config files
    "python-dotenv>=1.2.1",    # Environment variables
]
```

### Cloudflare Worker (Node.js 18+)
```json
{
  "dependencies": {
    "cloudflare": "^5.2.0",
    "hono": "^4.11.1"
  },
  "devDependencies": {
    "wrangler": "^4.54.0",
    "@cloudflare/workers-types": "^4.20251225.0",
    "typescript": "^5.9.3"
  }
}
```

### Version Reference Table (Verified)

| Package | Version | Release Date | Min Runtime |
|---------|---------|--------------|-------------|
| [cloudflare (Python)](https://pypi.org/project/cloudflare/) | **4.3.1** | Jun 16, 2025 | Python >=3.8 |
| [cloudflare (npm)](https://www.npmjs.com/package/cloudflare) | **5.2.0** | - | Node.js 18+ |
| [click](https://pypi.org/project/click/) | **8.3.1** | Nov 15, 2025 | Python >=3.10 |
| [rich](https://pypi.org/project/rich/) | **14.2.0** | Oct 9, 2025 | Python >=3.8 |
| [PyYAML](https://pypi.org/project/PyYAML/) | **6.0.3** | Sep 25, 2025 | Python >=3.8 |
| [python-dotenv](https://pypi.org/project/python-dotenv/) | **1.2.1** | Oct 26, 2025 | Python >=3.9 |
| [wrangler](https://www.npmjs.com/package/wrangler) | **4.54.0** | Dec 2025 | Node.js 18+ |
| [hono](https://www.npmjs.com/package/hono) | **4.11.1** | Dec 2025 | - |
| [@cloudflare/workers-types](https://www.npmjs.com/package/@cloudflare/workers-types) | **4.20251225.0** | Dec 25, 2025 | - |
| [typescript](https://www.npmjs.com/package/typescript) | **5.9.3** | - | - |

---

## Timeline & Milestones

### Week 1: Foundation
- [ ] Project setup (Python package structure)
- [ ] Configuration management
- [ ] Cloudflare client wrapper
- [ ] Basic zone listing

### Week 2: Core Features
- [ ] Multi-account support
- [ ] Cache purge functionality
- [ ] Interactive CLI with rich
- [ ] Error handling

### Week 3: Polish & Deployment
- [ ] Documentation
- [ ] Testing
- [ ] PyPI packaging
- [ ] Optional: Worker implementation

---

## References

- [Cloudflare API Documentation](https://developers.cloudflare.com/api/)
- [cloudflare-python SDK](https://github.com/cloudflare/cloudflare-python)
- [Cloudflare Workers Documentation](https://developers.cloudflare.com/workers/)
- [API Token Permissions](https://developers.cloudflare.com/fundamentals/api/reference/permissions/)
