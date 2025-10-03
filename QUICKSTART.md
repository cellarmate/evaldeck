# ⚡️ EvalDeck QuickStart

One-page reference to get up and running fast.

## 🔥 First Time Setup

```bash
# 1. Install dependencies
pnpm install

# 2. Build everything
pnpm build

# 3. Set your OpenAI key
export OPENAI_API_KEY="sk-..."

# 4. Try the demo
cd demo
node ../packages/cli/dist/cli.js run demo --model gpt-4o-mini
```

## 📋 Common Commands

### Initialize EvalDeck in a Project

```bash
npx evaldeck init
# or with options:
npx evaldeck init --no-scan      # Skip repo scan
npx evaldeck init --no-generate  # Skip scenario generation
```

### Scan Repository

```bash
npx evaldeck scan
npx evaldeck scan -o custom-output.json
```

### Run Evaluations

```bash
npx evaldeck run                 # Run all scenarios
npx evaldeck run demo            # Run specific suite
npx evaldeck run --model gpt-4o  # Use specific model
npx evaldeck run --no-judge      # Skip LLM judge (faster)
npx evaldeck run -o results/     # Custom output dir
```

### Launch Wizard UI

```bash
npx evaldeck wizard
npx evaldeck wizard --port 8080
```

## 📁 Directory Structure After Init

```
your-project/
├── evaldeck/
│   ├── config.json              # EvalDeck configuration
│   ├── scan-results.json        # Last scan output
│   ├── datasets/                # Test scenarios
│   │   ├── auto-generated/      # LLM-generated scenarios
│   │   └── custom/              # Your manual scenarios
│   ├── results/                 # Eval run outputs
│   │   └── run-2025-10-02.../
│   │       ├── summary.json     # Run summary
│   │       └── scenario.json    # Individual results
│   └── fixtures/                # Test data
```

## 📝 Scenario JSON Template

```json
{
  "id": "unique_scenario_id",
  "suite": "suite-name",
  "description": "Brief description of what this tests",
  "metadata": {
    "difficulty": "easy",
    "tags": ["tag1", "tag2"]
  },
  "turns": [
    {
      "role": "user",
      "content": "User message here"
    },
    {
      "role": "assistant_expected",
      "actions": [
        {
          "type": "tool_call",
          "tool": "toolName",
          "arguments": { "key": "value" }
        },
        {
          "type": "expectation",
          "expectation": "Clear, testable expectation of assistant behavior"
        }
      ]
    }
  ]
}
```

## 🎯 Scenario Best Practices

### ✅ Good Expectations

```json
"expectation": "Acknowledge the refund, provide the refund ID, and ask if anything else is needed."
```

- Specific
- Testable
- Multiple clear criteria

### ❌ Bad Expectations

```json
"expectation": "Be helpful."
```

- Too vague
- Not testable
- No clear criteria

## 🔍 Understanding Results

### Validation Types

1. **tool-presence**: Checks if expected tools were called
2. **judge**: LLM evaluates turn-by-turn expectations

### Result Status

```json
{
  "passed": false,
  "validations": [
    {
      "validator": "tool-presence",
      "passed": false,
      "message": "Missing tools: createRefund"
    },
    {
      "validator": "judge",
      "passed": false,
      "message": "Did not confirm refund to user"
    }
  ]
}
```

## 🚦 Exit Codes

- `0` = All scenarios passed
- `1` = One or more scenarios failed

Perfect for CI/CD pipelines!

## 🧪 Development Workflow

```bash
# 1. Make changes to core
cd packages/core
pnpm build

# 2. Make changes to CLI
cd packages/cli
pnpm build

# 3. Make changes to wizard
cd packages/wizard-frontend
pnpm dev  # Live reload

# 4. Build everything
cd ../..
pnpm build
```

## 📊 CI Integration Example

```yaml
# .github/workflows/eval.yml
name: AI Evaluations

on: [push, pull_request]

jobs:
  eval:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: pnpm/action-setup@v2

      - name: Run EvalDeck
        run: npx evaldeck run
        env:
          OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}

      - name: Upload Results
        if: always()
        uses: actions/upload-artifact@v3
        with:
          name: eval-results
          path: evaldeck/results/
```

## 💰 Cost Estimates

Per scenario run:
- **GPT-4o-mini** conversation: ~$0.001
- **GPT-4o** judge: ~$0.005
- **Total per scenario**: ~$0.006

100 scenarios ≈ $0.60

## ⚡️ Performance Tips

1. **Use --no-judge** for fast iteration
2. **Run small suites first** to validate
3. **Cache tool schemas** to avoid reprocessing
4. **Use gpt-4o-mini** for conversations when possible
5. **Parallelize** with future `--parallel` flag

## 🎨 Wizard Shortcuts

Once launched at http://localhost:3456:

- **Scenarios tab**: Browse and filter test cases
- **Results tab**: View historical runs
- **Editor**: Click scenario → Edit turns → Save
- **Run**: Select scenarios → Click Run → Watch verdicts

## 📞 Troubleshooting

### "No scenarios found"

```bash
ls evaldeck/datasets/  # Check if scenarios exist
npx evaldeck init      # Regenerate if needed
```

### "Missing OPENAI_API_KEY"

```bash
export OPENAI_API_KEY="sk-..."
# or create .env file
```

### "Tools not called"

The assistant needs tool schemas configured. Edit the runner to include your tool definitions.

### Build errors

```bash
pnpm clean  # Clean all build artifacts
pnpm install
pnpm build
```

## 🔗 Quick Links

- **Full Guide**: `GETTING_STARTED.md`
- **Product Brief**: `evaldeck-product-brief.md`
- **README**: `README.md`
- **Demo**: `demo/`

---

**Ship AI features with confidence! 🎴**
