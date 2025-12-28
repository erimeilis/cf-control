#!/usr/bin/env node

/**
 * Development Script with Hot Reload
 *
 * Runs vite build --watch alongside wrangler dev for automatic rebuilds.
 *
 * Usage: npm run dev
 *
 * How it works:
 * 1. Updates wrangler to latest version
 * 2. Kills any existing processes on port 5173
 * 3. Starts vite build --watch in background
 * 4. Waits for initial build to complete
 * 5. Starts wrangler dev which auto-reloads on build changes
 */

import { spawn, execSync } from 'child_process';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '..');

// Colors for console output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function logStep(step, message) {
  log(`\n${colors.bright}[${step}]${colors.reset} ${message}`, 'cyan');
}

function logSuccess(message) {
  log(`  ✓ ${message}`, 'green');
}

function logWarning(message) {
  log(`  ⚠ ${message}`, 'yellow');
}

function logError(message) {
  log(`  ✗ ${message}`, 'red');
}

function exec(command, options = {}) {
  return execSync(command, {
    cwd: ROOT_DIR,
    encoding: 'utf-8',
    stdio: options.silent ? 'pipe' : 'inherit',
    ...options
  });
}

// Track child processes for cleanup
const childProcesses = [];

function cleanup() {
  log('\n\nShutting down...', 'yellow');
  for (const proc of childProcesses) {
    if (proc && !proc.killed) {
      proc.kill('SIGTERM');
    }
  }
  process.exit(0);
}

// Handle cleanup on exit
process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
process.on('exit', cleanup);

function updateWrangler() {
  logStep('0/4', 'Updating wrangler to latest version...');
  try {
    exec('npm update wrangler', { silent: true });
    logSuccess('Wrangler updated');
  } catch (error) {
    logWarning('Failed to update wrangler (continuing anyway)');
  }
}

function killPort(port) {
  logStep('1/4', `Killing processes on port ${port}...`);
  try {
    // macOS/Linux
    exec(`lsof -ti:${port} | xargs kill -9 2>/dev/null || true`, { silent: true });
    logSuccess(`Port ${port} cleared`);
  } catch (error) {
    logSuccess(`Port ${port} was already free`);
  }
}

function startViteBuildWatch() {
  logStep('2/4', 'Starting vite build --watch...');

  return new Promise((resolve, reject) => {
    const vite = spawn('npx', ['vite', 'build', '--watch'], {
      cwd: ROOT_DIR,
      stdio: ['inherit', 'pipe', 'pipe'],
      shell: true,
    });

    childProcesses.push(vite);

    let buildComplete = false;

    vite.stdout.on('data', (data) => {
      const output = data.toString();
      process.stdout.write(output);

      // Detect when build is complete
      if (!buildComplete && output.includes('built in')) {
        buildComplete = true;
        logSuccess('Initial build complete');
        resolve(vite);
      }
    });

    vite.stderr.on('data', (data) => {
      process.stderr.write(data);
    });

    vite.on('error', (error) => {
      logError(`Vite error: ${error.message}`);
      reject(error);
    });

    vite.on('exit', (code) => {
      if (!buildComplete) {
        reject(new Error(`Vite exited with code ${code}`));
      }
    });

    // Timeout after 60 seconds
    setTimeout(() => {
      if (!buildComplete) {
        reject(new Error('Vite build timed out'));
      }
    }, 60000);
  });
}

function startWranglerDev() {
  logStep('3/4', 'Starting wrangler dev...');

  // --test-scheduled enables /__scheduled endpoint for testing cron handlers
  // Queues work locally when producer and consumer are in same dev session
  const wrangler = spawn('npx', ['wrangler', 'dev', '--port', '5173', '--test-scheduled'], {
    cwd: ROOT_DIR,
    stdio: 'inherit',
    shell: true,
  });

  childProcesses.push(wrangler);

  wrangler.on('error', (error) => {
    logError(`Wrangler error: ${error.message}`);
    process.exit(1);
  });

  wrangler.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      logError(`Wrangler exited with code ${code}`);
    }
    cleanup();
  });

  return wrangler;
}

async function main() {
  log('\n🚀 CF Control Development Server\n', 'bright');

  try {
    // Step 0: Update wrangler
    updateWrangler();

    // Step 1: Kill existing processes
    killPort(5173);

    // Step 2: Start vite build --watch and wait for initial build
    await startViteBuildWatch();

    // Step 3: Start wrangler dev
    logStep('4/4', 'Development server ready!');
    log('\n  📍 Local:   http://localhost:5173', 'green');
    log('  🔄 Watching for file changes...', 'cyan');
    log('  ⏰ Test cron: curl http://localhost:5173/__scheduled\n', 'cyan');

    startWranglerDev();

  } catch (error) {
    logError(`Failed to start: ${error.message}`);
    cleanup();
    process.exit(1);
  }
}

main();
