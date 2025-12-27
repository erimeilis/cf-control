#!/usr/bin/env node

/**
 * CF Control - Setup Script
 *
 * Initializes environment files for development and production:
 * 1. Generates BETTER_AUTH_SECRET
 * 2. Reads CF tokens from ~/.cf-control.yaml
 * 3. Creates .env and .env.local files
 */

import { readFileSync, writeFileSync, existsSync } from 'fs'
import { resolve } from 'path'
import { homedir } from 'os'
import { randomBytes } from 'crypto'

// Colors for console output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  dim: '\x1b[2m',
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

// Generate a secure random secret
function generateSecret(length = 32) {
  return randomBytes(length).toString('base64')
}

// Parse YAML-like config (simple parser for cf-control.yaml)
function parseCfControlConfig(content) {
  const accounts = []
  const lines = content.split('\n')

  let inAccounts = false
  let currentAccount = null

  for (const line of lines) {
    const trimmed = line.trim()

    if (trimmed === 'accounts:') {
      inAccounts = true
      continue
    }

    if (inAccounts) {
      // Check for new account entry
      if (trimmed.startsWith('- name:')) {
        if (currentAccount) {
          accounts.push(currentAccount)
        }
        currentAccount = { name: trimmed.replace('- name:', '').trim() }
      } else if (trimmed.startsWith('name:') && line.startsWith('  -')) {
        if (currentAccount) {
          accounts.push(currentAccount)
        }
        currentAccount = { name: trimmed.replace('name:', '').trim() }
      } else if (trimmed.startsWith('token:') && currentAccount) {
        let token = trimmed.replace('token:', '').trim()
        // Handle environment variable references
        if (token.startsWith('${') && token.endsWith('}')) {
          const envVar = token.slice(2, -1)
          token = process.env[envVar] || `\${${envVar}}`
        }
        currentAccount.token = token
      } else if (!trimmed.startsWith('-') && !trimmed.startsWith('token:') && !trimmed.startsWith('name:') && trimmed.includes(':') && !line.startsWith('  ')) {
        // We've left the accounts section
        if (currentAccount) {
          accounts.push(currentAccount)
          currentAccount = null
        }
        inAccounts = false
      }
    }
  }

  // Don't forget the last account
  if (currentAccount) {
    accounts.push(currentAccount)
  }

  return accounts
}

// Read existing env file and parse into object
function parseEnvFile(content) {
  const env = {}
  for (const line of content.split('\n')) {
    const trimmed = line.trim()
    if (trimmed && !trimmed.startsWith('#')) {
      const eqIndex = trimmed.indexOf('=')
      if (eqIndex > 0) {
        const key = trimmed.slice(0, eqIndex).trim()
        const value = trimmed.slice(eqIndex + 1).trim()
        env[key] = value
      }
    }
  }
  return env
}

// Main setup function
async function main() {
  log('\n' + '═'.repeat(50), 'bright')
  log('  CF Control - Setup Script', 'cyan')
  log('═'.repeat(50) + '\n', 'bright')

  const rootDir = resolve(import.meta.dirname, '..')

  // Step 1: Generate BETTER_AUTH_SECRET
  logStep('1/4', 'Generating BETTER_AUTH_SECRET...')
  const secret = generateSecret(32)
  logSuccess(`Generated secret: ${secret.slice(0, 10)}...`)

  // Step 2: Read CF tokens from env var or ~/.cf-control.yaml
  logStep('2/4', 'Reading Cloudflare tokens...')

  let cfTokens = []

  // First, check CLOUDFLARE_API_TOKEN env var (used by CLI)
  const envToken = process.env.CLOUDFLARE_API_TOKEN
  if (envToken) {
    cfTokens.push({ name: 'default', token: envToken })
    logSuccess('Found CLOUDFLARE_API_TOKEN in environment')
  }

  // Also check ~/.cf-control.yaml for additional accounts
  const cfConfigPath = resolve(homedir(), '.cf-control.yaml')
  if (existsSync(cfConfigPath)) {
    try {
      const configContent = readFileSync(cfConfigPath, 'utf-8')
      const accounts = parseCfControlConfig(configContent)

      if (accounts.length > 0) {
        // Add accounts that aren't already in the list
        for (const acc of accounts.filter(a => a.name && a.token)) {
          if (!cfTokens.some(t => t.token === acc.token)) {
            cfTokens.push(acc)
          }
        }
        logSuccess(`Found ${accounts.length} account(s) in ~/.cf-control.yaml`)
      }
    } catch (error) {
      logWarning(`Failed to parse ~/.cf-control.yaml: ${error.message}`)
    }
  }

  if (cfTokens.length === 0) {
    logWarning('No Cloudflare tokens found')
    log('     Set CLOUDFLARE_API_TOKEN or create ~/.cf-control.yaml', 'dim')
  } else {
    logSuccess(`Total: ${cfTokens.length} account(s) configured`)
  }

  const cfTokensJson = JSON.stringify(cfTokens)

  // Step 3: Create/update .env.local (development)
  logStep('3/4', 'Creating .env.local (development)...')

  const envLocalPath = resolve(rootDir, '.env.local')
  let envLocal = {}

  if (existsSync(envLocalPath)) {
    envLocal = parseEnvFile(readFileSync(envLocalPath, 'utf-8'))
    logSuccess('Updating existing .env.local')
  }

  // Set values (preserve existing if set, except for generated secret)
  envLocal.BASE_URL = envLocal.BASE_URL || 'http://localhost:5173'
  envLocal.GOOGLE_CLIENT_ID = envLocal.GOOGLE_CLIENT_ID || ''
  envLocal.GOOGLE_CLIENT_SECRET = envLocal.GOOGLE_CLIENT_SECRET || ''
  envLocal.BETTER_AUTH_SECRET = secret // Always regenerate
  envLocal.ADMIN_EMAILS = envLocal.ADMIN_EMAILS || ''
  envLocal.CF_TOKENS = cfTokensJson

  const envLocalContent = `# CF Control - Local Development Configuration
# Generated by: npm run setup

# Application URL (localhost for dev)
BASE_URL=${envLocal.BASE_URL}

# Google OAuth (https://console.cloud.google.com/apis/credentials)
GOOGLE_CLIENT_ID=${envLocal.GOOGLE_CLIENT_ID}
GOOGLE_CLIENT_SECRET=${envLocal.GOOGLE_CLIENT_SECRET}

# Session encryption secret (auto-generated)
BETTER_AUTH_SECRET=${envLocal.BETTER_AUTH_SECRET}

# Comma-separated list of admin email addresses
ADMIN_EMAILS=${envLocal.ADMIN_EMAILS}

# Cloudflare API tokens (imported from ~/.cf-control.yaml)
CF_TOKENS=${envLocal.CF_TOKENS}
`

  writeFileSync(envLocalPath, envLocalContent)
  logSuccess('Created .env.local')

  // Step 4: Create/update .env (production)
  logStep('4/4', 'Creating .env (production)...')

  const envPath = resolve(rootDir, '.env')
  let env = {}

  if (existsSync(envPath)) {
    env = parseEnvFile(readFileSync(envPath, 'utf-8'))
    logSuccess('Updating existing .env')
  }

  // Set values (preserve existing if set)
  env.D1_DATABASE_ID = env.D1_DATABASE_ID || ''
  env.KV_NAMESPACE_ID = env.KV_NAMESPACE_ID || ''
  env.KV_NAMESPACE_PREVIEW_ID = env.KV_NAMESPACE_PREVIEW_ID || ''
  env.BASE_URL = env.BASE_URL || 'https://cf-control.example.com'
  env.GOOGLE_CLIENT_ID = env.GOOGLE_CLIENT_ID || envLocal.GOOGLE_CLIENT_ID || ''
  env.GOOGLE_CLIENT_SECRET = env.GOOGLE_CLIENT_SECRET || envLocal.GOOGLE_CLIENT_SECRET || ''
  env.BETTER_AUTH_SECRET = secret // Same secret for both
  env.ADMIN_EMAILS = env.ADMIN_EMAILS || envLocal.ADMIN_EMAILS || ''
  env.CF_TOKENS = cfTokensJson

  const envContent = `# CF Control - Production Configuration
# Generated by: npm run setup

# Cloudflare Resource IDs (auto-created by deploy script if empty)
D1_DATABASE_ID=${env.D1_DATABASE_ID}
KV_NAMESPACE_ID=${env.KV_NAMESPACE_ID}
KV_NAMESPACE_PREVIEW_ID=${env.KV_NAMESPACE_PREVIEW_ID}

# Application URL (used for OAuth callbacks and custom domain)
# This domain will be configured as custom domain for the worker
BASE_URL=${env.BASE_URL}

# Google OAuth (https://console.cloud.google.com/apis/credentials)
GOOGLE_CLIENT_ID=${env.GOOGLE_CLIENT_ID}
GOOGLE_CLIENT_SECRET=${env.GOOGLE_CLIENT_SECRET}

# Session encryption secret (auto-generated, same as .env.local)
BETTER_AUTH_SECRET=${env.BETTER_AUTH_SECRET}

# Comma-separated list of admin email addresses
ADMIN_EMAILS=${env.ADMIN_EMAILS}

# Cloudflare API tokens (imported from ~/.cf-control.yaml)
CF_TOKENS=${env.CF_TOKENS}
`

  writeFileSync(envPath, envContent)
  logSuccess('Created .env')

  // Summary
  log('\n' + '═'.repeat(50), 'bright')
  log('  Setup Complete!', 'green')
  log('═'.repeat(50), 'bright')
  log('')
  log('  Next steps:', 'cyan')
  log('  1. Add your Google OAuth credentials to .env.local', 'dim')
  log('  2. Add your email to ADMIN_EMAILS', 'dim')
  log('  3. Run: npm run dev', 'dim')
  log('')

  if (cfTokens.length === 0) {
    log('  Note: No CF tokens found. Add them to CF_TOKENS in .env files', 'yellow')
    log('  Format: [{"name":"Account","token":"token_here"}]', 'dim')
  }

  log('')
}

main().catch(error => {
  logError(`Setup failed: ${error.message}`)
  process.exit(1)
})
