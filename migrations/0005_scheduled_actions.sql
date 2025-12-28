-- Scheduled Actions: Cron-like scheduling for mass zone actions
CREATE TABLE scheduledActions (
  id TEXT PRIMARY KEY,
  userId TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,

  -- What to execute
  actionType TEXT NOT NULL,
  actionOptions TEXT,

  -- Target zones (one of these should be set)
  zoneSetId TEXT,
  zoneIds TEXT,

  -- Schedule definition
  scheduleType TEXT NOT NULL,
  cronExpression TEXT,
  runAt INTEGER,
  timezone TEXT DEFAULT 'UTC',

  -- State tracking
  enabled INTEGER DEFAULT 1,
  lastRunAt INTEGER,
  lastRunStatus TEXT,
  nextRunAt INTEGER NOT NULL,
  runCount INTEGER DEFAULT 0,

  -- Notification preferences
  notifyOnFailure INTEGER DEFAULT 1,
  notifyOnSuccess INTEGER DEFAULT 0,
  notifyEmail TEXT,

  -- Metadata
  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL,

  FOREIGN KEY (userId) REFERENCES user(id) ON DELETE CASCADE,
  FOREIGN KEY (zoneSetId) REFERENCES zoneSets(id) ON DELETE SET NULL
);

-- Index for efficient "due schedules" query
CREATE INDEX idx_scheduledActions_due ON scheduledActions(enabled, nextRunAt);
CREATE INDEX idx_scheduledActions_user ON scheduledActions(userId);

-- Execution history for each run
CREATE TABLE scheduledActionRuns (
  id TEXT PRIMARY KEY,
  scheduledActionId TEXT NOT NULL,

  -- Timing
  startedAt INTEGER NOT NULL,
  completedAt INTEGER,

  -- Results
  status TEXT NOT NULL,
  zoneCount INTEGER,
  successCount INTEGER,
  errorCount INTEGER,
  errorDetails TEXT,

  -- Metadata
  triggeredBy TEXT DEFAULT 'cron',

  FOREIGN KEY (scheduledActionId) REFERENCES scheduledActions(id) ON DELETE CASCADE
);

CREATE INDEX idx_scheduledActionRuns_action ON scheduledActionRuns(scheduledActionId, startedAt DESC);

-- Index for overlap prevention check
CREATE INDEX idx_scheduledActionRuns_running ON scheduledActionRuns(scheduledActionId, status);
