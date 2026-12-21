---
name: readydays
description: ReadyDays & Calendário Virtual booking, holiday stays, shifts, and leave automation via hosted OAuth 2.1 MCP server (https://www.readydays.com/api/mcp) and CLI — check live availability, book/reschedule/cancel appointments, manage customers, services, accommodation stays, shift rotas, leave requests, blocked time, and monthly reports.
homepage: https://www.readydays.com/mcp
metadata: {"openclaw":{"emoji":"📅","requires":{"bins":["readydays"],"env":[]}}}
---

## Connect ReadyDays (MCP or CLI)

ReadyDays exposes a hosted stateless **MCP server** over **OAuth 2.1 + PKCE S256** (no API keys):

- **ReadyDays:** `https://www.readydays.com/api/mcp`
- **Calendário Virtual:** `https://www.calendariovirtual.com/api/mcp`
- **Setup guide:** https://www.readydays.com/mcp

If your agent environment already has the ReadyDays MCP server connected, call the MCP tools directly (`get_context`, `appointments_slots`, etc.). Otherwise, install and use the `readydays` CLI, which speaks the exact same OAuth 2.1 + MCP 2026-07-28 protocol:

```bash
npm install -g readydays
# or
pnpm add -g readydays
```

---

| Property | Value |
|----------|-------|
| **name** | `readydays` |
| **description** | ReadyDays & Calendário Virtual appointments, holiday stays, shifts, leave, blocked time, and monthly reports over OAuth 2.1 MCP |
| **allowed-tools** | `Bash(readydays:*)` |

---

## Five Hard Rules (Read First)

**Rule 1 — Owner opt-in & OAuth 2.1 first (no API keys).** ReadyDays has no static API keys. Before connecting, the business owner must enable MCP in **Settings → Privacy** (with a separate toggle for write access). Check CLI auth with `readydays auth:status`; if unauthenticated, run `readydays auth:login` (or `readydays auth:login --brand calendario` for Calendário Virtual).

**Rule 2 — Always call `get_context` (`readydays context`) FIRST.** Never guess dates, timezones, locations, roles, or scopes. `get_context` returns the connected business name, IANA `timezone`, `todayLocal`, `nowLocal`, in-scope `locations`, your `role`, `professionalId`, and granted `scopes` (`mcp:read`, `mcp:write`).

**Rule 3 — Check live availability / quotes before every write.**
- **Appointments:** Call `appointments_slots` (`readydays appointments:slots`) before `appointments_create` or `appointments_reschedule`. Pass `excludeId` when checking reschedule slots.
- **Holiday stays:** Call `reservations_search` (`readydays reservations:search`) before `reservations_create`, and call `reservations_quote_change` (`readydays reservations:quote-change`) before `reservations_update` to obtain the required `expectedTotalCents`.
- **Leave:** Call `leave_categories` (`readydays leave:categories`) before `leave_request` to obtain a valid `categoryId`.
- **Customers & services:** Call `customers_list` / `services_list` / `professionals_list` / `locations_list` first to avoid duplicates and never guess IDs.

**Rule 4 — Respect messaging & publishing side effects.**
- These writes send real emails/SMS to customers, guests, or staff: `appointments_create`, `appointments_confirm`, `appointments_reschedule`, `appointments_cancel`, `reservations_create`, `reservations_confirm`, `reservations_update`, `reservations_cancel`, `leave_request`, `leave_approve`, `shifts_publish`, and `shifts_remove` (if already published).
- `shifts_create` and `shifts_update` modify **draft** shifts — staff are not notified until `shifts_publish` is called for that week.
- All write tools have a 30-second server-side idempotency window per OAuth grant family.

**Rule 5 — Respect ReadyDays privacy boundaries & read-only mode.**
- Free-text internal staff notes, customer notes, and custom fields are stripped server-side and never returned over MCP.
- If a business has writes turned off in **Settings → Privacy** or the OAuth token only has `mcp:read`, only read tools are exposed. Never loop retrying a denied write; tell the user to enable writes in **Settings → Privacy** and re-authorize (`readydays auth:login`).

---

## Authentication (CLI)

Check status first:

```bash
readydays auth:status
readydays auth:status --verify
```

Sign in over OAuth 2.1 + PKCE S256 (opens browser with loopback callback on `127.0.0.1`):

```bash
readydays auth:login                    # ReadyDays (https://www.readydays.com)
readydays auth:login --brand calendario # Calendário Virtual (https://www.calendariovirtual.com)
readydays auth:login --read-only        # Request mcp:read only
readydays auth:login --no-open          # Print URL without opening a browser
```

Credentials are stored in `~/.readydays/credentials.json` (`0600`) with automatic rotating refresh-token renewal. For headless/CI runs with a pre-issued token, set `READYDAYS_ACCESS_TOKEN` (and optionally `READYDAYS_ORIGIN` or `READYDAYS_MCP_URL`).

Revoke and sign out:

```bash
readydays auth:logout
```

**Do NOT proceed with other commands until authentication is confirmed.**

---

## Output Format

Every `readydays` CLI command writes valid JSON to `stdout` and diagnostics to `stderr`, so output pipes directly into `jq`:

```bash
readydays context | jq '.business.timezone'
```

Use `readydays tools:list` to inspect the exact tools available for the connected business's active modules, plan, role, and granted scopes.

---

## Core Workflows

### 1. Context & discovery (always start here)

```bash
readydays context
readydays services:list
readydays professionals:list
readydays locations:list
readydays customers:list --q "Alice"
```

### 2. Appointments

```bash
# Check upcoming appointments (max 90-day window; ISO-8601 with offset)
readydays appointments:list \
  --from 2026-12-21T00:00:00+00:00 \
  --to 2026-12-28T00:00:00+00:00

# Check free slots first (professional-id can be a real ID or "any" for managers/admins)
readydays appointments:slots \
  --service-id srv_1 \
  --professional-id any \
  --date 2026-12-22

# Create an appointment (location: in_person | online | at_customer)
readydays appointments:create \
  --service-id srv_1 \
  --professional-id pro_1 \
  --start 2026-12-22T10:30:00+00:00 \
  --location in_person \
  --customer-name "Ana Silva" \
  --customer-email "ana@example.com"

# Confirm, reschedule, complete, no-show, or cancel
readydays appointments:confirm apt_1
readydays appointments:reschedule apt_1 --start 2026-12-23T14:00:00+00:00
readydays appointments:complete apt_1
readydays appointments:no-show apt_1
readydays appointments:cancel apt_1 --reason customer_request
```

### 3. Customers & services

```bash
readydays customers:list --q "Silva" --limit 20
readydays customers:history cust_1
readydays customers:create --name "Tiago M." --email "tiago@example.com" --phone "+351912345678"
readydays customers:update cust_1 --tags "vip,morning"

# Prices are in minor currency units (e.g. 2500 = 25.00 EUR)
readydays services:create --name "Haircut" --duration 30 --price-cents 2500 --locations in_person
readydays services:update srv_1 --price-cents 2800
readydays services:update srv_1 --no-active
```

### 4. Holiday rentals & stays

```bash
readydays properties:list
readydays properties:calendar prop_1 --from 2026-12-22 --days 14

# Always search availability & quote before creating a stay
readydays reservations:search --check-in 2026-12-24 --check-out 2026-12-27 --guests 2

readydays reservations:create \
  --unit-id unit_1 \
  --check-in 2026-12-24 \
  --check-out 2026-12-27 \
  --guests 2 \
  --customer-name "Maria Costa" \
  --customer-email "maria@example.com"

# Always quote a change first to obtain expectedTotalCents before updating
readydays reservations:quote-change res_1 --check-in 2026-12-24 --check-out 2026-12-28 --guests 2
readydays reservations:update res_1 --check-in 2026-12-24 --check-out 2026-12-28 --guests 2 --expected-total-cents 48000

readydays reservations:confirm res_1
readydays reservations:complete res_1
readydays reservations:cancel res_1

# Block / unblock dates (from inclusive, to exclusive)
readydays properties:block --unit-id unit_1 --from 2026-12-30 --to 2027-01-02
readydays properties:unblock blk_1
```

### 5. Schedules, shifts, leave, blocked time & reports

```bash
# Team schedules (1–42 days)
readydays schedules:view --from 2026-12-21 --days 7

# Shift rota (draft -> publish workflow; times accept HH:MM or minutes from midnight)
readydays shifts:list --week-start 2026-12-21
readydays shifts:create --date 2026-12-22 --start 09:00 --end 17:00 --professional-id pro_1
readydays shifts:update shf_1 --start 10:00 --end 18:00
readydays shifts:publish --week-start 2026-12-21
readydays shifts:remove shf_1

# Leave (always fetch leave:categories first)
readydays leave:categories
readydays leave:balance --year 2026
readydays leave:list --from 2026-12-01 --to 2027-01-31
readydays leave:request --professional-id pro_1 --category-id cat_vacation --from 2026-12-28 --to 2026-12-30
readydays leave:approve lv_1 --approve
readydays leave:cancel lv_1

# Blocked time & business closures (audience: everyone | online)
readydays time-off:list
readydays time-off:add --professional-id pro_1 --from 2026-12-24 --to 2026-12-26 --reason "Holiday"
readydays time-off:add --business-wide --from 2026-12-25 --to 2026-12-25 --reason "Christmas Day"
readydays time-off:remove exc_1

# Monthly summary report
readydays reports:summary --month 2026-12
```

---

## Common Gotchas

1. **ISO-8601 timestamps require a timezone offset** — `appointments:list`, `appointments:create`, and `appointments:reschedule` require `YYYY-MM-DDTHH:MM:SS+HH:MM` or `Z` (check `context` for the business timezone). Calendar dates (`--date`, `--check-in`, `--check-out`, `--from`/`--to` on stays/leave/time-off) use `YYYY-MM-DD`.
2. **Prices are in minor currency units (`priceCents`)** — `€25.00` is `2500`, not `25`.
3. **Window limits** — `appointments:list` max 90 days per call; `leave:list` and `reservations:list` max 180 days; `schedules:view` 1–42 days; `properties:calendar` 1–62 days.
4. **Multi-location businesses** — If a call fails with `location-required`, run `readydays locations:list` and pass `--location-id`.
5. **Cancellation reasons** — `appointments:cancel --reason` accepts only `customer_request`, `staff_unavailable`, `schedule_change`, `double_booking`, `unconfirmed`, or `other`.
6. **Generic fallback** — Any newly added ReadyDays MCP tool can be called immediately via `readydays tools:call <tool_name> --args '{...}'`.
