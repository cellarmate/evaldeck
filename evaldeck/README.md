# EvalDeck Workspace Directory

This folder is created by the EvalDeck CLI when you run `evaldeck init`. It stores:

- `config.json` – CLI configuration for your project.
- `datasets/` – Scenario JSON files describing evaluation suites.
- `fixtures/` – Optional fixture data referenced by scenarios and tools.
- `results/` – Evaluation run outputs, grouped by timestamp.
- `history/` – Scenario run history for the dashboard.
- `tools/` – Generated tool adapters.

The repository keeps this directory empty so cloned copies start clean. After running the CLI, the generated contents are ignored by git (see `.gitignore`). Feel free to add your own sanitized sample datasets under `examples/` instead of committing them here.
