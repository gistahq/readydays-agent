# Changelog

All notable changes to `readydays-agent` will be documented in this file.

## [0.1.0] - 2026-12-21

### Added
- Initial ReadyDays CLI (`readydays`) with TypeScript, `yargs`, and `tsup`.
- API key authentication via `READYDAYS_API_KEY` and local credentials (`auth:login`, `auth:status`, `auth:logout`).
- Core ReadyDays command groups: `bookings:*`, `availability:slots`, `services:*`, `customers:*`, `locations:list`, `team:list`, `hours:*`, and `timeoff:*`.
- Root `SKILL.md` and synced `skills/readydays/SKILL.md` for `npx skills add gistahq/readydays-agent`.
- Multi-platform plugin manifests for Claude Code, Cursor, Gemini CLI, and Grok Build.
- GitHub Actions workflows for CI checks, skill syncing on release, and npm publishing.
