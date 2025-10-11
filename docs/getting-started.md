# Getting Started

This guide walks through a typical EvalDeck workflow from initial setup to running your first evaluation suite.

## 1. Install dependencies

```bash
pnpm install
pnpm build
```

Each workspace package compiles to `dist/` via TypeScript project references. Run `pnpm clean` if you need to remove artifacts before a fresh build.

## 2. Configure environment variables

Create a `.env` file based on `.env.example`:

```bash
cp .env.example .env
```

| Variable | Required | Description |
| --- | --- | --- |
| `OPENAI_API_KEY` | ✅ | Used for semantic scanning, scenario generation, and LLM judging. |
| `ANTHROPIC_API_KEY` | Optional | Enables Anthropic-backed generation or judging (coming soon). |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Optional | Enables Gemini-backed workflows (coming soon). |
| `WIZARD_PORT` | Optional | Overrides the backend port (default `3456`). |

Keys are loaded with `dotenv` by the CLI, core engine, and wizard backend.

## 3. Initialize a workspace

```bash
node packages/cli/dist/cli.js init
```

Initialization creates the following structure (ignored by git):

```
evaldeck/
├── config.json
├── datasets/
├── fixtures/
├── history/
├── results/
└── tools/
```

You can seed the workspace with sanitized examples by passing `--examples ./examples`.

## 4. Run evaluations

```bash
# Run entire suite
node packages/cli/dist/cli.js run

# Target a suite
node packages/cli/dist/cli.js run sample-suite

# Override model (if supported by providers)
node packages/cli/dist/cli.js run sample-suite --model gpt-4o
```

Evaluation artifacts are written to `evaldeck/results/<timestamp>/`.

## 5. Inspect results in the wizard

```bash
pnpm wizard
```

The backend exposes REST endpoints at `http://localhost:3456`. Launch the frontend in a second terminal:

```bash
pnpm --filter @evaldeck/wizard-frontend dev
```

Visit `http://localhost:5173` to interact with the React dashboard (Vite dev server).

## 6. Prepare for CI

Add the CLI to your pipeline (example GitHub Actions snippet):

```yaml
- uses: actions/setup-node@v4
  with:
    node-version: 20
- uses: pnpm/action-setup@v4
  with:
    version: 9
- run: pnpm install
- run: pnpm build
- run: node packages/cli/dist/cli.js run
  env:
    OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}
```

The command exits non-zero when any scenario fails.

## Next steps
- Author new scenarios (see [`scenario-authoring.md`](scenario-authoring.md)).
- Hook the wizard into your evaluation workflow.
- Contribute improvements once the community guidelines are published.
