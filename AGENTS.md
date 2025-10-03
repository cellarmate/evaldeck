# Repository Guidelines

## Project Structure & Module Organization
EvalDeck is a pnpm workspace that groups the evaluation engine, CLI, and wizard UI under `packages/`. The TypeScript core engine lives in `packages/core/src` with modules for scanning (`scanner*.ts`), scenario generation (`generator.ts`), execution (`runner.ts`), judging (`judge.ts`), and config management (`config.ts`). The CLI (`packages/cli/src/commands`) wraps those modules to expose `evaldeck` commands. The wizard UI is split across `packages/wizard-backend/src` (Express API + file access) and `packages/wizard-frontend/src` (React + Vite + Tailwind). `demo/` contains a scripted support-bot suite used for smoke tests and sample datasets. `cm/` embeds the CellarMate reference app; treat its `mobile/`, `backend/`, and `wine-scraper/` workspaces as fixtures when refining scanning heuristics—only modify them when the change demonstrably improves compatibility.

## Build, Test, and Development Commands
- `pnpm install` — install workspace dependencies; run after adding packages or pulling lockfile changes.
- `pnpm build` — compile every package via TypeScript project references; ensures cross-package types stay coherent.
- `pnpm dev` — launch watch mode for all packages; ideal when iterating on linked modules.
- `pnpm --filter @evaldeck/core build` — rebuild only the core engine; pair with `--filter` for targeted workflows.
- `pnpm cli` — rebuild the CLI in watch mode; invoke commands with `node packages/cli/dist/cli.js <subcommand>` until publishing.
- `pnpm wizard` — start the wizard backend; run `pnpm --filter @evaldeck/wizard-frontend dev` in a second shell for the UI.
- `OPENAI_API_KEY=... node packages/cli/dist/cli.js run demo` — execute the bundled scenario suite; trims to `--suite <name>` when testing feature-specific datasets.
- `cd cm/mobile && npm test` / `cd cm/backend && npm test` — keep Jest fixtures passing after updating scanners, dataset formats, or TypeScript config shared with the CellarMate repo.
- `pnpm clean` — wipe build artifacts across packages and remove the root `node_modules` directory.

## Coding Style & Naming Conventions
The repository defaults to strict TypeScript with ES modules. Always include `.js` suffixes on relative imports to satisfy Node’s ESM resolver. Use two-space indentation, single quotes, trailing commas in multi-line literals, and named exports where practical. React component files adopt PascalCase (`ScenarioPanel.tsx`), custom hooks prefixed with `use*`, and Zustand stores share the same pattern. CLI handlers favor imperative names (`runScan.ts`, `initProject.ts`). For runtime validation, prefer zod schemas and locate them alongside the consuming module. Keep TODOs actionable (`// TODO(brief-owner): detail`) and delete them once resolved.

## Testing Guidelines
Treat `pnpm build` as the minimum pre-commit gate—it exercises type-checking and surfaces missing exports. Scenario executions act as acceptance tests: after a relevant change, run `node packages/cli/dist/cli.js run <suite>` (with a configured `OPENAI_API_KEY`) and inspect `evaldeck/results/<run>/summary.json`. When adjusting prompt detection or dataset parsing, execute `npm test` inside the `cm/mobile` and `cm/backend` fixtures to verify regression coverage. If you author new demos, store scenarios under `demo/evaldeck/datasets/<suite>/<feature>_<case>.json` to keep suites discoverable. For wizard UI work, lean on Vite’s hot reload and consider adding Playwright screenshots once the UI flow stabilizes.

## Scenario Authoring Workflow
1. Create a focused suite folder under `demo/evaldeck/datasets/` or a project-specific `evaldeck/datasets/` directory.
2. Name scenarios `<feature>_<case>.json` (e.g., `refund_multi_tool.json`) and describe expectations explicitly with `assistant_expected` turns.
3. Use `assistant_reference` blocks for canonical outputs and include `tool_call` expectations when enforcing integrations.
4. Run `node packages/cli/dist/cli.js run <suite>` to generate artifacts. Review `*_diff.json` for judge feedback and iterate until it passes.
5. When scenarios rely on env vars or custom tools, document the prerequisites in the PR description and update `GETTING_STARTED.md` if they become standard.

## Commit & Pull Request Guidelines
Commits follow Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `refactor:`) with imperative subjects ≤72 characters and optional bodies capturing motivation and validation steps. Squash only when cleaning up local spikes; otherwise keep logically separate commits to ease review. Branch from the latest `main`, rebase frequently, and ensure `pnpm build`, relevant scenario runs, and any impacted `cm` tests pass locally before pushing. PRs should include: concise summary, linked issue or roadmap item, verification notes (`pnpm build`, `demo run`, fixture tests), and screenshots or GIFs for UI changes. Request reviewer attention on heuristics or API changes that may affect downstream agents.

## Release & Versioning Practices
Workspace packages track a shared semver (`0.5.x`). When preparing a release, update versions via `pnpm version <type>` and regenerate changelog entries summarizing user-facing changes. Publish sequence: `pnpm build`, smoke-test with `run demo`, run fixture tests, update `README.md` feature highlights, then tag (`git tag vX.Y.Z`) and push. The CLI’s `bin` entry references `dist/cli.js`, so confirm the artifact exists before publishing. Coordinate wizard changes so backend and frontend versions remain compatible; bump both if their APIs diverge.

## Security & Configuration Tips
Handle secrets via `.env` files; `.env` at repo root powers local runs while `.env.local` files in subpackages override postinstall behavior. Required variables include `OPENAI_API_KEY`, and optional ones cover Anthropic/Gemini credentials. Do not commit populated env files—update templates and docs instead. When adding configuration flags, declare defaults in `packages/core/src/config.ts`, surface them via the CLI `config` command, and note whether they propagate to the wizard backend. Rotate tokens regularly and favor provider-scoped keys with least privilege. When dealing with customer repositories, scrub artifacts before sharing logs or screenshots.

## Troubleshooting & Support
- **CLI not found**: run `pnpm cli` to rebuild, then call `node packages/cli/dist/cli.js ...` directly.
- **Scan misses prompts/tools**: enable semantic analysis by exporting `OPENAI_API_KEY` and re-run `scan`; add fixtures in `cm/` replicating troublesome patterns.
- **Wizard blank screen**: ensure backend (`pnpm wizard`) and frontend (`pnpm --filter @evaldeck/wizard-frontend dev`) both run; check CORS settings in `wizard-backend/src/server.ts` if you modified ports.
- **Judge failures**: inspect `evaldeck/results/<run>/*_diff.json` for expectation deltas; tune `JudgeConfig` in `packages/core/src/judge.ts` before adjusting scenarios.
- **Type mismatches between packages**: delete `**/dist` and rerun `pnpm build` to refresh project references.

Following these guidelines keeps EvalDeck reliable for internal development and for the agents who depend on accurate scanning, deterministic datasets, and polished UI workflows. Iterate deliberately, write clear scenarios, and validate every change with both automated gates and real runs.
