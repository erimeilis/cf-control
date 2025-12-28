#!/usr/bin/env node

/**
 * Build Script for CF-Control
 * 1. Runs SvelteKit build
 * 2. Wraps the generated worker with cron + queue handlers
 */

import { execSync } from 'child_process'
import { readFileSync, writeFileSync, existsSync } from 'fs'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, '..')

const colors = {
	reset: '\x1b[0m',
	bright: '\x1b[1m',
	red: '\x1b[31m',
	green: '\x1b[32m',
	yellow: '\x1b[33m',
	cyan: '\x1b[36m'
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

function logError(message) {
	log(`  ✗ ${message}`, 'red')
}

async function main() {
	try {
		// Step 1: Run SvelteKit build
		logStep('1/2', 'Building SvelteKit app...')
		execSync('vite build', { cwd: ROOT, stdio: 'inherit' })
		logSuccess('SvelteKit build complete')

		// Step 2: Wrap the worker with cron + queue handlers
		logStep('2/2', 'Adding scheduled handlers...')

		const workerPath = resolve(ROOT, '.svelte-kit/cloudflare/_worker.js')

		if (!existsSync(workerPath)) {
			logError('Worker file not found at ' + workerPath)
			process.exit(1)
		}

		// Read the generated worker
		const originalWorker = readFileSync(workerPath, 'utf-8')

		// Create wrapper with our handlers
		const wrappedWorker = `
// Original SvelteKit worker
${originalWorker}

// ============================================
// CF-Control: Scheduled Actions Handlers
// ============================================

import { drizzle } from 'drizzle-orm/d1';
import { and, eq, lte, or } from 'drizzle-orm';
import { Cron } from 'croner';
import { Resend } from 'resend';
import Cloudflare from 'cloudflare';

// Schema imports (inlined for worker compatibility)
import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

const scheduledActions = sqliteTable('scheduledActions', {
  id: text('id').primaryKey(),
  userId: text('userId').notNull(),
  name: text('name').notNull(),
  description: text('description'),
  actionType: text('actionType').notNull(),
  actionOptions: text('actionOptions'),
  zoneSetId: text('zoneSetId'),
  zoneIds: text('zoneIds'),
  scheduleType: text('scheduleType').notNull(),
  cronExpression: text('cronExpression'),
  runAt: integer('runAt', { mode: 'timestamp' }),
  timezone: text('timezone').default('UTC'),
  enabled: integer('enabled', { mode: 'boolean' }).default(true),
  lastRunAt: integer('lastRunAt', { mode: 'timestamp' }),
  lastRunStatus: text('lastRunStatus'),
  nextRunAt: integer('nextRunAt', { mode: 'timestamp' }).notNull(),
  runCount: integer('runCount').default(0),
  notifyOnFailure: integer('notifyOnFailure', { mode: 'boolean' }).default(true),
  notifyOnSuccess: integer('notifyOnSuccess', { mode: 'boolean' }).default(false),
  notifyEmail: text('notifyEmail'),
  createdAt: integer('createdAt', { mode: 'timestamp' }).notNull(),
  updatedAt: integer('updatedAt', { mode: 'timestamp' }).notNull()
});

const scheduledActionRuns = sqliteTable('scheduledActionRuns', {
  id: text('id').primaryKey(),
  scheduledActionId: text('scheduledActionId').notNull(),
  startedAt: integer('startedAt', { mode: 'timestamp' }).notNull(),
  completedAt: integer('completedAt', { mode: 'timestamp' }),
  status: text('status').notNull(),
  zoneCount: integer('zoneCount'),
  successCount: integer('successCount'),
  errorCount: integer('errorCount'),
  errorDetails: text('errorDetails'),
  triggeredBy: text('triggeredBy').default('cron')
});

const zoneSetMembers = sqliteTable('zoneSetMembers', {
  id: text('id').primaryKey(),
  setId: text('setId').notNull(),
  zoneId: text('zoneId').notNull(),
  zoneName: text('zoneName').notNull(),
  accountName: text('accountName'),
  addedAt: integer('addedAt', { mode: 'timestamp' }).notNull()
});

const cloudflareAccounts = sqliteTable('cloudflareAccounts', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  token: text('token').notNull(),
  addedBy: text('addedBy').notNull(),
  addedAt: integer('addedAt', { mode: 'timestamp' }).notNull(),
  note: text('note')
});

// Helper functions
function parseTokens(cfTokensJson) {
  try {
    const parsed = JSON.parse(cfTokensJson || '[]');
    return parsed.map((acc) => ({ ...acc, source: 'env' }));
  } catch {
    return [];
  }
}

async function getAllAccounts(env) {
  const envAccounts = parseTokens(env.CF_TOKENS);
  try {
    const db = drizzle(env.DB);
    const dbAccounts = await db.select().from(cloudflareAccounts);
    const dbAccountConfigs = dbAccounts.map((acc) => ({
      id: acc.id, name: acc.name, token: acc.token, source: 'db'
    }));
    const envNames = new Set(envAccounts.map((a) => a.name.toLowerCase()));
    const uniqueDbAccounts = dbAccountConfigs.filter((a) => !envNames.has(a.name.toLowerCase()));
    return [...envAccounts, ...uniqueDbAccounts];
  } catch {
    return envAccounts;
  }
}

async function listAllZones(tokens) {
  const allZones = [];
  for (const account of tokens) {
    const client = new Cloudflare({ apiToken: account.token });
    try {
      for await (const zone of client.zones.list()) {
        allZones.push({
          id: zone.id || '',
          name: zone.name || '',
          status: zone.status || 'unknown',
          plan: zone.plan?.name || 'unknown',
          account: account.name,
          paused: zone.paused || false
        });
      }
    } catch (error) {
      console.error('Error listing zones for ' + account.name + ':', error);
    }
  }
  return allZones.sort((a, b) => a.name.localeCompare(b.name));
}

async function purgeAll(token, zoneId, zoneName) {
  const client = new Cloudflare({ apiToken: token });
  try {
    await client.cache.purge({ zone_id: zoneId, purge_everything: true });
    return { zoneId, zoneName, success: true };
  } catch (error) {
    return { zoneId, zoneName, success: false, error: error.message || 'Unknown error' };
  }
}

async function purgeUrls(token, zoneId, zoneName, urls) {
  const client = new Cloudflare({ apiToken: token });
  try {
    await client.cache.purge({ zone_id: zoneId, files: urls });
    return { zoneId, zoneName, success: true };
  } catch (error) {
    return { zoneId, zoneName, success: false, error: error.message || 'Unknown error' };
  }
}

async function setDevelopmentMode(token, zoneId, zoneName, enabled) {
  const client = new Cloudflare({ apiToken: token });
  try {
    await client.zones.settings.edit('development_mode', {
      zone_id: zoneId, value: enabled ? 'on' : 'off'
    });
    return { zoneId, zoneName, success: true, value: enabled ? 'on' : 'off' };
  } catch (error) {
    return { zoneId, zoneName, success: false, error: error.message || 'Unknown error' };
  }
}

async function setSecurityLevel(token, zoneId, zoneName, level) {
  const client = new Cloudflare({ apiToken: token });
  try {
    await client.zones.settings.edit('security_level', { zone_id: zoneId, value: level });
    return { zoneId, zoneName, success: true, value: level };
  } catch (error) {
    return { zoneId, zoneName, success: false, error: error.message || 'Unknown error' };
  }
}

function calculateNextRun(schedule) {
  const now = new Date();
  if (schedule.scheduleType === 'once') {
    return new Date(Date.now() + 100 * 365 * 24 * 60 * 60 * 1000);
  }
  if (schedule.cronExpression) {
    try {
      const cron = new Cron(schedule.cronExpression, { timezone: schedule.timezone ?? 'UTC' });
      const next = cron.nextRun();
      if (next) return next;
    } catch (error) {
      console.error('[Scheduler] Invalid cron expression:', schedule.cronExpression);
    }
  }
  return new Date(now.getTime() + 60 * 60 * 1000);
}

// Cron handler - exported for Cloudflare
export async function scheduled(controller, env, ctx) {
  console.log('[Scheduler] Cron triggered at', new Date().toISOString());
  const db = drizzle(env.DB);
  const now = new Date();

  try {
    const dueSchedules = await db.select().from(scheduledActions)
      .where(and(eq(scheduledActions.enabled, true), lte(scheduledActions.nextRunAt, now)));

    console.log('[Scheduler] Found ' + dueSchedules.length + ' due schedule(s)');

    for (const schedule of dueSchedules) {
      // Check for overlap
      const runningExecution = await db.select().from(scheduledActionRuns)
        .where(and(
          eq(scheduledActionRuns.scheduledActionId, schedule.id),
          or(eq(scheduledActionRuns.status, 'pending'), eq(scheduledActionRuns.status, 'running'))
        )).limit(1);

      if (runningExecution.length > 0) {
        console.log('[Scheduler] Skipping ' + schedule.name + ' - already running');
        continue;
      }

      let zoneIds = [];
      if (schedule.zoneSetId) {
        const members = await db.select({ zoneId: zoneSetMembers.zoneId })
          .from(zoneSetMembers).where(eq(zoneSetMembers.setId, schedule.zoneSetId));
        zoneIds = members.map((m) => m.zoneId);
      } else if (schedule.zoneIds) {
        try { zoneIds = JSON.parse(schedule.zoneIds); } catch {}
      }

      if (zoneIds.length === 0) {
        console.log('[Scheduler] Skipping ' + schedule.name + ' - no zones');
        continue;
      }

      const runId = crypto.randomUUID();
      await db.insert(scheduledActionRuns).values({
        id: runId, scheduledActionId: schedule.id, startedAt: now,
        status: 'pending', zoneCount: zoneIds.length, triggeredBy: 'cron'
      });

      let actionOptions = null;
      if (schedule.actionOptions) {
        try { actionOptions = JSON.parse(schedule.actionOptions); } catch {}
      }

      await env.SCHEDULED_ACTIONS_QUEUE.send({
        scheduledActionId: schedule.id, runId, actionType: schedule.actionType,
        actionOptions, zoneIds, userId: schedule.userId, notifyEmail: schedule.notifyEmail,
        notifyOnSuccess: schedule.notifyOnSuccess ?? false,
        notifyOnFailure: schedule.notifyOnFailure ?? true
      });

      console.log('[Scheduler] Enqueued ' + schedule.name + ' with run ID ' + runId);

      const nextRunAt = calculateNextRun(schedule);
      await db.update(scheduledActions)
        .set({ lastRunAt: now, nextRunAt, updatedAt: now })
        .where(eq(scheduledActions.id, schedule.id));

      if (schedule.scheduleType === 'once') {
        await db.update(scheduledActions)
          .set({ enabled: false, updatedAt: now })
          .where(eq(scheduledActions.id, schedule.id));
      }
    }
  } catch (error) {
    console.error('[Scheduler] Error:', error);
    throw error;
  }
}

// Queue handler - exported for Cloudflare
export async function queue(batch, env, ctx) {
  console.log('[Queue] Processing batch of ' + batch.messages.length + ' message(s)');

  for (const message of batch.messages) {
    try {
      const msg = message.body;
      const db = drizzle(env.DB);
      const startTime = Date.now();

      await db.update(scheduledActionRuns)
        .set({ status: 'running' })
        .where(eq(scheduledActionRuns.id, msg.runId));

      const accounts = await getAllAccounts(env);
      const allZones = await listAllZones(accounts);
      const targetZones = allZones.filter((z) => msg.zoneIds.includes(z.id));

      if (targetZones.length === 0) {
        await db.update(scheduledActionRuns)
          .set({ status: 'failed', completedAt: new Date(), successCount: 0, errorCount: 0 })
          .where(eq(scheduledActionRuns.id, msg.runId));
        message.ack();
        continue;
      }

      const results = [];
      for (const zone of targetZones) {
        const account = accounts.find((a) => a.name === zone.account);
        if (!account) {
          results.push({ zoneId: zone.id, zoneName: zone.name, success: false, error: 'Account not found' });
          continue;
        }

        let result;
        switch (msg.actionType) {
          case 'purge-all':
            result = await purgeAll(account.token, zone.id, zone.name);
            break;
          case 'purge-url':
            result = msg.actionOptions?.urls?.length
              ? await purgeUrls(account.token, zone.id, zone.name, msg.actionOptions.urls)
              : { zoneId: zone.id, zoneName: zone.name, success: false, error: 'No URLs' };
            break;
          case 'dev-mode-on':
            result = await setDevelopmentMode(account.token, zone.id, zone.name, true);
            break;
          case 'dev-mode-off':
            result = await setDevelopmentMode(account.token, zone.id, zone.name, false);
            break;
          case 'attack-mode-on':
            result = await setSecurityLevel(account.token, zone.id, zone.name, 'under_attack');
            break;
          case 'attack-mode-off':
            result = await setSecurityLevel(account.token, zone.id, zone.name, 'medium');
            break;
          default:
            result = { zoneId: zone.id, zoneName: zone.name, success: false, error: 'Unknown action' };
        }
        results.push({ zoneId: zone.id, zoneName: zone.name, success: result.success, error: result.error });

        if (targetZones.length > 1) await new Promise((r) => setTimeout(r, 100));
      }

      const successCount = results.filter((r) => r.success).length;
      const errorCount = results.filter((r) => !r.success).length;
      const status = errorCount === 0 ? 'success' : successCount === 0 ? 'failed' : 'partial';

      const errors = results.filter((r) => !r.success)
        .map((r) => ({ zoneId: r.zoneId, zoneName: r.zoneName, error: r.error || 'Unknown' }));

      await db.update(scheduledActionRuns).set({
        status, completedAt: new Date(), successCount, errorCount,
        errorDetails: errors.length > 0 ? JSON.stringify(errors) : null
      }).where(eq(scheduledActionRuns.id, msg.runId));

      await db.update(scheduledActions).set({
        lastRunStatus: status, updatedAt: new Date()
      }).where(eq(scheduledActions.id, msg.scheduledActionId));

      // Send notification if needed
      if ((status === 'success' && msg.notifyOnSuccess) || (status !== 'success' && msg.notifyOnFailure)) {
        if (msg.notifyEmail && env.RESEND_API_KEY) {
          try {
            const resend = new Resend(env.RESEND_API_KEY);
            const [schedule] = await db.select({ name: scheduledActions.name })
              .from(scheduledActions).where(eq(scheduledActions.id, msg.scheduledActionId)).limit(1);
            const scheduleName = schedule?.name || 'Scheduled Action';
            const statusEmoji = status === 'success' ? '✅' : status === 'partial' ? '⚠️' : '❌';

            await resend.emails.send({
              from: 'CF-Control <noreply@cfcontrol.dev>',
              to: msg.notifyEmail,
              subject: statusEmoji + ' [CF-Control] ' + scheduleName + ' - ' + status,
              html: '<p>Action: ' + msg.actionType + '</p><p>Status: ' + status + '</p><p>Success: ' + successCount + ', Failed: ' + errorCount + '</p>'
            });
          } catch (e) {
            console.error('[Queue] Notification failed:', e);
          }
        }
      }

      console.log('[Queue] Completed run ' + msg.runId + ': ' + status);
      message.ack();
    } catch (error) {
      console.error('[Queue] Error:', error);
      message.retry();
    }
  }
}
`

		// Write the wrapped worker
		writeFileSync(workerPath, wrappedWorker)
		logSuccess('Scheduled handlers added to worker')

		log('\n✅ Build complete!', 'green')
	} catch (error) {
		logError(error.message)
		process.exit(1)
	}
}

main()
