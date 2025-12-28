#!/usr/bin/env node

/**
 * CF Control - Deployment Script
 *
 * This script handles the complete deployment process:
 * 0. Update wrangler to latest version
 * 1. Load environment variables from .env
 * 2. Check/create D1 database
 * 3. Check/create KV namespace
 * 4. Update wrangler.toml with correct config
 * 5. Upload secrets to Cloudflare
 * 6. Run database migrations
 * 7. Build SvelteKit app
 * 8. Deploy worker
 */

import { execSync, spawnSync } from 'child_process'
import { readFileSync, writeFileSync, existsSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = resolve(__dirname, '..')
const WEB_DIR = resolve(ROOT_DIR, 'web')

// Colors for console output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
}

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`)
}

function logStep(step, message) {
  log(`\n${colors.bright}[${step}]${colors.reset} ${message}`, 'cyan')
}

function logSuccess(message) {
  log(`  ✓ ${message}`, 'green')
}

function logWarning(message) {
  log(`  ⚠ ${message}`, 'yellow')
}

function logError(message) {
  log(`  ✗ ${message}`, 'red')
}

function exec(command, options = {}) {
  try {
    return execSync(command, {
      cwd: options.cwd || ROOT_DIR,
      encoding: 'utf-8',
      stdio: options.silent ? 'pipe' : 'inherit',
      ...options,
    })
  } catch (error) {
    if (options.ignoreError) {
      return error.stdout || ''
    }
    throw error
  }
}

function execJson(command) {
  try {
    const output = execSync(command, {
      cwd: ROOT_DIR,
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    return JSON.parse(output)
  } catch (error) {
    logWarning(`execJson failed for "${command}": ${error.message}`)
    return null
  }
}

// Load .env file
function loadEnv() {
  const envPath = resolve(ROOT_DIR, '.env')

  if (!existsSync(envPath)) {
    logError('.env file not found!')
    log('  Please copy .env.example to .env and fill in your values:', 'yellow')
    log('  cp .env.example .env', 'yellow')
    process.exit(1)
  }

  const envContent = readFileSync(envPath, 'utf-8')
  const env = {}

  for (const line of envContent.split('\n')) {
    const trimmed = line.trim()
    if (trimmed && !trimmed.startsWith('#')) {
      const [key, ...valueParts] = trimmed.split('=')
      if (key && valueParts.length > 0) {
        env[key.trim()] = valueParts.join('=').trim()
      }
    }
  }

  return env
}

// Update wrangler in all directories
async function updateWrangler() {
  logStep('0/8', 'Updating wrangler to latest version...')

  const directories = [
    { name: 'root', path: ROOT_DIR },
    { name: 'web', path: WEB_DIR },
  ]

  for (const dir of directories) {
    try {
      exec('npm update wrangler', { cwd: dir.path, silent: true })
      logSuccess(`Updated wrangler in ${dir.name}`)
    } catch (error) {
      logWarning(`Failed to update wrangler in ${dir.name}: ${error.message}`)
    }
  }
}

// Check if D1 database exists, create if not
async function ensureDatabase(env) {
  logStep('2/8', 'Checking D1 database...')

  const dbName = env.D1_DATABASE_NAME || 'cf-control-db'
  let dbId = env.D1_DATABASE_ID

  // If database ID is already configured, verify it exists
  if (dbId) {
    logSuccess(`Using configured database ID: ${dbId}`)
    return dbId
  }

  // List existing databases
  const listOutput = execJson('wrangler d1 list --json')

  if (listOutput && Array.isArray(listOutput)) {
    const existingDb = listOutput.find(db => db.name === dbName)
    if (existingDb) {
      dbId = existingDb.uuid
      logSuccess(`Database "${dbName}" exists (ID: ${dbId})`)
      return dbId
    }
  }

  // Create database if not found
  logWarning(`Database "${dbName}" not found, creating...`)

  try {
    const createOutput = exec(`wrangler d1 create ${dbName}`, { silent: true })
    // Parse the database ID from output
    const match = createOutput.match(/database_id\s*=\s*"([^"]+)"/)
    if (match) {
      dbId = match[1]
      logSuccess(`Created database "${dbName}" (ID: ${dbId})`)
    }
  } catch (error) {
    // If creation failed because it already exists, try to get the ID again
    if (error.message.includes('already exists')) {
      logWarning('Database already exists, fetching ID...')
      const retryList = execJson('wrangler d1 list --json')
      if (retryList && Array.isArray(retryList)) {
        const db = retryList.find(d => d.name === dbName)
        if (db) {
          dbId = db.uuid
          logSuccess(`Found existing database (ID: ${dbId})`)
          return dbId
        }
      }
    }
    logError(`Failed to create database: ${error.message}`)
    process.exit(1)
  }

  return dbId
}

// Check if KV namespace exists, create if not
async function ensureKvNamespace(env) {
  logStep('3/8', 'Checking KV namespace...')

  const kvName = env.KV_NAMESPACE_NAME || 'cf-control-kv'
  let kvId = env.KV_NAMESPACE_ID
  let kvPreviewId = env.KV_NAMESPACE_PREVIEW_ID

  // If KV ID is already configured, use it
  if (kvId) {
    logSuccess(`Using configured KV namespace ID: ${kvId}`)
    return { kvId, kvPreviewId: kvPreviewId || kvId }
  }

  // List existing namespaces
  const listOutput = execJson('wrangler kv namespace list --json')

  if (listOutput && Array.isArray(listOutput)) {
    const existingKv = listOutput.find(kv => kv.title === kvName)
    if (existingKv) {
      kvId = existingKv.id
      logSuccess(`KV namespace "${kvName}" exists (ID: ${kvId})`)

      // Check for preview namespace
      const previewKv = listOutput.find(kv => kv.title === `${kvName}_preview`)
      kvPreviewId = previewKv?.id || kvId

      return { kvId, kvPreviewId }
    }
  }

  // Create namespace if not found
  logWarning(`KV namespace "${kvName}" not found, creating...`)

  try {
    const createOutput = exec(`wrangler kv namespace create ${kvName}`, { silent: true })
    const match = createOutput.match(/id\s*=\s*"([^"]+)"/)
    if (match) {
      kvId = match[1]
      logSuccess(`Created KV namespace "${kvName}" (ID: ${kvId})`)
    }

    // Create preview namespace
    try {
      const previewOutput = exec(`wrangler kv namespace create ${kvName} --preview`, { silent: true })
      const previewMatch = previewOutput.match(/id\s*=\s*"([^"]+)"/)
      if (previewMatch) {
        kvPreviewId = previewMatch[1]
        logSuccess(`Created preview KV namespace (ID: ${kvPreviewId})`)
      }
    } catch {
      kvPreviewId = kvId
    }
  } catch (error) {
    logError(`Failed to create KV namespace: ${error.message}`)
    process.exit(1)
  }

  return { kvId, kvPreviewId: kvPreviewId || kvId }
}

// Generate wrangler.toml from template
function generateWranglerConfig(env, dbId, kvId, kvPreviewId) {
  logStep('4/8', 'Generating wrangler.toml from template...')

  const templatePath = resolve(WEB_DIR, 'wrangler.toml.template')
  const outputPath = resolve(WEB_DIR, 'wrangler.toml')

  if (!existsSync(templatePath)) {
    logError('web/wrangler.toml.template not found!')
    process.exit(1)
  }

  let content = readFileSync(templatePath, 'utf-8')

  const replacements = {
    '{{D1_DATABASE_ID}}': dbId,
    '{{KV_NAMESPACE_ID}}': kvId,
    '{{KV_NAMESPACE_PREVIEW_ID}}': kvPreviewId,
    '{{BASE_URL}}': env.BASE_URL || 'http://localhost:5173',
    '{{ROUTES}}': env.BASE_URL
      ? `[[routes]]\npattern = "${new URL(env.BASE_URL).hostname}"\ncustom_domain = true`
      : '# No routes configured - set BASE_URL in .env',
  }

  for (const [placeholder, value] of Object.entries(replacements)) {
    content = content.replace(new RegExp(placeholder.replace(/[{}]/g, '\\$&'), 'g'), value)
  }

  writeFileSync(outputPath, content)
  logSuccess('Generated web/wrangler.toml')
}

// Upload secrets to worker
async function uploadSecrets(env) {
  logStep('5/8', 'Uploading secrets to Cloudflare...')

  const secrets = {
    GOOGLE_CLIENT_ID: env.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: env.GOOGLE_CLIENT_SECRET,
    BETTER_AUTH_SECRET: env.BETTER_AUTH_SECRET,
    ADMIN_EMAILS: env.ADMIN_EMAILS,
    CF_TOKENS: env.CF_TOKENS,
    RESEND_API_KEY: env.RESEND_API_KEY,
    FROM_EMAIL: env.FROM_EMAIL,
  }

  // Filter out empty/placeholder secrets
  const validSecrets = Object.entries(secrets).filter(
    ([, value]) => value && !value.includes('your_') && !value.includes('example')
  )

  if (validSecrets.length === 0) {
    logWarning('No valid secrets found to upload')
    logWarning('Please update .env with real secret values')
    return
  }

  for (const [key, value] of validSecrets) {
    try {
      const result = spawnSync('wrangler', ['secret', 'put', key, '--name', 'cf-control'], {
        cwd: WEB_DIR,
        input: value,
        encoding: 'utf-8',
        stdio: ['pipe', 'pipe', 'pipe'],
      })

      if (result.status === 0) {
        logSuccess(`Uploaded ${key}`)
      } else {
        logWarning(`Failed to upload ${key}: ${result.stderr}`)
      }
    } catch (error) {
      logWarning(`Failed to upload ${key}: ${error.message}`)
    }
  }
}

// Run database migrations
async function runMigrations() {
  logStep('6/8', 'Running database migrations...')

  try {
    exec('npm run db:migrate:prod', { cwd: ROOT_DIR })
    logSuccess('Migrations applied successfully')
  } catch (error) {
    logError(`Migration failed: ${error.message}`)
    process.exit(1)
  }
}

// Build and deploy worker
async function deployWorker() {
  logStep('7/8', 'Building SvelteKit app...')

  try {
    exec('npm run build', { cwd: WEB_DIR })
    logSuccess('Built SvelteKit app')
  } catch (error) {
    logError(`Build failed: ${error.message}`)
    process.exit(1)
  }

  logStep('8/8', 'Deploying to Cloudflare...')

  try {
    exec('wrangler deploy', { cwd: WEB_DIR })
    logSuccess('Deployed cf-control worker')
  } catch (error) {
    logError(`Deploy failed: ${error.message}`)
    process.exit(1)
  }
}

// Main deployment flow
async function main() {
  log('\n========================================', 'bright')
  log('  CF Control - Deployment Script', 'bright')
  log('========================================\n', 'bright')

  // Check for --skip-migrations flag
  const skipMigrations = process.argv.includes('--skip-migrations')

  // Update wrangler first
  await updateWrangler()

  // Step 1: Load environment
  logStep('1/8', 'Loading environment configuration...')
  const env = loadEnv()
  logSuccess('Loaded .env configuration')

  // Step 2: Ensure database exists
  const dbId = await ensureDatabase(env)

  // Step 3: Ensure KV namespace exists
  const { kvId, kvPreviewId } = await ensureKvNamespace(env)

  // Step 4: Generate wrangler config from template
  generateWranglerConfig(env, dbId, kvId, kvPreviewId)

  // Step 5: Upload secrets
  await uploadSecrets(env)

  // Step 6: Run migrations
  if (!skipMigrations) {
    await runMigrations()
  } else {
    logStep('6/8', 'Skipping migrations (--skip-migrations flag)')
  }

  // Steps 7-8: Build and deploy
  await deployWorker()

  log('\n========================================', 'bright')
  log('  Deployment Complete!', 'green')
  log('========================================\n', 'bright')

  if (env.BASE_URL) {
    log(`  CF Control: ${env.BASE_URL}`, 'cyan')
  }
  log('')
}

main().catch(error => {
  logError(`Deployment failed: ${error.message}`)
  process.exit(1)
})
