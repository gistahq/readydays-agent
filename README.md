<p align="center">
  <img src="assets/logo.png" alt="ReadyDays" width="96" />
</p>

<h1 align="center">ReadyDays Agent</h1>

<p align="center">
  <strong>Official Agent Skill, Plugin Bundle &amp; CLI for <a href="https://www.readydays.com">ReadyDays</a> (and <a href="https://www.calendariovirtual.com">Calendário Virtual</a>)</strong><br />
  Connect Claude, ChatGPT, Cursor, Gemini CLI, Grok Build, Codex, Qwen Code, OpenClaw, and other AI agents to ReadyDays' hosted <strong>OAuth 2.1 MCP server</strong> — no API keys required.
</p>

<p align="center">
  <a href="https://www.readydays.com/mcp">MCP Setup Guide</a> ·
  <a href="./MCP_REFERENCE.md">MCP &amp; Tool Reference (46 tools)</a> ·
  <a href="./SKILL.md">Agent Skill</a>
</p>

---

## How ReadyDays Connects to AI Agents

ReadyDays runs a hosted, stateless Streamable HTTP **MCP server** (MCP `2026-07-28` + `2025-11-25`) secured by **OAuth 2.1 + PKCE S256** (CIMD &amp; Dynamic Client Registration, rotating refresh tokens, no static API keys):

| Brand | Hosted MCP URL |
|---|---|
| **ReadyDays** (English / International) | `https://www.readydays.com/api/mcp` |
| **Calendário Virtual** (Portuguese / Spanish) | `https://www.calendariovirtual.com/api/mcp` |

### Prerequisite (One-time Owner Opt-In)

MCP access is **off by default** for GDPR compliance:

1. The business owner enables MCP in ReadyDays under **Settings → Privacy**.
2. Optionally toggle **Allow writes** if you want agents to create/modify records (otherwise access stays read-only with `mcp:read`).
3. Each team member signs in with their own ReadyDays account over OAuth 2.1 — every call enforces their live role, location scope, and active modules. Free-text internal and customer notes are never sent to AI clients.

---

## Install as an Agent Skill / Plugin

### Universal Skill (`skills.sh` / OpenClaw / Codex / Antigravity)

```bash
npx skills add gistahq/readydays-agent
```

### Claude Code Plugin

```bash
/plugin marketplace add gistahq/readydays-agent
/plugin install readydays@readydays-agent
```

*(You can also connect Claude web/desktop directly to `https://www.readydays.com/api/mcp` under **Settings → Connectors → Add custom connector**.)*

### Cursor Plugin &amp; MCP

This repository ships `.cursor-plugin/plugin.json` and `.cursor-plugin/mcp.json` pointing to `https://www.readydays.com/api/mcp`.

- **Direct MCP config** (`~/.cursor/mcp.json` or `.cursor/mcp.json`):
  ```json
  {
    "mcpServers": {
      "readydays": {
        "url": "https://www.readydays.com/api/mcp"
      }
    }
  }
  ```
- **Local plugin install (development):**
  ```bash
  git clone https://github.com/gistahq/readydays-agent.git
  ln -s "$(pwd)/readydays-agent" ~/.cursor/plugins/local/readydays
  ```
  Then restart Cursor or run **Developer: Reload Window**.

### Gemini CLI Extension

`gemini-extension.json` bundles both the `readydays` skill and the hosted ReadyDays MCP server (`https://www.readydays.com/api/mcp`):

```bash
gemini extensions install https://github.com/gistahq/readydays-agent
```

Gemini CLI opens your browser to authorize via OAuth 2.1 on first use (run `/mcp auth readydays` to re-authenticate).

### Grok Build Plugin

This repository carries `.grok-plugin/plugin.json`, `.grok-plugin/marketplace.json`, and `.grok-plugin/mcp.json` bundling the `readydays` skill and hosted MCP server (`https://www.readydays.com/api/mcp`).

### Qwen Code

```bash
qwen extensions install gistahq/readydays-agent:readydays
```

---

## Install the CLI

For terminal workflows, shell scripts, and agents that drive CLIs instead of native MCP:

```bash
npm install -g readydays
# or
pnpm add -g readydays
```

Requires **Node.js 20+**. The CLI authenticates over the exact same **OAuth 2.1 + PKCE S256** flow and calls ReadyDays' hosted `/api/mcp` endpoint directly.

---

## Authentication (CLI)

```bash
# Sign in to ReadyDays (opens browser for OAuth 2.1 + PKCE loopback flow)
readydays auth:login

# Sign in to Calendário Virtual instead
readydays auth:login --brand calendario

# Read-only grant (mcp:read only)
readydays auth:login --read-only

# Target a local dev instance
readydays auth:login --origin http://readydays.localhost:3000

# Check status or verify live context
readydays auth:status
readydays auth:status --verify

# Revoke OAuth grant and clear local credentials
readydays auth:logout
```

Credentials are saved in `~/.readydays/credentials.json` (`0600`) and access tokens auto-refresh via rotating refresh tokens. For headless/CI environments, you may also pass `READYDAYS_ACCESS_TOKEN` (with optional `READYDAYS_ORIGIN` or `READYDAYS_MCP_URL`).

---

## CLI Command Highlights (All 46 ReadyDays MCP Tools)

Every command outputs pure JSON to `stdout` (ideal for `jq` and agent parsing) and diagnostics to `stderr`. See [`MCP_REFERENCE.md`](./MCP_REFERENCE.md) for the complete 46-tool reference.

### Context, Directory &amp; Reports

```bash
readydays context                         # Always call first: timezone, local time, locations, role, scopes
readydays services:list
readydays professionals:list
readydays locations:list
readydays reports:summary --month 2026-12
readydays tools:list                      # Inspect tools allowed for your role/plan/scopes
readydays tools:call get_context          # Call any ReadyDays MCP tool directly
```

### Appointments &amp; Customers

```bash
readydays appointments:slots --service-id srv_1 --professional-id any --date 2026-12-22
readydays appointments:create \
  --service-id srv_1 \
  --professional-id pro_1 \
  --start 2026-12-22T10:30:00+00:00 \
  --location in_person \
  --customer-name "Ana Silva" \
  --customer-email "ana@example.com"
readydays appointments:list --from 2026-12-21T00:00:00+00:00 --to 2026-12-28T00:00:00+00:00
readydays appointments:confirm apt_1
readydays appointments:reschedule apt_1 --start 2026-12-23T14:00:00+00:00
readydays appointments:complete apt_1
readydays appointments:no-show apt_1
readydays appointments:cancel apt_1 --reason customer_request

readydays customers:list --q "Silva"
readydays customers:history cust_1
readydays customers:create --name "Tiago M." --email "tiago@example.com"
readydays customers:update cust_1 --tags "vip"
```

### Services

```bash
# Prices use minor currency units (priceCents: 2500 = €25.00)
readydays services:create --name "Haircut" --duration 30 --price-cents 2500 --locations in_person
readydays services:update srv_1 --price-cents 2800
```

### Holiday Rentals &amp; Stays

```bash
readydays properties:list
readydays properties:calendar prop_1 --from 2026-12-22 --days 14
readydays reservations:search --check-in 2026-12-24 --check-out 2026-12-27 --guests 2
readydays reservations:create --json ./examples/create-reservation.json
readydays reservations:quote-change res_1 --check-in 2026-12-24 --check-out 2026-12-28 --guests 2
readydays reservations:update res_1 --check-in 2026-12-24 --check-out 2026-12-28 --guests 2 --expected-total-cents 48000
readydays properties:block --unit-id unit_1 --from 2026-12-30 --to 2027-01-02
```

### Team Schedules, Shifts, Leave &amp; Blocked Time

```bash
readydays schedules:view --from 2026-12-21 --days 7
readydays shifts:list --week-start 2026-12-21
readydays shifts:create --date 2026-12-22 --start 09:00 --end 17:00 --professional-id pro_1
readydays shifts:publish --week-start 2026-12-21

readydays leave:categories
readydays leave:balance --year 2026
readydays leave:request --professional-id pro_1 --category-id cat_vacation --from 2026-12-28 --to 2026-12-30
readydays leave:approve lv_1 --approve

readydays time-off:list
readydays time-off:add --business-wide --from 2026-12-25 --to 2026-12-25 --reason "Christmas Day"
```

---

## Development

```bash
pnpm install
pnpm run typecheck
pnpm run build
pnpm test
pnpm run check-skill
```

When editing `SKILL.md`, run `pnpm run sync-skill` so `skills/readydays/SKILL.md` stays in sync.

---

## License

[MIT](./LICENSE) © Gista Mercadinho, Lda (ReadyDays / Calendário Virtual)
