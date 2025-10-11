# EvalDeck

EvalDeck is an open, repo-aware evaluation workbench for AI product teams. It scans your codebase to discover prompts and tools, autogenerates realistic scenarios, and runs deterministic evaluations with LLM judges. Think of it as CI for conversational flows.

## Key capabilities
- Repo scanner that detects prompts, tool definitions, and supporting fixtures.
- Scenario generator for happy paths, edge cases, and policy compliance checks.
- Deterministic runner that validates tool calls, schemas, and assistant traces.
- Browser-based wizard for editing scenarios and inspecting results.
- CLI that fits into any CI pipeline.

## Quick start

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

The CLI generates `evaldeck/` on demand. Results, history, and tool stubs stay out of version control; keep shareable samples under `examples/`.

## Package overview

| Package | Description | Build command |
| --- | --- | --- |
| `@evaldeck/core` | TypeScript engine for scanning, generation, running, and judging | `pnpm --filter @evaldeck/core build` |
| `@evaldeck/cli` | CLI wrapper exposing `evaldeck` commands | `pnpm --filter @evaldeck/cli build` |
| `@evaldeck/wizard-backend` | Express service that serves scenarios/results to the UI | `pnpm --filter @evaldeck/wizard-backend build` |
| `@evaldeck/wizard-frontend` | React/Vite dashboard for product teams | `pnpm --filter @evaldeck/wizard-frontend build` |

## Documentation

Detailed guides live under [`docs/`](docs/):
- [`getting-started.md`](docs/getting-started.md) – deeper setup instructions and workflow overview.
- [`scenario-authoring.md`](docs/scenario-authoring.md) – best practices for writing scenarios and fixtures.
- [`wizard.md`](docs/wizard.md) – running and using the dashboard UI.
- [`troubleshooting.md`](docs/troubleshooting.md) – common issues and fixes.
- [`roadmap.md`](docs/roadmap.md) – upcoming work and ways to get involved.
- [`CHANGELOG.md`](CHANGELOG.md) – project history and release notes.

## Development tasks

```bash
pnpm dev             # watch mode across packages
pnpm --filter @evaldeck/core test  # package-level tests
pnpm clean           # remove all build artifacts
```

## Contributing

Community guidelines, coding standards, and testing expectations are documented in [`CONTRIBUTING.md`](CONTRIBUTING.md) (to be added as part of the open-source launch plan). We welcome issues and PRs once the public repo is live.

## License

EvalDeck will be released under the MIT License. See [`LICENSE`](LICENSE) once published.

---

Built for AI teams who need confidence before shipping conversational changes.
