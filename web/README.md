# CF-Control Web Interface

SvelteKit-based web interface for Cloudflare multi-account management, deployed as a Cloudflare Worker.

## ✨ Features

- 🔐 Google OAuth authentication with admin whitelist
- 📊 Dashboard with zone statistics across all accounts
- 🌐 Zone listing with search and filter
- 🧹 Cache purge (all zones or by URL)
- 🎨 Modern glassmorphism UI with smooth animations

## Prerequisites

- Node.js 20+
- Cloudflare account with Workers enabled
- Google OAuth credentials

## 🚀 Quick Start

### 1. Install Dependencies

```bash
# From project root
npm install
cd web && npm install
```

### 2. Run Setup Script

The setup script generates environment files automatically:
- Creates `BETTER_AUTH_SECRET` (secure random string)
- Imports CF tokens from `~/.cf-control.yaml` (CLI config)
- Creates both `.env` (production) and `.env.local` (development)

```bash
# From project root
npm run setup
```

### 3. Configure Google OAuth

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select existing one
3. **Enable APIs**: Go to "APIs & Services" → "Library" → Search and enable "Google+ API"
4. **Configure Consent Screen**: Go to "APIs & Services" → "OAuth consent screen"
   - Choose "External" user type
   - Fill in app name, user support email, developer contact
   - Add scopes: `email`, `profile`, `openid`
   - Add your email to test users (while in testing mode)
5. **Create Credentials**: Go to "APIs & Services" → "Credentials"
   - Click "Create Credentials" → "OAuth client ID"
   - Application type: "Web application"
   - Authorized JavaScript origins:
     - `http://localhost:5173` (development)
     - `https://your-domain.com` (production)
   - Authorized redirect URIs:
     - `http://localhost:5173/api/auth/callback/google`
     - `https://your-domain.com/api/auth/callback/google`
6. Add credentials to `.env.local`:
   ```bash
   GOOGLE_CLIENT_ID=your_client_id
   GOOGLE_CLIENT_SECRET=your_client_secret
   ADMIN_EMAILS=your-email@gmail.com
   ```

### 4. Configure Cloudflare API Tokens (if not using CLI)

If you haven't set up the CLI (`~/.cf-control.yaml`), add tokens manually:
1. Go to [Cloudflare API Tokens](https://dash.cloudflare.com/profile/api-tokens)
2. Create Custom Token with permissions:
   - **Zone** → **Zone** → **Read**
   - **Zone** → **Cache Purge** → **Purge**
3. Add to `.env.local`:
   ```bash
   CF_TOKENS=[{"name":"Personal","token":"your_token"}]
   ```

### Environment Variables

| Variable | Description |
|----------|-------------|
| `BASE_URL` | Application URL (e.g., `https://cf-control.example.com`) |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret |
| `BETTER_AUTH_SECRET` | Random secret for session encryption (min 32 chars) |
| `ADMIN_EMAILS` | Comma-separated list of allowed admin emails |
| `CF_TOKENS` | JSON array of account tokens (see below) |

**CF_TOKENS Format:**
```json
[
  {"name": "Personal", "token": "your_cf_api_token"},
  {"name": "Work", "token": "another_token"}
]
```

## 💻 Development

```bash
# From project root
npm run dev

# Opens http://localhost:5173
```

The dev script features:
- ⚡ **Hot Module Replacement (HMR)** - instant updates without page reload
- 🔄 Auto-updates wrangler to latest version
- 📝 Generates wrangler.toml from template
- 🔑 Creates .dev.vars from .env.local
- 🗄️ Applies D1 migrations locally
- ☁️ Runs with full Cloudflare bindings (D1, KV, etc.)

## 🚢 Deployment

```bash
# From project root
npm run deploy
```

The deploy script will:
1. Update wrangler to latest version
2. Load environment from .env
3. Create D1 database if needed
4. Create KV namespace if needed
5. Generate wrangler.toml with correct IDs
6. Upload secrets to Cloudflare
7. Run database migrations
8. Build and deploy the worker

### Manual Deployment Steps

If you need to deploy manually:

```bash
cd web

# Build
npm run build

# Deploy
wrangler deploy
```

## 🗄️ Database

The app uses Cloudflare D1 with the following tables:
- `user` - User accounts (Better Auth)
- `session` - Active sessions
- `account` - OAuth provider links
- `verification` - Email verification tokens
- `admin_users` - Secondary admin management

### Migrations

```bash
# Apply to local D1
npm run db:migrate

# Apply to production D1
npm run db:migrate:prod
```

## 📁 Architecture

```
web/
├── src/
│   ├── lib/
│   │   ├── components/
│   │   │   ├── ui/           # Reusable UI components
│   │   │   │   ├── Button.svelte
│   │   │   │   ├── Input.svelte
│   │   │   │   ├── Select.svelte
│   │   │   │   └── Badge.svelte
│   │   │   └── Header.svelte  # App header with glass effect
│   │   ├── stores/           # Svelte stores
│   │   └── server/
│   │       ├── auth.ts       # Better Auth config
│   │       ├── db.ts         # Drizzle D1 setup
│   │       ├── schema.ts     # Database schema
│   │       └── cloudflare.ts # CF API client
│   ├── routes/
│   │   ├── login/            # OAuth login
│   │   ├── logout/           # Session termination
│   │   ├── dashboard/        # Stats overview
│   │   ├── zones/            # Zone listing
│   │   ├── purge/            # Cache purge
│   │   └── api/auth/         # Better Auth endpoints
│   ├── app.css               # Tailwind CSS
│   └── app.html              # HTML template
├── scripts/
│   └── dev.js                # Development server script
├── static/
│   └── favicon.svg
├── wrangler.toml.template    # Cloudflare config template
└── package.json
```

## 🛠️ Tech Stack

- **Framework**: SvelteKit 2.x with Svelte 5 (runes)
- **Styling**: Tailwind CSS 4
- **Auth**: Better Auth with Google OAuth
- **Database**: Cloudflare D1 with Drizzle ORM
- **Deployment**: Cloudflare Workers via adapter-cloudflare
- **Dev Server**: Vite 6 with HMR
