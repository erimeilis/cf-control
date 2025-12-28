#!/usr/bin/env node

/**
 * CF Control - Database Migration Script
 *
 * Applies D1 migrations.
 *
 * Usage:
 *   npm run db:migrate        - Apply to local D1
 *   npm run db:migrate:prod   - Apply to production D1
 */

import { execSync } from 'child_process'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = resolve(__dirname, '..')
const WEB_DIR = resolve(ROOT_DIR, 'web')
const PERSIST_DIR = resolve(ROOT_DIR, '.wrangler/state')

// Colors for console output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
}

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`)
}

function logSuccess(message) {
  log(`  ✓ ${message}`, 'green')
}

function logError(message) {
  log(`  ✗ ${message}`, 'red')
}

const isLocal = process.argv.includes('--local')
const isPreview = process.argv.includes('--preview')

async function main() {
  log('\n' + '═'.repeat(50), 'bright')
  log('  CF Control - Database Migrations', 'cyan')
  log('═'.repeat(50) + '\n', 'bright')

  const env = isLocal ? 'local' : isPreview ? 'preview' : 'production'
  log(`  Environment: ${env}`, 'cyan')

  try {
    // For local dev, use --persist-to to match the shared state directory
    const flags = isLocal
      ? `--local --persist-to "${PERSIST_DIR}"`
      : isPreview
        ? '--preview'
        : '--remote'

    log(`\n  Applying migrations...`, 'cyan')
    execSync(
      `wrangler d1 migrations apply cf-control-db ${flags}`,
      {
        cwd: WEB_DIR,
        stdio: 'inherit',
      }
    )

    logSuccess('Migrations applied successfully')
  } catch (error) {
    logError(`Migration failed: ${error.message}`)
    process.exit(1)
  }

  log('')
}

main()
