#!/usr/bin/env node

/**
 * CF Control - Development Script
 *
 * This script handles the local development environment:
 * 0. Update wrangler to latest version
 * 1. Load environment variables from .env.local
 * 2. Generate wrangler.toml from template
 * 3. Generate .dev.vars file
 * 4. Kill existing processes on port
 * 5. Apply migrations to local D1
 * 6. Start SvelteKit dev server with wrangler
 */

import { spawn, execSync } from 'child_process'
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
  dim: '\x1b[2m',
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

const PORT = 5173

// Load .env.local file
function loadLocalEnv() {
  logStep('1', 'Loading environment configuration')

  const envPath = resolve(ROOT_DIR, '.env.local')
  if (!existsSync(envPath)) {
    logWarning('No .env.local file found')
    log('     Copy .env.local.example to .env.local and fill in your values', 'dim')
    return null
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

  logSuccess('Loaded .env.local configuration')
  return env
}

// Generate wrangler.toml from template for local dev
function generateWranglerConfig(env) {
  logStep('2', 'Generating wrangler.toml from template')

  const templatePath = resolve(WEB_DIR, 'wrangler.toml.template')
  const outputPath = resolve(WEB_DIR, 'wrangler.toml')

  if (!existsSync(templatePath)) {
    log('  ✗ Template not found: web/wrangler.toml.template', 'red')
    process.exit(1)
  }

  let content = readFileSync(templatePath, 'utf-8')

  const replacements = {
    '{{D1_DATABASE_ID}}': 'local-dev-placeholder',
    '{{KV_NAMESPACE_ID}}': 'local-dev-kv-placeholder',
    '{{KV_NAMESPACE_PREVIEW_ID}}': 'local-dev-kv-preview-placeholder',
    '{{BASE_URL}}': env?.BASE_URL || `http://localhost:${PORT}`,
    '{{ROUTES}}': '# Routes not needed for local dev',
  }

  for (const [placeholder, value] of Object.entries(replacements)) {
    const regex = new RegExp(placeholder.replace(/[{}]/g, '\\$&'), 'g')
    content = content.replace(regex, value)
  }

  writeFileSync(outputPath, content)
  logSuccess('Generated web/wrangler.toml')
}

// Generate .dev.vars file from environment
function generateDevVars(env) {
  if (!env) return

  logStep('3', 'Generating .dev.vars file')

  const devVars = `# Auto-generated from .env.local - DO NOT EDIT
BASE_URL=${env.BASE_URL || `http://localhost:${PORT}`}
GOOGLE_CLIENT_ID=${env.GOOGLE_CLIENT_ID || ''}
GOOGLE_CLIENT_SECRET=${env.GOOGLE_CLIENT_SECRET || ''}
BETTER_AUTH_SECRET=${env.BETTER_AUTH_SECRET || 'dev-secret-change-in-production'}
ADMIN_EMAILS=${env.ADMIN_EMAILS || ''}
CF_TOKENS=${env.CF_TOKENS || '[]'}
`

  writeFileSync(resolve(WEB_DIR, '.dev.vars'), devVars)
  logSuccess('Generated web/.dev.vars')
}

// Kill any existing processes on port
async function killExistingProcesses() {
  logStep('4', 'Checking for existing processes')

  return new Promise((resolve) => {
    try {
      const lsofProcess = spawn('lsof', [`-ti:${PORT}`], { stdio: 'pipe' })
      let pids = ''

      lsofProcess.stdout.on('data', (data) => {
        pids += data.toString()
      })

      lsofProcess.on('close', async () => {
        const pidList = pids.trim().split('\n').filter(pid => pid)
        if (pidList.length > 0) {
          for (const pid of pidList) {
            log(`  → Killed process (PID ${pid}) on port ${PORT}`, 'yellow')
            try {
              spawn('kill', ['-9', pid], { stdio: 'inherit' })
            } catch (e) {
              // Process might already be dead
            }
          }
          // Wait for processes to die
          await new Promise(r => setTimeout(r, 1500))
        }
        logSuccess('Port cleared')
        resolve()
      })

      lsofProcess.on('error', () => {
        logSuccess('Port is free')
        resolve()
      })
    } catch (e) {
      logSuccess('Port is free')
      resolve()
    }
  })
}

// Apply migrations to local D1
async function applyMigrations() {
  logStep('5', 'Applying database migrations')

  return new Promise((resolve) => {
    try {
      execSync('npm run db:migrate', { cwd: ROOT_DIR, stdio: 'inherit' })
      logSuccess('Migrations applied')
      resolve()
    } catch (error) {
      logWarning(`Migration warning: ${error.message}`)
      resolve() // Continue anyway - migrations might already be applied
    }
  })
}

// Start development server
function startDevServer() {
  logStep('6', 'Starting development server')

  const devProcess = spawn('npm', ['run', 'dev'], {
    cwd: WEB_DIR,
    stdio: ['inherit', 'pipe', 'pipe'],
    shell: true,
  })

  let ready = false

  devProcess.stdout.on('data', (data) => {
    const text = data.toString()
    if (!ready && (text.includes('localhost') || text.includes('Ready'))) {
      ready = true
      log('\n' + '═'.repeat(50), 'bright')
      log('  Development Environment Ready!', 'green')
      log('═'.repeat(50), 'bright')
      log('')
      log(`  CF Control: http://localhost:${PORT}`, 'cyan')
      log('')
      log('  Database: .wrangler/ (local D1)', 'dim')
      log('')
      log('═'.repeat(50), 'bright')
      log('  Press Ctrl+C to stop', 'yellow')
      log('═'.repeat(50) + '\n', 'bright')
    }
    process.stdout.write(`${colors.blue}[DEV]${colors.reset} ${text}`)
  })

  devProcess.stderr.on('data', (data) => {
    process.stderr.write(`${colors.blue}[DEV]${colors.reset} ${data}`)
  })

  // Show banner after timeout if not detected
  setTimeout(() => {
    if (!ready) {
      ready = true
      log('\n' + '═'.repeat(50), 'bright')
      log('  Development server starting...', 'yellow')
      log(`  CF Control: http://localhost:${PORT}`, 'cyan')
      log('═'.repeat(50) + '\n', 'bright')
    }
  }, 10000)

  // Handle process cleanup
  process.on('SIGINT', () => {
    log('\n' + '─'.repeat(50), 'dim')
    log('  Shutting down...', 'yellow')
    devProcess.kill('SIGTERM')
    setTimeout(() => process.exit(0), 1000)
  })

  devProcess.on('close', (code) => {
    if (code !== 0 && code !== null) {
      log(`\n  ✗ Dev server exited with code ${code}`, 'red')
    }
    process.exit(code || 0)
  })
}

// Update wrangler
function updateWrangler() {
  logStep('0', 'Updating wrangler to latest version')

  const directories = [
    { name: 'root', path: ROOT_DIR },
    { name: 'web', path: WEB_DIR },
  ]

  for (const dir of directories) {
    try {
      execSync('npm update wrangler', { cwd: dir.path, stdio: 'pipe' })
      logSuccess(`Updated wrangler in ${dir.name}`)
    } catch (error) {
      logWarning(`Failed to update wrangler in ${dir.name}`)
    }
  }
}

// Check if we're in the right directory
try {
  const pkg = JSON.parse(readFileSync(resolve(ROOT_DIR, 'package.json'), 'utf8'))
  if (pkg.name !== 'cf-control') {
    throw new Error('Wrong directory')
  }
} catch (error) {
  log('✗ This script must be run from the project root directory.', 'red')
  log(`  Current directory: ${process.cwd()}`, 'dim')
  process.exit(1)
}

// Main execution flow
async function main() {
  log('\n' + '═'.repeat(50), 'bright')
  log('  CF Control - Development Environment', 'cyan')
  log('═'.repeat(50) + '\n', 'bright')

  // Step 0: Update wrangler
  updateWrangler()

  // Step 1: Load local environment
  const localEnv = loadLocalEnv()

  // Step 2: Generate wrangler.toml from template
  generateWranglerConfig(localEnv)

  // Step 3: Generate .dev.vars file
  generateDevVars(localEnv)

  // Step 4: Kill existing processes
  await killExistingProcesses()

  // Step 5: Apply migrations
  await applyMigrations()

  // Step 6: Start dev server
  startDevServer()
}

main()
