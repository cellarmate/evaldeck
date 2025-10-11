# Wizard UI

The EvalDeck wizard pairs the backend (`@evaldeck/wizard-backend`) with a React/Vite frontend to provide a rich interface for scenario management and results review.

## Starting the wizard

```bash
# Terminal 1 – backend
pnpm wizard

# Terminal 2 – frontend
pnpm --filter @evaldeck/wizard-frontend dev
```

By default the backend listens on `http://localhost:3456` and the frontend on `http://localhost:5173`.

### Environment variables

| Variable | Default | Description |
| --- | --- | --- |
| `OPENAI_API_KEY` | — | Required for semantic scanning, scenario generation, and judging initiated via the UI. |
| `WIZARD_PORT` | `3456` | Override to run multiple instances. |

### Production build

```bash
pnpm --filter @evaldeck/wizard-frontend build
pnpm --filter @evaldeck/wizard-backend build
```

Serve the compiled frontend from your infrastructure or proxy requests through the backend.

## Features

- **Dashboard overview** – Pass rate, failure counts, and run duration summaries.
- **Scenario list** – Filter by suite or tags, search by name.
- **Scenario editor** – Modify turns, expectations, and metadata with live validation.
- **Result drill-down** – Inspect execution traces, tool calls, judge verdicts, and diffs.
- **Run controls** – Trigger targeted suite runs using saved provider keys.

## File access

The backend interacts with the local filesystem to read/write under `evaldeck/`. Ensure the CLI has generated a workspace before launching the wizard.

## Security considerations

- Treat the wizard as a development tool. If you deploy it, protect the backend with authentication and TLS.
- Avoid storing plaintext provider keys in the browser. The backend loads credentials from environment variables.

## Troubleshooting

See [`troubleshooting.md`](troubleshooting.md) for port conflicts, credential issues, and cache resets.
