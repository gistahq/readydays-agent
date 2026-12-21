# Contributing to ReadyDays Agent

Thank you for contributing to `readydays-agent`!

## Local Setup

```bash
pnpm install
pnpm run typecheck
pnpm run build
pnpm test
```

## Keeping `SKILL.md` in Sync

Edit the root `SKILL.md` as the single source of truth, then sync it to the bundled plugin path before committing:

```bash
pnpm run sync-skill
pnpm run check-skill
```

## Releasing

1. Bump the version in `package.json`, `gemini-extension.json`, `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `.cursor-plugin/plugin.json`, `.cursor-plugin/marketplace.json`, and `.grok-plugin/plugin.json`.
2. Update `CHANGELOG.md`.
3. Create and publish a GitHub Release tagged `v<version>` (e.g. `v0.1.0`).
   - `.github/workflows/sync-skill.yml` syncs `skills/readydays/SKILL.md` on `main`.
   - `.github/workflows/publish-npm.yml` verifies the tag matches `package.json` and publishes to npm (requires the `NPM_TOKEN` repository secret).
