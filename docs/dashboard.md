# The Chapter dashboard in Cloudflare

`pnpm dashboard` shows all of this on one page without any setup. To have it inside Cloudflare as well, it has to be put together by hand, once, because Cloudflare has no command for making dashboards:

1. Workers & Pages → `chapter-council` → **Metrics** → **Edit**.
2. **Add panel** → **Build panel** → **SQL**. Paste one query from below, keep **Bar Chart**, press **Run query**, then **Add**.
3. **Save**, and name it "Chapter".

The page adds its own time range and refuses a query that has one, so there is no date in these. Pick "Last 7 days" at the top of the page.

For the staging site use `chapter-staging` in place of `chapter-council`, and `chapter_staging` in place of `analyticsEngine.chapter`.

## Works with the version that is live now

What people do. Workers Logs keep seven days.

```sql
SELECT toStartOfInterval(timestamp, INTERVAL '{{interval}}' SECOND) AS time, attributes['command'] AS what, COUNT(*) AS times
FROM logs.workersLogs
WHERE scriptName = 'chapter-council' AND attributes['event'] = 'room.command'
GROUP BY time, what ORDER BY time LIMIT 1000
```

The groups at work (Durable Objects): messages, connections, alarms

```sql
SELECT toStartOfInterval(timestamp, INTERVAL '{{interval}}' SECOND) AS time, invocationType AS kind, COUNT(*) AS times
FROM events.durableObjectsInvocations
WHERE scriptName = 'chapter-council'
GROUP BY time, kind ORDER BY time LIMIT 1000
```

AI used, by model. This is the whole account; 10,000 a day are free.

```sql
SELECT toStartOfInterval(timestamp, INTERVAL '{{interval}}' SECOND) AS time, modelId AS model, SUM(neurons) AS neurons
FROM events.aiInference
GROUP BY time, model ORDER BY time LIMIT 1000
```

## Empty until the version with `worker/stats.js` is live

These read Analytics Engine, which keeps three months.

Visits, and groups and people in each stretch of time

```sql
SELECT toStartOfInterval(timestamp, INTERVAL '{{interval}}' SECOND) AS time, COUNT(DISTINCT blob3) AS groups, COUNT(DISTINCT blob4) AS people, countIf(blob1 = 'open') AS visits
FROM events.analyticsEngine.chapter
WHERE blob3 != ''
GROUP BY time ORDER BY time LIMIT 1000
```

Which kinds of notes

```sql
SELECT toStartOfInterval(timestamp, INTERVAL '{{interval}}' SECOND) AS time, blob2 AS kind, COUNT(*) AS notes
FROM events.analyticsEngine.chapter
WHERE blob1 = 'add-note'
GROUP BY time, kind ORDER BY time LIMIT 1000
```

Storage in MB, out of 1,000

```sql
SELECT toStartOfInterval(timestamp, INTERVAL '{{interval}}' SECOND) AS time, argMax(double1, timestamp) / 1000000 AS everything, argMax(double4, timestamp) / 1000000 AS photos
FROM events.analyticsEngine.chapter
WHERE blob1 = 'storage'
GROUP BY time ORDER BY time LIMIT 1000
```

Turned away, and why. Empty is good.

```sql
SELECT toStartOfInterval(timestamp, INTERVAL '{{interval}}' SECOND) AS time, blob2 AS reason, COUNT(*) AS times
FROM events.analyticsEngine.chapter
WHERE blob1 IN ('refused', 'storage-full', 'ai-limit')
GROUP BY time, reason ORDER BY time LIMIT 1000
```
