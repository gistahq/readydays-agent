# ReadyDays MCP & OAuth 2.1 Reference

This document maps `readydays-agent` directly to the live MCP server and OAuth 2.1 authorization endpoints implemented in ReadyDays (`gistahq/readydays`).

## Endpoints

Both brands share the same protocol on their canonical `www` origins:

| Brand | Origin | MCP Endpoint (`POST`) |
|---|---|---|
| ReadyDays | `https://www.readydays.com` | `https://www.readydays.com/api/mcp` |
| Calendário Virtual | `https://www.calendariovirtual.com` | `https://www.calendariovirtual.com/api/mcp` |
| Local dev | `http://readydays.localhost:3000` | `http://readydays.localhost:3000/api/mcp` |

### OAuth 2.1 Endpoints

- **Protected Resource Metadata:** `GET /.well-known/oauth-protected-resource/api/mcp`
- **Authorization Server Metadata:** `GET /.well-known/oauth-authorization-server`
- **Authorization Consent:** `GET|POST /oauth/authorize` (`response_type=code`, **PKCE `S256` mandatory**, RFC 8707 `resource`, RFC 9207 `iss`)
- **Dynamic Client Registration (RFC 7591):** `POST /api/oauth/register` (`token_endpoint_auth_method: "none"`, loopback RFC 8252 §7.3 supported)
- **Token Exchange & Rotation:** `POST /api/oauth/token` (`authorization_code`, `refresh_token`; 1h access TTL, 30d refresh TTL, 90d family cap)
- **Revocation (RFC 7009):** `POST /api/oauth/revoke`

### Scopes & Guardrails

- `mcp:read` — Read-only access (20 tools).
- `mcp:write` — Implies `mcp:read`; adds 26 write tools when enabled by the business owner in **Settings → Privacy** (`writesEnabled`) and permitted by the signed-in user's role.
- Free-text notes (`notes`, `customerNotes`, `internalNotes`, `note`, `cancelNote`, `decisionNote`) are stripped server-side from all tool responses.
- Write tools enforce a 30-second per-grant-family idempotency window (successes only).

### MCP Transport Headers

- `POST <origin>/api/mcp`
- `Authorization: Bearer <access_token>`
- `Content-Type: application/json`
- `Accept: application/json, text/event-stream`
- `MCP-Protocol-Version: 2026-07-28`
- `Mcp-Method: tools/list | tools/call`
- `Mcp-Name: <tool_name>` (on `tools/call`)

---

## Complete Tool-to-CLI Mapping (46 Tools)

### Read Tools (`mcp:read` — 20)

| MCP Tool | CLI Command | Notes |
|---|---|---|
| `get_context` | `readydays context` | Call first: timezone, local time, locations, role, scopes |
| `appointments_list` | `readydays appointments:list` | Max 90-day window, ISO-8601 w/ offset, paginated (max 50) |
| `appointments_slots` | `readydays appointments:slots` | Call before `appointments:create` / `appointments:reschedule` |
| `customers_list` | `readydays customers:list` | Cursor-paginated search (`--q`, `--tag`, `--limit` ≤ 50) |
| `customers_history` | `readydays customers:history <id>` | Past & upcoming appointments (up to 50) |
| `services_list` | `readydays services:list` | Durations & prices in minor currency units (`priceCents`) |
| `locations_list` | `readydays locations:list` | Locations with timezones & opening hours |
| `professionals_list` | `readydays professionals:list` | Active bookable/schedulable professionals |
| `schedules_view` | `readydays schedules:view` | Working intervals & absences over 1–42 days |
| `shifts_list` | `readydays shifts:list` | One week of shift rota starting on `--week-start` |
| `leave_list` | `readydays leave:list` | Max 180-day span, up to 50 items |
| `leave_balance` | `readydays leave:balance` | Days used & remaining for calendar year |
| `leave_categories` | `readydays leave:categories` | Call before `leave:request` for valid `categoryId` |
| `time_off_list` | `readydays time-off:list` | Blocked periods & business closures (up to 100) |
| `properties_list` | `readydays properties:list` | Accommodation properties, units, capacities, pricing |
| `properties_calendar` | `readydays properties:calendar <propertyId>` | Free units per night, stays, blocks (1–62 days) |
| `reservations_list` | `readydays reservations:list` | Stays by check-in date (max 180-day span) |
| `reservations_search` | `readydays reservations:search` | Available units & live stay quotes |
| `reservations_quote_change` | `readydays reservations:quote-change <id>` | Call before `reservations:update` for `expectedTotalCents` |
| `reports_summary` | `readydays reports:summary` | Monthly appointment counts & estimated value (`YYYY-MM`) |

### Non-Destructive Write Tools (`mcp:write` — 12)

| MCP Tool | CLI Command | Side Effect |
|---|---|---|
| `appointments_create` | `readydays appointments:create` | Emails/SMSes confirmation to customer |
| `appointments_confirm` | `readydays appointments:confirm <id>` | Emails/SMSes confirmation to customer |
| `appointments_complete` | `readydays appointments:complete <id>` | Marks confirmed appointment completed |
| `customers_create` | `readydays customers:create` | Adds customer to directory |
| `services_create` | `readydays services:create` | Creates bookable service |
| `shifts_create` | `readydays shifts:create` | Creates draft shift (no notification until `shifts:publish`) |
| `leave_request` | `readydays leave:request` | Emails approvers/staff; reports clashing appointments |
| `time_off_add` | `readydays time-off:add` | Blocks professional or whole business (`--business-wide`) |
| `reservations_create` | `readydays reservations:create` | Emails booking confirmation to guest |
| `reservations_confirm` | `readydays reservations:confirm <id>` | Emails confirmation to guest |
| `reservations_complete` | `readydays reservations:complete <id>` | Marks stay completed |
| `properties_block` | `readydays properties:block` | Blocks dates on a unit (`from` inclusive, `to` exclusive) |

### Destructive Write Tools (`mcp:write` — 14)

| MCP Tool | CLI Command | Side Effect |
|---|---|---|
| `appointments_reschedule` | `readydays appointments:reschedule <id>` | Emails/SMSes customer about the change |
| `appointments_cancel` | `readydays appointments:cancel <id>` | Emails/SMSes cancellation notice to customer |
| `appointments_no_show` | `readydays appointments:no-show <id>` | Marks or unmarks no-show |
| `customers_update` | `readydays customers:update <id>` | Partial update; preserves omitted fields & staff notes |
| `services_update` | `readydays services:update <id>` | Partial update (including `--no-active` deactivation) |
| `shifts_update` | `readydays shifts:update <id>` | Marks published shift changed until `shifts:publish` |
| `shifts_remove` | `readydays shifts:remove <id>` | Emails assigned staff if shift was already published |
| `shifts_publish` | `readydays shifts:publish` | Publishes week's drafts/edits; emails affected staff |
| `leave_approve` | `readydays leave:approve <id>` | Approves/rejects request; emails staff member |
| `leave_cancel` | `readydays leave:cancel <id>` | Withdraws pending request or ongoing absence |
| `time_off_remove` | `readydays time-off:remove <id>` | Removes blocked period or closure |
| `reservations_update` | `readydays reservations:update <id>` | Updates stay at quoted price; emails guest |
| `reservations_cancel` | `readydays reservations:cancel <id>` | Cancels stay & frees nights; emails guest |
| `properties_unblock` | `readydays properties:unblock <id>` | Removes accommodation date block |
