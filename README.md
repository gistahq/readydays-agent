<p align="center">
  <img src="assets/logo.svg" alt="ReadyDays" width="96" />
</p>

<h1 align="center">ReadyDays Agent</h1>

<p align="center">
  <strong>CLI & AI Agent Skill for <a href="https://www.readydays.com">ReadyDays</a></strong><br />
  Connect Claude Code, Cursor, Gemini CLI, Grok Build, Codex, Qwen Code, OpenClaw, and other AI agents to manage bookings, live availability, services, customers, team schedules, and working hours.
</p>

---

## Install as an Agent Skill

### Universal (`skills.sh` / OpenClaw / Codex / Antigravity)

```bash
npx skills add gistahq/readydays-agent
```

### Claude Code Plugin

```bash
/plugin marketplace add gistahq/readydays-agent
/plugin install readydays@readydays-agent
```

### Cursor Plugin

This repository ships a Cursor plugin manifest at `.cursor-plugin/plugin.json`.

- **Local install (development):**

  ```bash
  git clone https://github.com/gistahq/readydays-agent.git
  ln -s "$(pwd)/readydays-agent" ~/.cursor/plugins/local/readydays
  ```

  Then restart Cursor or run **Developer: Reload Window**.

### Gemini CLI Extension

This repository includes `gemini-extension.json` at the root and bundles `skills/readydays/SKILL.md`:

```bash
gemini extensions install https://github.com/gistahq/readydays-agent
```

> Tip: Adding the `gemini-cli-extension` GitHub topic to the public repo enables automatic indexing in the Gemini CLI extensions gallery.

### Grok Build Plugin

This repository carries `.grok-plugin/plugin.json` and `.grok-plugin/marketplace.json` so it can be added directly as a Grok Build marketplace source.

### Qwen Code

```bash
qwen extensions install gistahq/readydays-agent:readydays
```

---

## Install the CLI

All skills and plugins above drive the `readydays` CLI. Install it globally:

```bash
npm install -g readydays
# or
pnpm add -g readydays
```

Requires **Node.js 20+**.

---

## Authentication

### Option 1: Environment Variable (Recommended for CI & Cloud Agents)

```bash
export READYDAYS_API_KEY="your_api_key"
# Optional: override the API endpoint (default: https://api.readydays.com)
export READYDAYS_API_URL="https://api.readydays.com"
```

### Option 2: Save Locally

```bash
readydays auth:login --api-key "your_api_key"
```

Credentials are stored in `~/.readydays/credentials.json` with `0600` permissions.

Check or clear authentication at any time:

```bash
readydays auth:status
readydays auth:status --verify
readydays auth:logout
```

---

## CLI Commands

Every command prints valid JSON to `stdout` (ideal for AI agents and `jq`) and errors to `stderr`.

### Bookings

```bash
readydays bookings:list --from 2026-12-21 --to 2026-12-28
readydays bookings:get bkg_123
readydays bookings:create \
  --service-id srv_haircut \
  --start 2026-12-22T10:30:00Z \
  --customer-name "Ana Silva" \
  --customer-email "ana@example.com"
readydays bookings:create --json ./examples/create-booking.json
readydays bookings:reschedule bkg_123 --start 2026-12-23T14:00:00Z
readydays bookings:status bkg_123 --status confirmed
readydays bookings:cancel bkg_123 --reason "Customer requested cancellation"
```

### Availability

```bash
readydays availability:slots --service-id srv_haircut --date 2026-12-22 --timezone Europe/Lisbon
readydays availability:slots --service-id srv_haircut --from 2026-12-22 --to 2026-12-26
```

### Services

```bash
readydays services:list --active
readydays services:get srv_haircut
readydays services:create --name "Haircut" --duration 30 --price 15 --currency EUR
readydays services:update srv_haircut --price 18
readydays services:delete srv_haircut
```

### Customers

```bash
readydays customers:list --search "Tiago"
readydays customers:get cust_123
readydays customers:create --name "Tiago M." --email "tiago@example.com" --phone "+351912345678"
readydays customers:update cust_123 --notes "Prefers morning slots"
```

### Locations, Team, Working Hours & Time Off

```bash
readydays locations:list
readydays team:list
readydays hours:get
readydays hours:set --json ./examples/working-hours.json
readydays timeoff:list --from 2026-12-20 --to 2027-01-05
readydays timeoff:create --start 2026-12-24T00:00:00Z --end 2026-12-26T23:59:59Z --reason "Holiday"
readydays timeoff:delete off_123
```

---

## Connecting to Your ReadyDays API

All REST paths are centralized in `API_PATHS` inside [`src/api.ts`](./src/api.ts) and documented in [`API_CONTRACT.md`](./API_CONTRACT.md). You can point the CLI at a local or staging server with `READYDAYS_API_URL`.

---

## Development

```bash
pnpm install
pnpm run typecheck
pnpm run build
pnpm test
```

When editing `SKILL.md`, run `pnpm run sync-skill` to keep `skills/readydays/SKILL.md` in sync (checked automatically in CI and synced on GitHub releases).

---

## License

[MIT](./LICENSE) © Gista Mercadinho, Lda (ReadyDays)
