# Scenario Authoring

EvalDeck scenarios describe expected conversations, tool usage, and validations. This guide summarizes best practices when crafting suites.

## File layout

- Store scenarios under `evaldeck/datasets/<suite>/`.
- Use snake_case filenames with an explicit case identifier, e.g. `refund_multi_tool_001.json`.
- Keep shareable examples in `examples/` rather than committing production datasets.

## Scenario schema

```jsonc
{
  "id": "refund_multi_tool_001",
  "suite": "refunds",
  "description": "Customer requests refund with missing order number",
  "metadata": {
    "tags": ["edge", "refunds"],
    "fixturesPath": "../../fixtures/sample-fixtures.json",
    "promptId": "index__MAIN_CHAT",
    "testModel": "gpt-4o"
  },
  "turns": [
    { "role": "user", "content": "..." },
    {
      "role": "assistant_expected",
      "actions": [
        { "type": "tool_call", "tool": "createRefund", "arguments": {} },
        { "type": "expectation", "expectation": "..." }
      ]
    }
  ]
}
```

### Required fields
- `id`: Unique per scenario; include suite and case identifier.
- `suite`: Groups related scenarios.
- `description`: Short explainer for humans reviewing failures.
- `turns`: Alternating `user` and `assistant_expected` turns.

### Optional metadata
- `tags`: Label scenarios for filtering (`auto-generated`, `edge`, `policy`, etc.).
- `fixturesPath`: Relative path to fixture JSON (optional).
- `promptId`: Named prompt template discovered by the scanner.
- `testModel`: Default model to prefer for this scenario.

## Writing expectations

- Use `assistant_expected` turns to describe the assistant's responsibilities.
- Combine `tool_call`, `expectation`, and `assertion` actions to mix structural and semantic requirements.
- Keep expectations deterministic—avoid referencing volatile values such as timestamps or random IDs.

## Fixture management

- Store reusable data in `evaldeck/fixtures/*.json`.
- Reference fixtures with workspace-relative paths to avoid leaking absolute machine paths.
- Consider projecting fixtures from your production data, but anonymize sensitive fields before committing.

## Suites & history

- Group related scenarios (e.g. `refunds`, `wine-management`, `policy-hardening`) to speed up targeted runs.
- EvalDeck records run history per scenario; prune history before committing or rely on `.gitignore` to keep it out of git.

## Tips

- Start with two or three happy paths and a couple of edge cases per feature.
- Document prerequisites (env vars, external APIs) in your PR or suite README.
- When debugging, run `node packages/cli/dist/cli.js run <suite> --inspect` (coming soon) to step through tool interactions.
- Store canonical assistant responses in `assistant_reference` blocks when you need strict text diffs.

## Additional resources

- [`getting-started.md`](getting-started.md) – CLI workflow overview.
- [`wizard.md`](wizard.md) – Editing scenarios inside the UI.
- [`troubleshooting.md`](troubleshooting.md) – Resolving common evaluation failures.
