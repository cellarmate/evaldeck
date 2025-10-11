# Troubleshooting

Common issues and quick fixes when working with EvalDeck.

## CLI not found

- Run `pnpm cli` to rebuild the CLI in watch mode.
- Invoke commands via `node packages/cli/dist/cli.js <subcommand>` until the package is published globally.

## Missing prompts or tools

- Ensure `OPENAI_API_KEY` is available when running scans with semantic analysis.
- Add project-specific adapters if your prompts/tools live in unconventional locations; inspect `packages/core/src/scanner*.ts` for extension points.
- Add synthetic fixtures to reproduce tricky patterns before adjusting heuristics.

## Wizard shows a blank screen

- Confirm both backend (`pnpm wizard`) and frontend (`pnpm --filter @evaldeck/wizard-frontend dev`) processes are running.
- Check CORS settings in `packages/wizard-backend/src/server.ts` if you changed ports.
- Clear the frontend service worker cache or restart Vite if stale assets persist.

## Judge failures are noisy

- Inspect `evaldeck/results/<run>/summary.json` and the per-scenario diff files.
- Tune judge configuration in `packages/core/src/judge.ts` before relaxing scenario expectations.
- When expanding coverage, add regression tests to the CellarMate fixtures (`cm/mobile`, `cm/backend`) once those workspaces are restored.

## Type mismatches between packages

- Run `pnpm clean && pnpm build` to refresh TypeScript project references.
- Delete any stray `dist/` folders left behind by manual builds.

## API limits or rate caps

- Configure provider-specific rate limiting and backoff in `packages/core/src/config.ts`.
- Consider using traced playback runs (coming soon) when you need deterministic replays without hitting live APIs.

## Need more help?

Open a GitHub discussion or issue once the repository is public, or reach out via the security contact listed in `SECURITY.md` for sensitive reports.
