# Project instructions

## Package manager

- Always use `pnpm` to install, update, or remove JavaScript dependencies.
- Run package scripts with `pnpm run <script>` or `pnpm <script>`.
- Use `pnpm dlx` instead of `npx` when appropriate.
- Keep dependency locking in `pnpm-lock.yaml`.

## App changes

- After every application code change, rebuild and reinstall Locky before considering the change complete. Run `pnpm package:win`, then `pnpm install:win`.
- `pnpm install:win` requires an elevated PowerShell session. If installation cannot complete, state clearly that the installed app does not yet include the change.

## Agent skills

### Issue tracker

Issues and specs are local Markdown files under `.scratch/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Use the five default triage labels. See `docs/agents/triage-labels.md`.

### Domain docs

Use the single-context glossary and ADRs. See `docs/agents/domain.md`.
