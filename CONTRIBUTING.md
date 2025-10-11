# Contributing to EvalDeck

Thanks for taking the time to improve EvalDeck! These guidelines explain how to set up your environment, propose changes, and help us keep quality high as we open source the project.

## Getting set up

1. **Fork & clone** the repository.
2. Install prerequisites (Node ≥ 18, pnpm ≥ 8).
3. Install dependencies and build the workspace:
   ```bash
   pnpm install
   pnpm build
   ```
4. Copy `.env.example` to `.env` and supply any provider keys you plan to use.

See [`docs/getting-started.md`](docs/getting-started.md) for a deeper walkthrough.

## Development workflow

- `pnpm dev` – watch mode across workspace packages.
- `pnpm cli` – rebuilds the CLI in watch mode.
- `pnpm wizard` – starts the wizard backend; run the frontend with `pnpm --filter @evaldeck/wizard-frontend dev`.

### Testing & linting

- `pnpm test` – runs package-level test suites (add a script per package).
- `pnpm lint` – runs ESLint across the repo (warnings are acceptable, but new errors should be fixed).
- `pnpm format` – checks formatting with Prettier (`pnpm format:write` to apply).

Please run `pnpm build` before opening a PR to surface type errors.

## Making changes

1. Create a feature branch off the latest `main`.
2. Keep commits focused and use [Conventional Commit](https://www.conventionalcommits.org/) prefixes (`feat:`, `fix:`, `docs:`, `refactor:`, etc.).
3. Update or add documentation in `docs/` when changing behavior or workflows.
4. Include relevant scenario updates or example datasets in `examples/` (avoid committing generated content under `evaldeck/`).
5. Verify lint, build, and tests pass locally.

## Pull requests

Every PR should include:

- A concise summary of the change.
- Testing notes (commands run, suites exercised).
- Links to related issues or roadmap items.
- Screenshots or recordings for UI changes when possible.

Use the provided pull request template to capture this information.

## Issues and discussions

- **Bug reports**: Provide steps to reproduce, expected vs actual behavior, and environment details.
- **Feature requests**: Describe the problem, not just the solution. Explain how EvalDeck would benefit.
- **Questions**: Use GitHub Discussions once enabled, or open an issue labeled `question`.

## Code of conduct

Participation in this project is governed by the [Code of Conduct](CODE_OF_CONDUCT.md). Please report unacceptable behavior to [security@evaldeck.dev](mailto:security@evaldeck.dev).

We appreciate your contributions—EvalDeck grows stronger with each improvement!
