---
name: readydays
description: ReadyDays booking and diary automation CLI — check live availability, create, reschedule, and cancel bookings, and manage services, customers, locations, team schedules, working hours, and time off.
homepage: https://www.readydays.com
metadata: {"openclaw":{"emoji":"📅","requires":{"bins":["readydays"],"env":["READYDAYS_API_KEY"]}}}
---

## Install ReadyDays CLI if it doesn't exist

```bash
npm install -g readydays
# or
pnpm add -g readydays
```

- npm package: https://www.npmjs.com/package/readydays
- Agent repo: https://github.com/gistahq/readydays-agent
- Website: https://www.readydays.com

---

| Property | Value |
|----------|-------|
| **name** | `readydays` |
| **description** | ReadyDays booking and diary CLI for checking availability, creating and managing bookings, services, customers, team members, working hours, and time off |
| **allowed-tools** | `Bash(readydays:*)` |

---

## Four Hard Rules (Read First)

**Rule 1 — Authenticate before anything.** All API commands fail without valid credentials. Run `readydays auth:status` first.

**Rule 2 — Discover real IDs before creating or updating records.** Never guess `service-id`, `staff-id`, `location-id`, or `customer-id`. Fetch them with `readydays services:list`, `readydays team:list`, `readydays locations:list`, or `readydays customers:list --search <query>`.

**Rule 3 — Check live availability before creating or rescheduling a booking.** Always query `readydays availability:slots --service-id <id> --date <YYYY-MM-DD>` before calling `bookings:create` or `bookings:reschedule`, and only book slots returned as available.

**Rule 4 — Respect customer notifications on booking changes.** `bookings:create`, `bookings:reschedule`, `bookings:status`, and `bookings:cancel` default to `--notify` (true), which sends confirmation/update notifications to the customer. Pass `--no-notify` for silent internal adjustments.

---

## Authentication Required

Check authentication status first:

```bash
readydays auth:status
```

To also verify the API key against the ReadyDays API:

```bash
readydays auth:status --verify
```

If not authenticated, configure credentials using either method:

1. **Environment variable (recommended for cloud, CI, and scheduled agent runs):**
   ```bash
   export READYDAYS_API_KEY=your_api_key
   # Optional: override the API endpoint (default: https://api.readydays.com)
   export READYDAYS_API_URL=https://api.readydays.com
   ```
2. **Saved local credentials (`~/.readydays/credentials.json`):**
   ```bash
   readydays auth:login --api-key your_api_key
   ```

Credentials belong to the environment the CLI runs in. If `readydays auth:status` returns `"authenticated": false`, tell the user that no saved login or `READYDAYS_API_KEY` was found in this environment and ask them to configure it before proceeding.

**Do NOT proceed with other commands until authentication is confirmed.**

---

## Output Format

Every `readydays` command writes valid JSON to `stdout` and error diagnostics to `stderr`, so output can be piped directly into `jq`:

```bash
readydays services:list | jq '.[0].id'
```

---

## Core Workflow

1. **Authenticate** — `readydays auth:status`
2. **Discover** — `readydays services:list`, `readydays team:list`, `readydays locations:list`, `readydays customers:list`
3. **Check Availability** — `readydays availability:slots --service-id <id> --date YYYY-MM-DD`
4. **Book or Update** — `readydays bookings:create`, `bookings:reschedule`, `bookings:status`, `bookings:cancel`
5. **Manage Diary Settings** — `services:*`, `customers:*`, `hours:get`, `hours:set`, `timeoff:*`

---

## Common Workflows

### 1. Check today's or this week's bookings

```bash
readydays bookings:list --from 2026-12-21 --to 2026-12-28
readydays bookings:list --status confirmed --limit 20
readydays bookings:get <booking-id>
```

### 2. Find an open slot and create a booking

```bash
# 1. Discover services
readydays services:list --active

# 2. Check open slots
readydays availability:slots \
  --service-id srv_haircut \
  --date 2026-12-22 \
  --timezone Europe/Lisbon

# 3. Create the booking with a new or existing customer
readydays bookings:create \
  --service-id srv_haircut \
  --start 2026-12-22T10:30:00Z \
  --customer-name "Ana Silva" \
  --customer-email "ana@example.com" \
  --customer-phone "+351912345678"

# Or from a JSON file
readydays bookings:create --json ./examples/create-booking.json
```

### 3. Reschedule, confirm, or cancel a booking

```bash
# Move to another available time
readydays bookings:reschedule bkg_123 --start 2026-12-23T14:00:00Z

# Update booking status (pending | confirmed | cancelled | completed | no_show)
readydays bookings:status bkg_123 --status confirmed

# Cancel with a reason
readydays bookings:cancel bkg_123 --reason "Customer requested cancellation"

# Silent update without emailing/SMSing the customer
readydays bookings:cancel bkg_123 --no-notify
```

### 4. Manage services and customers

```bash
readydays services:create --name "Haircut" --duration 30 --price 15 --currency EUR
readydays services:update srv_123 --price 18
readydays services:delete srv_123

readydays customers:list --search "Tiago"
readydays customers:create --name "Tiago M." --email "tiago@example.com"
readydays customers:update cust_123 --notes "Prefers morning slots"
```

### 5. Manage team, working hours, and time off

```bash
readydays locations:list
readydays team:list

readydays hours:get
readydays hours:get --staff-id staff_123
readydays hours:set --json ./examples/working-hours.json
readydays hours:set --staff-id staff_123 --schedule '{"monday":[{"start":"09:00","end":"18:00"}]}'

readydays timeoff:list --from 2026-12-20 --to 2027-01-05
readydays timeoff:create \
  --start 2026-12-24T00:00:00Z \
  --end 2026-12-26T23:59:59Z \
  --reason "Christmas holiday"
readydays timeoff:delete off_123
```

---

## Common Gotchas

1. **Timestamps must be ISO 8601** — Pass full timestamps with timezone or `Z` for `--start` and `--end` (e.g. `2026-12-22T10:30:00Z`), and `YYYY-MM-DD` for `--date`.
2. **Customer details on `bookings:create`** — Supply either `--customer-id` for an existing customer or `--customer-name` (with optional `--customer-email` / `--customer-phone`), or pass `--json`.
3. **Availability query requires a date** — Pass either `--date YYYY-MM-DD` or both `--from` and `--to`.
4. **Shell quoting for JSON** — Always wrap inline `--schedule` JSON in single quotes: `--schedule '{"monday":[{"start":"09:00","end":"17:00"}]}'`.
5. **Custom/staging API URL** — Set `READYDAYS_API_URL` or pass `--api-url` to `readydays auth:login` when targeting a non-production environment.

---

## Quick Reference

```bash
# Auth
readydays auth:status [--verify]
readydays auth:login --api-key <key> [--api-url <url>] [--verify]
readydays auth:logout

# Discovery
readydays locations:list
readydays team:list [--location-id <id>]
readydays services:list [--location-id <id>] [--staff-id <id>] [--active]
readydays customers:list [--search <query>] [--limit <n>] [--page <n>]

# Availability
readydays availability:slots --service-id <id> --date <YYYY-MM-DD> [--staff-id <id>] [--timezone <iana>]

# Bookings
readydays bookings:list [--from <date>] [--to <date>] [--status <status>] [--staff-id <id>]
readydays bookings:get <id>
readydays bookings:create --service-id <id> --start <iso> (--customer-id <id> | --customer-name <name>)
readydays bookings:reschedule <id> --start <iso> [--staff-id <id>] [--no-notify]
readydays bookings:status <id> --status <pending|confirmed|cancelled|completed|no_show>
readydays bookings:cancel <id> [--reason <text>] [--no-notify]

# Services & Customers
readydays services:get <id>
readydays services:create --name <name> --duration <min> [--price <n>] [--currency <code>]
readydays services:update <id> [--name <name>] [--duration <min>] [--price <n>] [--active]
readydays services:delete <id>
readydays customers:get <id>
readydays customers:create --name <name> [--email <email>] [--phone <phone>]
readydays customers:update <id> [--name <name>] [--email <email>] [--phone <phone>] [--notes <text>]

# Hours & Time Off
readydays hours:get [--staff-id <id>] [--location-id <id>]
readydays hours:set (--json <file> | --schedule '<json>') [--staff-id <id>] [--location-id <id>]
readydays timeoff:list [--staff-id <id>] [--from <date>] [--to <date>]
readydays timeoff:create --start <iso> --end <iso> [--staff-id <id>] [--reason <text>]
readydays timeoff:delete <id>
```
