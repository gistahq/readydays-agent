# Changelog

All notable changes to `readydays-agent` will be documented in this file.

## [0.1.0] - 2026-12-21

### Added
- ReadyDays CLI (`readydays`) speaking ReadyDays' hosted **OAuth 2.1 + PKCE S256** flow (DCR + RFC 8252 loopback + rotating refresh tokens + RFC 7009 revocation) and stateless **Streamable HTTP MCP (`2026-07-28`)** endpoint (`https://www.readydays.com/api/mcp` and `https://www.calendariovirtual.com/api/mcp`).
- Full coverage of all 46 ReadyDays MCP tools: `context`, `locations:list`, `professionals:list`, `reports:summary`, `appointments:*`, `customers:*`, `services:*`, `schedules:view`, `shifts:*`, `leave:*`, `time-off:*`, `properties:*`, `reservations:*`, plus generic `tools:list` and `tools:call`.
- Root `SKILL.md` and synced `skills/readydays/SKILL.md` for `npx skills add gistahq/readydays-agent`.
- Hosted MCP configuration (`mcp.json`) and multi-platform plugin manifests for Claude Code, Cursor, Gemini CLI, and Grok Build.
- GitHub Actions workflows for CI checks, skill syncing on release, and npm publishing.
