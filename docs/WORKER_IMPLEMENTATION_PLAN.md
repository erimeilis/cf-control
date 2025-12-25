# CF-Control Worker Implementation Plan

> **Research Date**: December 25, 2025

## Executive Summary

This document outlines the research findings and implementation plan for Phase 2 of cf-control: a Cloudflare Worker web interface for multi-account zone management and cache purging.

---

## Framework Comparison

### Option 1: Hono + React (sms-control pattern)

**Pros:**
- Proven pattern in production (sms-control)
- Ultrafast, built on Web Standards
- Native Cloudflare Workers support
- `@hono/react-renderer` for SSR
- Familiar React ecosystem
- Easy integration with Better Auth

**Cons:**
- React bundle size overhead (~40KB min+gzip)
- Virtual DOM runtime cost
- More boilerplate for simple UIs

**Bundle Size**: ~45-60KB (React + Hono)

### Option 2: SvelteKit + adapter-cloudflare

**Pros:**
- Svelte compiles away - no runtime overhead
- Smaller bundles (~10-15KB for similar app)
- Built-in routing, SSR, data loading
- Native `adapter-cloudflare` (GA as of April 2025)
- Reactive by default, less boilerplate
- Better DX for new projects

**Cons:**
- New framework to learn
- Different mental model (compiler vs runtime)
- Better Auth integration needs custom setup
- Less ecosystem compared to React

**Bundle Size**: ~15-25KB (Svelte compiled output)

### Option 3: TanStack Start + React

**Pros:**
- Full-stack framework with type-safe routing
- Built-in data loading/mutations
- Cloudflare Workers support via `@cloudflare/vite-plugin`
- Modern React patterns

**Cons:**
- Newer, less battle-tested
- More complex setup
- Heavier than Hono for simple apps
- React bundle overhead still applies

**Bundle Size**: ~50-70KB

### Recommendation: SvelteKit

**Rationale:**
1. **Learning opportunity** - You expressed interest in trying Svelte
2. **Performance** - Compiler-based approach = smaller bundles, faster runtime
3. **Cloudflare native** - `adapter-cloudflare` is GA and recommended
4. **Simpler for this use case** - Zone listing + cache purge is a good starter project
5. **Better Auth works** - Can integrate with SvelteKit server routes

---

## Authentication Strategy

### Approach: Better Auth + Google OAuth + Email Whitelist

Following the proven sms-control pattern with adaptations for SvelteKit.

### Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    SvelteKit App                        │
├─────────────────────────────────────────────────────────┤
│  /api/auth/*  →  Better Auth Handler                    │
│  /login       →  Google OAuth Button                    │
│  /dashboard   →  Protected (auth middleware)            │
│  /zones       →  Protected (zone listing)               │
│  /purge       →  Protected (cache purge)                │
├─────────────────────────────────────────────────────────┤
│                    Cloudflare Bindings                  │
│  D1 (sessions, users)  │  KV (rate limiting)            │
└─────────────────────────────────────────────────────────┘
```

### Access Control (from sms-control)

```typescript
// Two-tier admin system:
// 1. ADMIN_EMAILS env var - permanent admins (comma-separated)
// 2. admin_users D1 table - dynamic admins (can be added/removed)

const envAdmins = env.ADMIN_EMAILS.split(',').map(e => e.trim().toLowerCase())
const isEnvAdmin = envAdmins.includes(userEmail.toLowerCase())

// If not env admin, check database
if (!isEnvAdmin) {
  const dbAdmin = await db.select().from(adminUsers).where(eq(email, userEmail))
  isDbAdmin = !!dbAdmin
}
```

### Required Secrets

| Secret | Description |
|--------|-------------|
| `BETTER_AUTH_SECRET` | 32+ char secret for session encryption |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret |
| `ADMIN_EMAILS` | Comma-separated allowed admin emails |

### Database Schema

```sql
-- Better Auth tables (auto-generated)
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT,
  image TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  token TEXT UNIQUE NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  provider TEXT NOT NULL,
  provider_account_id TEXT NOT NULL,
  access_token TEXT,
  refresh_token TEXT,
  expires_at INTEGER,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Custom: Dynamic admin management
CREATE TABLE admin_users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  added_by TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
```

---

## SvelteKit + Cloudflare Setup

### Project Structure

```
cf-control-web/
├── src/
│   ├── routes/
│   │   ├── +layout.svelte         # App layout
│   │   ├── +layout.server.ts      # Auth check
│   │   ├── +page.svelte           # Home (redirect)
│   │   ├── login/
│   │   │   └── +page.svelte       # Login page
│   │   ├── dashboard/
│   │   │   └── +page.svelte       # Dashboard
│   │   ├── zones/
│   │   │   └── +page.svelte       # Zone listing
│   │   ├── purge/
│   │   │   └── +page.svelte       # Cache purge
│   │   └── api/
│   │       └── auth/
│   │           └── [...all]/
│   │               └── +server.ts # Better Auth handler
│   ├── lib/
│   │   ├── server/
│   │   │   ├── auth.ts            # Better Auth config
│   │   │   ├── db.ts              # Drizzle D1 setup
│   │   │   └── cloudflare.ts      # CF API client
│   │   └── components/
│   │       └── ui/                # UI components
│   └── app.d.ts                   # Type declarations
├── drizzle/
│   └── migrations/                # D1 migrations
├── static/                        # Static assets
├── svelte.config.js               # SvelteKit config
├── vite.config.ts                 # Vite config
├── wrangler.toml.template         # Wrangler template
├── .env.example                   # Environment template
└── package.json
```

### Key Configuration Files

**svelte.config.js**
```javascript
import adapter from '@sveltejs/adapter-cloudflare';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

export default {
  kit: {
    adapter: adapter({
      routes: {
        include: ['/*'],
        exclude: ['<all>']
      }
    })
  },
  preprocess: vitePreprocess()
};
```

**wrangler.toml.template**
```toml
name = "cf-control-web"
main = ".svelte-kit/cloudflare/_worker.js"
compatibility_date = "2025-12-25"
compatibility_flags = ["nodejs_compat"]

[vars]
BASE_URL = "${BASE_URL}"

[[d1_databases]]
binding = "DB"
database_name = "${D1_DATABASE_NAME}"
database_id = "${D1_DATABASE_ID}"

[[kv_namespaces]]
binding = "KV"
id = "${KV_NAMESPACE_ID}"

[assets]
binding = "ASSETS"
directory = ".svelte-kit/cloudflare"
```

**app.d.ts**
```typescript
import type { D1Database, KVNamespace } from '@cloudflare/workers-types';

declare global {
  namespace App {
    interface Platform {
      env: {
        DB: D1Database;
        KV: KVNamespace;
        BASE_URL: string;
        BETTER_AUTH_SECRET: string;
        GOOGLE_CLIENT_ID: string;
        GOOGLE_CLIENT_SECRET: string;
        ADMIN_EMAILS: string;
        // Cloudflare account tokens stored as secrets
        CF_TOKENS: string; // JSON array of {name, token}
      };
    }
  }
}

export {};
```

---

## Cloudflare API Integration

### Token Management

Store multiple Cloudflare account tokens as a JSON secret:

```typescript
// CF_TOKENS secret format:
[
  { "name": "Personal", "token": "xxx" },
  { "name": "Client A", "token": "yyy" }
]

// Usage in SvelteKit
export async function load({ platform }) {
  const tokens = JSON.parse(platform.env.CF_TOKENS || '[]');
  // Use tokens to query Cloudflare API
}
```

### API Client (src/lib/server/cloudflare.ts)

```typescript
import Cloudflare from 'cloudflare';

export interface AccountConfig {
  name: string;
  token: string;
}

export async function listZonesForAccount(account: AccountConfig) {
  const client = new Cloudflare({ apiToken: account.token });
  const zones = [];

  for await (const zone of client.zones.list()) {
    zones.push({
      id: zone.id,
      name: zone.name,
      status: zone.status,
      plan: zone.plan?.name,
      account: account.name
    });
  }

  return zones;
}

export async function purgeCache(
  token: string,
  zoneId: string,
  options: { purgeAll?: boolean; urls?: string[] }
) {
  const client = new Cloudflare({ apiToken: token });

  if (options.purgeAll) {
    return client.cache.purge({ zone_id: zoneId, purge_everything: true });
  }

  if (options.urls) {
    return client.cache.purge({ zone_id: zoneId, files: options.urls });
  }
}
```

---

## UI Design

### Technology Stack

| Component | Choice | Rationale |
|-----------|--------|-----------|
| CSS Framework | Tailwind CSS 4 | Utility-first, small bundles |
| Component Library | shadcn-svelte | Accessible, customizable |
| Icons | Tabler Icons | Consistent, lightweight |
| Theme | Dark mode default | Developer preference |

### Key Pages

1. **Login** - Google OAuth button, error messages
2. **Dashboard** - Account overview, quick stats
3. **Zones** - Filterable table with account/status columns
4. **Purge** - Zone selector, purge type (all/URLs), confirmation

### Component Patterns

```svelte
<!-- Example: Zone card component -->
<script lang="ts">
  export let zone: { id: string; name: string; status: string; plan: string };
</script>

<div class="rounded-lg border bg-card p-4">
  <h3 class="font-semibold">{zone.name}</h3>
  <div class="mt-2 flex gap-2">
    <span class="badge">{zone.status}</span>
    <span class="badge variant-soft">{zone.plan}</span>
  </div>
</div>
```

---

## Implementation Phases

### Phase 2.1: Project Setup (Day 1)
- [ ] Initialize SvelteKit project with adapter-cloudflare
- [ ] Configure Tailwind CSS 4
- [ ] Set up wrangler.toml template system
- [ ] Create D1 database and KV namespace
- [ ] Configure dev environment (.env, .dev.vars)

### Phase 2.2: Authentication (Day 2)
- [ ] Implement Better Auth with Google OAuth
- [ ] Create login page with Google button
- [ ] Add email whitelist middleware
- [ ] Set up session management
- [ ] Create admin management (add/remove admins)

### Phase 2.3: Zone Management (Day 3)
- [ ] Implement Cloudflare API client
- [ ] Create zones listing page
- [ ] Add account/status filtering
- [ ] Implement zone search

### Phase 2.4: Cache Purge (Day 4)
- [ ] Create purge interface
- [ ] Implement purge all functionality
- [ ] Implement URL-specific purge
- [ ] Add confirmation dialogs
- [ ] Show purge results/errors

### Phase 2.5: Polish & Deploy (Day 5)
- [ ] Error handling and loading states
- [ ] Responsive design
- [ ] Deploy scripts (following CLOUDFLARE_STANDARDS.md)
- [ ] Documentation and README

---

## Dependencies

### Production Dependencies

```json
{
  "dependencies": {
    "cloudflare": "^5.2.0",
    "better-auth": "^1.3.4",
    "drizzle-orm": "^0.38.3",
    "@tailwindcss/vite": "^4.1.0",
    "tailwindcss": "^4.1.0"
  }
}
```

### Dev Dependencies

```json
{
  "devDependencies": {
    "@sveltejs/adapter-cloudflare": "^6.0.0",
    "@sveltejs/kit": "^2.21.0",
    "@sveltejs/vite-plugin-svelte": "^5.0.0",
    "@cloudflare/workers-types": "^4.20251225.0",
    "drizzle-kit": "^0.30.3",
    "svelte": "^5.37.0",
    "typescript": "^5.9.3",
    "vite": "^6.3.0",
    "wrangler": "^4.54.0"
  }
}
```

---

## Security Considerations

1. **Token Storage**: CF account tokens stored as Cloudflare secrets, never in code
2. **Session Security**: Better Auth handles secure cookie settings
3. **CSRF Protection**: Built into Better Auth
4. **Email Whitelist**: Two-tier (env + database) for flexibility
5. **Rate Limiting**: KV-backed rate limiting via Better Auth plugin

---

## Alternatives Considered

### Why Not Hono + React?

While proven in sms-control, we chose SvelteKit for:
- Learning a new framework (user request)
- Smaller bundle sizes for simple CRUD app
- Native Cloudflare adapter is mature

### Why Not TanStack Start?

- Adds complexity without significant benefit for this use case
- Still carries React runtime overhead
- Less mature Cloudflare integration

### Why Not OpenNext (Next.js)?

- Overkill for this project scope
- Heavier framework
- SvelteKit is simpler for Cloudflare Workers

---

## References

- [SvelteKit Cloudflare Adapter](https://svelte.dev/docs/kit/adapter-cloudflare)
- [Better Auth Documentation](https://www.better-auth.com)
- [Better Auth Cloudflare](https://github.com/zpg6/better-auth-cloudflare)
- [Cloudflare Workers TypeScript](https://developers.cloudflare.com/workers/)
- [sms-control Reference](file:///Volumes/Annette/IdeaProjects/sms-control)
