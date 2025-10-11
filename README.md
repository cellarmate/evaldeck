# EvalDeck

EvalDeck is a repo-aware evaluation workbench for AI product teams. It crawls your source tree to discover prompts and tools, fabricates realistic scenarios, and delivers deterministic verdicts with LLM judges. Think of it as CI pipelines for conversational systems—except with dashboards, fixtures, and a little sparkle. ✨

## Why teams ship with EvalDeck
- 🔎 **Static + semantic scanning** — locate prompt templates, tool adapters, context builders, and fixture references across TypeScript, JavaScript, JSON, and YAML.
- 🧪 **LLM-assisted scenario generation** — synthesize happy paths, guardrails, and policy edge cases tied back to the exact source files that inspired them.
- 🧵 **Deterministic runner** — execute scenarios turn by turn, assert tool calls and payload schemas, and capture every token in judge-ready traces.
- 🧙 **Wizard UI** — launch the React/Vite dashboard to edit scenarios, diff runs, or filter failures without leaving the browser.
- 🔁 **Automation-first CLI** — slot `evaldeck` commands into CI/CD, cron jobs, or bespoke smoke tests with consistent exit codes and artifacts.
- 🪄 **Extensible fixtures** — hydrate scenarios with structured mocks, context builder outputs, or your own dataset loaders.

## Quick start 🚀

Follow the path below to experience the full EvalDeck loop—from install to wizard—in under ten minutes.

### Prerequisites
- Node.js ≥ 18
- pnpm ≥ 8
- LLM credentials (OpenAI by default)

### Install & build
```bash
pnpm install
pnpm build
```

### Configure credentials
Copy `.env.example` to `.env` and fill in the keys you plan to use:

```bash
cp .env.example .env
# edit .env with your provider keys
```

### Run the sample workflow
EvalDeck ships with sanitized examples under `examples/`. Use them to dry-run the toolchain:

```bash
# Register the CLI locally
pnpm cli

# Initialize a workspace in ./evaldeck (creates ignored files)
node packages/cli/dist/cli.js init --examples ./examples

# Execute the sample suite
node packages/cli/dist/cli.js run sample-suite

# Launch the wizard UI (http://localhost:3456)
pnpm wizard
```

## Workspace layout

```
.
├── examples/            # Minimal datasets & fixtures for documentation
├── packages/
│   ├── core/            # Scanning, scenario generation, runner, judge
│   ├── cli/             # Commander-based CLI
│   ├── wizard-backend/  # Express API exposing eval data
│   └── wizard-frontend/ # React + Vite dashboard UI
└── evaldeck/            # Generated workspace (ignored by git)
```

The CLI generates `evaldeck/` on demand. Results, history, and tool stubs stay out of version control; keep shareable samples under `examples/`. Mix and match packages depending on whether you need a headless CLI, the browser wizard, or just the scanning primitives.

## Package overview

| Package | Description | Build command |
| --- | --- | --- |
| `@evaldeck/core` | TypeScript engine for scanning, generation, running, and judging | `pnpm --filter @evaldeck/core build` |
| `@evaldeck/cli` | CLI wrapper exposing `evaldeck` commands | `pnpm --filter @evaldeck/cli build` |
| `@evaldeck/wizard-backend` | Express service that serves scenarios/results to the UI | `pnpm --filter @evaldeck/wizard-backend build` |
| `@evaldeck/wizard-frontend` | React/Vite dashboard for product teams | `pnpm --filter @evaldeck/wizard-frontend build` |

## Documentation 📚

Detailed guides live under [`docs/`](docs/):
- [`getting-started.md`](docs/getting-started.md) – deeper setup instructions and workflow overview.
- [`scenario-authoring.md`](docs/scenario-authoring.md) – best practices for writing scenarios and fixtures.
- [`wizard.md`](docs/wizard.md) – running and using the dashboard UI.
- [`troubleshooting.md`](docs/troubleshooting.md) – common issues and fixes.
- [`roadmap.md`](docs/roadmap.md) – upcoming work and ways to get involved.
- [`CHANGELOG.md`](CHANGELOG.md) – project history and release notes.

## Development tasks 🛠️

```bash
pnpm dev             # watch mode across packages
pnpm --filter @evaldeck/core test  # package-level tests
pnpm clean           # remove all build artifacts
```

## Contributing 🤝

Community guidelines, coding standards, and testing expectations are documented in [`CONTRIBUTING.md`](CONTRIBUTING.md) (to be added as part of the open-source launch plan). We welcome issues and PRs once the public repo is live.

## License 📄

EvalDeck will be released under the MIT License. See [`LICENSE`](LICENSE) once published.

---

Built for AI teams who need confidence before shipping conversational changes. 🚀
