#!/usr/bin/env node

/**
 * CF Control - Development Script
 *
 * This script handles the local development environment:
 * 0. Update wrangler to latest version
 * 1. Load environment variables from .env.local
 * 2. Generate wrangler.toml from templates
 * 3. Generate .dev.vars files
 * 4. Kill existing processes on ports
 * 5. Apply migrations to local D1
 * 6. Start vite build --watch for hot reload
 * 7. Start SINGLE wrangler dev with BOTH workers (required for queues to work)
 *
 * Key: Queues only work locally when both workers run in the SAME wrangler process.
 * See: https://developers.cloudflare.com/queues/configuration/local-development/
 */

import { spawn, execSync } from 'child_process'
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = resolve(__dirname, '..')
const WEB_DIR = resolve(ROOT_DIR, 'web')
const SCHEDULER_DIR = resolve(ROOT_DIR, 'scheduler')
const PERSIST_DIR = resolve(ROOT_DIR, '.wrangler/state')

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

function logError(message) {
  log(`  ✗ ${message}`, 'red')
}

const PORT = 5173
const SCHEDULER_PORT = 5174

// Track child processes for cleanup
const childProcesses = []

function cleanup() {
  log('\n' + '─'.repeat(55), 'dim')
  log('  Shutting down all workers...', 'yellow')
  for (const proc of childProcesses) {
    if (proc && !proc.killed) {
      proc.kill('SIGTERM')
    }
  }
  setTimeout(() => process.exit(0), 1000)
}

process.on('SIGINT', cleanup)
process.on('SIGTERM', cleanup)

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
  logStep('2', 'Generating wrangler.toml from templates')

  const templatePath = resolve(WEB_DIR, 'wrangler.toml.template')
  const outputPath = resolve(WEB_DIR, 'wrangler.toml')

  if (!existsSync(templatePath)) {
    logError('Template not found: web/wrangler.toml.template')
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

  // Also generate scheduler worker's wrangler.toml
  const schedulerTemplatePath = resolve(SCHEDULER_DIR, 'wrangler.toml.template')
  const schedulerOutputPath = resolve(SCHEDULER_DIR, 'wrangler.toml')

  if (existsSync(schedulerTemplatePath)) {
    let schedulerContent = readFileSync(schedulerTemplatePath, 'utf-8')

    const schedulerReplacements = {
      '{{D1_DATABASE_ID}}': 'local-dev-placeholder',
      '{{BASE_URL}}': env?.BASE_URL || `http://localhost:${PORT}`,
    }

    for (const [placeholder, value] of Object.entries(schedulerReplacements)) {
      const regex = new RegExp(placeholder.replace(/[{}]/g, '\\$&'), 'g')
      schedulerContent = schedulerContent.replace(regex, value)
    }

    writeFileSync(schedulerOutputPath, schedulerContent)
    logSuccess('Generated scheduler/wrangler.toml')
  }
}

// Generate .dev.vars file from environment
function generateDevVars(env) {
  if (!env) return

  logStep('3', 'Generating .dev.vars files')

  // All secrets needed by both workers (wrangler reads from CWD which is ROOT_DIR)
  const rootDevVars = `# Auto-generated from .env.local - DO NOT EDIT
# This file is read by wrangler when running multi-worker dev mode
BASE_URL=${env.BASE_URL || `http://localhost:${PORT}`}
GOOGLE_CLIENT_ID=${env.GOOGLE_CLIENT_ID || ''}
GOOGLE_CLIENT_SECRET=${env.GOOGLE_CLIENT_SECRET || ''}
BETTER_AUTH_SECRET=${env.BETTER_AUTH_SECRET || 'dev-secret-change-in-production'}
ADMIN_EMAILS=${env.ADMIN_EMAILS || ''}
CF_TOKENS=${env.CF_TOKENS || '[]'}
RESEND_API_KEY=${env.RESEND_API_KEY || ''}
FROM_EMAIL=${env.FROM_EMAIL || ''}
`

  // Write to root directory (where wrangler runs from in multi-worker mode)
  writeFileSync(resolve(ROOT_DIR, '.dev.vars'), rootDevVars)
  logSuccess('Generated .dev.vars (root)')

  // Also write to individual worker directories for standalone dev
  writeFileSync(resolve(WEB_DIR, '.dev.vars'), rootDevVars)
  logSuccess('Generated web/.dev.vars')

  const schedulerDevVars = `# Auto-generated from .env.local - DO NOT EDIT
BASE_URL=${env.BASE_URL || `http://localhost:${PORT}`}
CF_TOKENS=${env.CF_TOKENS || '[]'}
RESEND_API_KEY=${env.RESEND_API_KEY || ''}
FROM_EMAIL=${env.FROM_EMAIL || ''}
`

  if (existsSync(SCHEDULER_DIR)) {
    writeFileSync(resolve(SCHEDULER_DIR, '.dev.vars'), schedulerDevVars)
    logSuccess('Generated scheduler/.dev.vars')
  }
}

// Kill any existing processes on ports
async function killExistingProcesses() {
  logStep('4', 'Checking for existing processes')

  const ports = [PORT, SCHEDULER_PORT]

  for (const port of ports) {
    try {
      const result = execSync(`lsof -ti:${port}`, { stdio: 'pipe' }).toString().trim()
      if (result) {
        const pids = result.split('\n').filter(pid => pid)
        for (const pid of pids) {
          log(`  → Killing process (PID ${pid}) on port ${port}`, 'yellow')
          try {
            execSync(`kill -9 ${pid}`, { stdio: 'pipe' })
          } catch (e) {
            // Process might already be dead
          }
        }
      }
    } catch (e) {
      // No process on this port
    }
  }

  // Wait for processes to die
  await new Promise(r => setTimeout(r, 1000))
  logSuccess('Ports cleared')
}

// Apply migrations to local D1
async function applyMigrations() {
  logStep('5', 'Applying database migrations')

  return new Promise((resolvePromise) => {
    try {
      execSync('npm run db:migrate', { cwd: ROOT_DIR, stdio: 'inherit' })
      logSuccess('Migrations applied')
      resolvePromise()
    } catch (error) {
      logWarning(`Migration warning: ${error.message}`)
      resolvePromise() // Continue anyway - migrations might already be applied
    }
  })
}

// Start vite build --watch for hot reload
function startViteBuildWatch() {
  logStep('6', 'Starting vite build --watch for hot reload')

  return new Promise((resolvePromise, reject) => {
    const vite = spawn('npx', ['vite', 'build', '--watch'], {
      cwd: WEB_DIR,
      stdio: ['inherit', 'pipe', 'pipe'],
      shell: true,
    })

    childProcesses.push(vite)

    let buildComplete = false

    vite.stdout.on('data', (data) => {
      const output = data.toString()
      process.stdout.write(`${colors.dim}[VITE]${colors.reset} ${output}`)

      // Detect when build is complete
      if (!buildComplete && output.includes('built in')) {
        buildComplete = true
        logSuccess('Initial build complete')
        resolvePromise(vite)
      }
    })

    vite.stderr.on('data', (data) => {
      process.stderr.write(`${colors.dim}[VITE]${colors.reset} ${data}`)
    })

    vite.on('error', (error) => {
      logError(`Vite error: ${error.message}`)
      reject(error)
    })

    vite.on('exit', (code) => {
      if (!buildComplete) {
        reject(new Error(`Vite exited with code ${code}`))
      }
    })

    // Timeout after 60 seconds
    setTimeout(() => {
      if (!buildComplete) {
        reject(new Error('Vite build timed out'))
      }
    }, 60000)
  })
}

// Start BOTH workers with a SINGLE wrangler command (required for queues to work)
function startWranglerMultiWorker() {
  logStep('7', 'Starting wrangler with both workers (queues enabled)')

  // Ensure persist directory exists
  if (!existsSync(PERSIST_DIR)) {
    mkdirSync(PERSIST_DIR, { recursive: true })
  }

  // Run wrangler with BOTH config files - this enables queue communication
  // See: https://developers.cloudflare.com/queues/configuration/local-development/
  const wranglerArgs = [
    'wrangler', 'dev',
    '-c', resolve(WEB_DIR, 'wrangler.toml'),
    '-c', resolve(SCHEDULER_DIR, 'wrangler.toml'),
    '--persist-to', PERSIST_DIR,
    '--test-scheduled',
  ]

  log(`  Command: npx ${wranglerArgs.join(' ')}`, 'dim')

  const wrangler = spawn('npx', wranglerArgs, {
    cwd: ROOT_DIR,
    stdio: ['inherit', 'pipe', 'pipe'],
    shell: true,
  })

  childProcesses.push(wrangler)

  let ready = false

  wrangler.stdout.on('data', (data) => {
    const text = data.toString()

    // Detect when ready
    if (!ready && (text.includes('Ready') || text.includes('Listening'))) {
      ready = true
      log('\n' + '═'.repeat(60), 'bright')
      log('  Development Environment Ready!', 'green')
      log('═'.repeat(60), 'bright')
      log('')
      log(`  CF Control (web):      http://localhost:${PORT}`, 'cyan')
      log(`  Scheduler:             http://localhost:${SCHEDULER_PORT}`, 'cyan')
      log('')
      log(`  Test Cron:             curl http://localhost:${SCHEDULER_PORT}/__scheduled`, 'dim')
      log(`  Trigger Queue:         Use UI or API to trigger schedules`, 'dim')
      log('')
      log('  Database:              .wrangler/state (shared D1)', 'dim')
      log('  Queue:                 Shared between workers (local)', 'dim')
      log('')
      log('═'.repeat(60), 'bright')
      log('  Press Ctrl+C to stop all workers', 'yellow')
      log('═'.repeat(60) + '\n', 'bright')
    }

    process.stdout.write(`${colors.blue}[WRANGLER]${colors.reset} ${text}`)
  })

  wrangler.stderr.on('data', (data) => {
    process.stderr.write(`${colors.blue}[WRANGLER]${colors.reset} ${data}`)
  })

  wrangler.on('error', (error) => {
    logError(`Wrangler error: ${error.message}`)
    cleanup()
  })

  wrangler.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      logError(`Wrangler exited with code ${code}`)
    }
    cleanup()
  })

  // Show banner after timeout if not detected
  setTimeout(() => {
    if (!ready) {
      ready = true
      log('\n' + '═'.repeat(55), 'bright')
      log('  Development servers starting...', 'yellow')
      log(`  CF Control: http://localhost:${PORT}`, 'cyan')
      log(`  Scheduler:  http://localhost:${SCHEDULER_PORT}`, 'cyan')
      log('═'.repeat(55) + '\n', 'bright')
    }
  }, 20000)

  return wrangler
}

// Update wrangler and install scheduler dependencies
function updateWrangler() {
  logStep('0', 'Updating wrangler and installing dependencies')

  const directories = [
    { name: 'root', path: ROOT_DIR },
    { name: 'web', path: WEB_DIR },
    { name: 'scheduler', path: SCHEDULER_DIR },
  ]

  for (const dir of directories) {
    if (!existsSync(dir.path)) continue

    try {
      // First ensure npm install is done
      if (existsSync(resolve(dir.path, 'package.json'))) {
        execSync('npm install', { cwd: dir.path, stdio: 'pipe' })
      }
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
  logError('This script must be run from the project root directory.')
  log(`  Current directory: ${process.cwd()}`, 'dim')
  process.exit(1)
}

// Main execution flow
async function main() {
  log('\n' + '═'.repeat(60), 'bright')
  log('  CF Control - Development Environment (Multi-Worker)', 'cyan')
  log('═'.repeat(60) + '\n', 'bright')

  try {
    // Step 0: Update wrangler
    updateWrangler()

    // Step 1: Load local environment
    const localEnv = loadLocalEnv()

    // Step 2: Generate wrangler.toml from templates
    generateWranglerConfig(localEnv)

    // Step 3: Generate .dev.vars files
    generateDevVars(localEnv)

    // Step 4: Kill existing processes
    await killExistingProcesses()

    // Step 5: Apply migrations
    await applyMigrations()

    // Step 6: Start vite build --watch
    await startViteBuildWatch()

    // Step 7: Start BOTH workers with single wrangler command
    startWranglerMultiWorker()

  } catch (error) {
    logError(`Failed to start: ${error.message}`)
    cleanup()
    process.exit(1)
  }
}

main()
