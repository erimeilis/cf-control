# CF-Control

<div align="center">

<img src="logo.svg" alt="CF-Control Logo" width="80" height="80">

**Multi-account Cloudflare management with scheduled actions**

[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)](https://workers.cloudflare.com/)
[![SvelteKit](https://img.shields.io/badge/SvelteKit-2.x-FF3E00?logo=svelte&logoColor=white)](https://kit.svelte.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

</div>

---

## Features

### Web Interface
- **Dashboard** - Overview of all zones across multiple Cloudflare accounts
- **Zone Management** - List, search, and filter zones by account, status, or plan
- **Zone Sets** - Group zones for bulk operations
- **Cache Purge** - Purge all cache, by URL, tag, or prefix
- **Zone Settings** - Toggle Development Mode and Under Attack Mode
- **Scheduled Actions** - Automate recurring operations with cron expressions
- **Action History** - Track all operations with detailed logs
- **Email Notifications** - Get notified on scheduled action success/failure

### Security
- Google OAuth authentication
- Admin whitelist for access control
- Per-user action tracking

### Developer Experience
- Modern glassmorphism UI
- Real-time feedback with loading states
- Multi-worker local development with queue support

---

## Quick Start

### Prerequisites

- Node.js 20+
- Cloudflare account with Workers enabled
- Google OAuth credentials ([setup guide](https://console.cloud.google.com/apis/credentials))

### Installation

```bash
# Clone the repository
git clone git@github.com:erimeilis/cf-control.git
cd cf-control

# Install dependencies
npm install

# Run setup (generates secrets, creates env files)
npm run setup

# Configure your environment
cp .env.local.example .env.local
# Edit .env.local with your credentials
```

### Development

```bash
npm run dev
# Opens http://localhost:5173
```

### Deployment

```bash
npm run deploy
```

---

## Configuration

### Environment Variables

| Variable | Description |
|----------|-------------|
| `GOOGLE_CLIENT_ID` | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret |
| `BETTER_AUTH_SECRET` | Session encryption secret (min 32 chars) |
| `ADMIN_EMAILS` | Comma-separated list of allowed admin emails |
| `CF_TOKENS` | JSON array of Cloudflare account tokens |
| `RESEND_API_KEY` | (Optional) Resend API key for email notifications |
| `FROM_EMAIL` | (Optional) Sender email for notifications |

### Cloudflare API Token

Create a token at [Cloudflare API Tokens](https://dash.cloudflare.com/profile/api-tokens) with:

| Permission | Level | Required For |
|------------|-------|--------------|
| Zone → Zone | Read | Zone listing |
| Zone → Cache Purge | Purge | Cache operations |
| Zone → Zone Settings | Edit | Dev Mode, Attack Mode |

### CF_TOKENS Format

```json
[
  {"name": "Personal", "token": "your_api_token"},
  {"name": "Work", "token": "another_token"}
]
```

---

## Architecture

```
cf-control/
├── web/                    # SvelteKit web interface
│   ├── src/
│   │   ├── lib/
│   │   │   ├── components/ # UI components
│   │   │   ├── server/     # Server-side code
│   │   │   └── types/      # TypeScript types
│   │   └── routes/         # Pages and API endpoints
│   └── wrangler.toml.template
├── scheduler/              # Scheduler worker (cron + queue)
│   └── src/index.ts
├── migrations/             # D1 database migrations
└── scripts/                # Dev and deploy scripts
```

## Tech Stack

| Layer | Technology |
|-------|------------|
| Framework | SvelteKit 2.x with Svelte 5 |
| Styling | Tailwind CSS 4 |
| Auth | Better Auth + Google OAuth |
| Database | Cloudflare D1 + Drizzle ORM |
| Queue | Cloudflare Queues |
| Email | Resend |
| Runtime | Cloudflare Workers |
| CLI | Python 3.13 + Click + Rich |

---

## CLI

A Python CLI is also available for terminal-based operations:

```bash
# Install
pip install -e .

# List zones
cf-control zones list

# Purge cache
cf-control cache purge --zone example.com --all
```

See [CLI documentation](CLI.md) for full usage details.

---

## License

MIT

---

<div align="center">

**Made with 💙💛 using Svelte and Cloudflare Workers**

</div>
