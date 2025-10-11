# Open Sourcing EvalDeck – Execution Plan

## Phase 0 – Current State Snapshot
- pnpm monorepo with packages `@evaldeck/core`, `@evaldeck/cli`, `@evaldeck/wizard-backend`, and `@evaldeck/wizard-frontend`.
- Generated data lives under `evaldeck/` (datasets, results, fixtures) and several debug/test scripts at repo root.
- Environment file `.env` existed previously; no example template available yet.
- Documentation spread across multiple Markdown files (`README.md`, `QUICKSTART.md`, `GETTING_STARTED.md`, `DASHBOARD.md`, etc.).
- No CI configuration checked in; linting/prettier not configured.
- Community artifacts (license, contributing guide, security policy) absent.

## Phase 1 – Repository Hygiene & Secrets
1. Audit root `.gitignore` and expand to cover generated outputs (`evaldeck/results`, `test-output`, `*.log`, Wizard build artifacts, etc.).
2. Remove committed environment files; add sanitized `.env.example` documenting required provider keys and defaults.
3. Trim generated datasets/results to a minimal sample suite or move to release artifacts; ensure remaining fixtures use workspace-relative paths.
4. Verify no lingering `node_modules` or build outputs are tracked; delete and re-run `pnpm install` after cleanup.

## Phase 2 – Documentation Consolidation
1. Restructure `README.md` to include project overview, quick start, architecture, and links to deeper docs.
2. Create `/docs` directory housing detailed guides (wizard usage, scenario authoring workflow, troubleshooting).
3. Update guidance for scenario creation and dataset storage; ensure instructions reference sanitized datasets.
4. Add getting-started flow for contributors (pnpm install, build, test, scenario run expectations).

## Phase 3 – Tooling, Quality, and CI
1. Introduce shared linting/formatting (`eslint`, `typescript-eslint`, `prettier`) with root scripts and per-package configs.
2. Normalize test locations (`packages/*/test`) and convert ad-hoc scripts into automated tests where feasible.
3. Add GitHub Actions workflows executing `pnpm install`, `pnpm build`, `pnpm test`, targeted wizard frontend build, and fixture Jest suites.
4. Configure Dependabot/Renovate for dependency updates and optionally add gitleaks secrets scanning.

## Phase 4 – Packaging and Release Readiness
1. Update `package.json` files with `files`, `repository`, `bugs`, `homepage`, and ensure `private` flags align with publish intent.
2. Add smoke tests post-build (CLI `--help`, wizard backend health check) and document release checklist.
3. Prepare `CHANGELOG.md` following Keep a Changelog format; tie into upcoming `0.5.x` release.
4. Verify license compatibility for dependencies and confirm SDK usage aligns with provider ToS.

## Phase 5 – Community & Governance
1. Add `LICENSE` (MIT, per current metadata) and clearly describe copyright attribution.
2. Provide `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, issue/PR templates, and a brief `SECURITY.md`.
3. Publish roadmap or project goals (convert `to-do.md` into public-facing plan).
4. Document communication channels (Discussions, email) and maintenance expectations.

## Immediate Next Steps
1. Execute Phase 1 tasks (gitignore updates, env template, dataset/result cleanup).
2. Summarize resulting changes and validate repository builds cleanly with `pnpm build`.
3. Iterate through remaining phases in order, checking in docs and tooling updates as separate commits for review clarity.

