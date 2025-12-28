import { json } from '@sveltejs/kit'
import type { RequestHandler } from './$types'
import { Cron } from 'croner'
import { getSession, isAdmin } from '$lib/server/auth'
import type { CronValidationResult } from '$lib/types/scheduler'

/**
 * POST /api/schedules/validate-cron - Validate a cron expression
 */
export const POST: RequestHandler = async ({ request, platform, cookies }) => {
	if (!platform?.env) {
		return json({ error: 'Platform not available' }, { status: 500 })
	}

	const session = await getSession(platform.env, cookies)
	if (!session?.user) {
		return json({ error: 'Unauthorized' }, { status: 401 })
	}

	const userIsAdmin = await isAdmin(platform.env, session.user.email)
	if (!userIsAdmin) {
		return json({ error: 'Access denied' }, { status: 403 })
	}

	const body = await request.json()
	const { expression, timezone = 'UTC' } = body as { expression: string; timezone?: string }

	if (!expression) {
		return json({ error: 'Expression is required' }, { status: 400 })
	}

	try {
		const cron = new Cron(expression, { timezone })

		// Get next 5 run times
		const nextRuns: Date[] = []
		let current = new Date()

		for (let i = 0; i < 5; i++) {
			const next = cron.nextRun(current)
			if (next) {
				nextRuns.push(next)
				current = new Date(next.getTime() + 1000)
			} else {
				break
			}
		}

		const result: CronValidationResult = {
			valid: true,
			nextRuns
		}

		return json(result)
	} catch (err) {
		const result: CronValidationResult = {
			valid: false,
			error: err instanceof Error ? err.message : 'Invalid cron expression'
		}

		return json(result)
	}
}
