# 🎴 EvalDeck

**Open, repo-aware evaluation workbench for AI SaaS teams**

EvalDeck is a developer-first toolkit that auto-discovers AI workflows in your repository and provides structured evaluation with LLM judges. Think "webpack + Storybook" for AI evals.

## ✨ Features

- 🔍 **Auto-Discovery** - Scans your repo for prompts, tools, and AI workflows
- 🎬 **Scenario Generation** - LLM-assisted creation of test scenarios
- ⚖️ **Turn-by-turn Evaluation** - Strict per-turn validation with LLM judges
- 🟣 **Purple Dashboard** - Stunning dark mode UI for product owners
- 🧙 **Browser Wizard** - Beautiful UI for editing scenarios and viewing results
- 🚀 **CI Ready** - CLI tool that fits into your existing pipelines
- 📊 **Rich Results** - Detailed verdict chips showing pass/fail per turn

## 🟣 NEW: Vibey Dashboard for Product Owners

We just shipped the **world's most beautiful evaluation dashboard**:

- **Purple dark mode theme** with gradient effects and glow
- **Overview cards** showing pass rate, failures, and duration
- **Scenario list** with instant search and filtering
- **Drill-down details** with 4 tabs: Summary, Conversation, Expectations, Artifacts
- **PM-friendly** - Non-technical users can understand results instantly
- **Zero friction** - Click, filter, search, download with ease

**See it in action:** [DASHBOARD.md](./DASHBOARD.md)

## 🚀 Quick Start

### Installation

```bash
# Install pnpm if you don't have it
npm install -g pnpm

# Install dependencies
pnpm install

# Build all packages
pnpm build
```

### Initialize in Your Project

```bash
# Navigate to your AI project
cd /path/to/your/project

# Initialize EvalDeck
npx evaldeck init

# This will:
# - Scan your repo for prompts and tools
# - Generate initial test scenarios
# - Create evaldeck/ directory with config
```

### Run Evaluations

```bash
# Run all scenarios
npx evaldeck run

# Run specific suite
npx evaldeck run auto-generated

# Run with specific model
npx evaldeck run --model gpt-4o

# Skip LLM judge (faster, less thorough)
npx evaldeck run --no-judge
```

### Launch the Wizard

```bash
npx evaldeck wizard
```

This opens a browser UI at `http://localhost:3456` where you can:
- Browse and edit scenarios
- Run evaluations with different models
- View detailed results with per-turn verdicts
- Create new test scenarios

## 📁 Project Structure

```
evaldeck/
├── packages/
│   ├── core/           # Core evaluation engine
│   │   ├── scanner.ts  # Repo scanning
│   │   ├── generator.ts # Scenario generation
│   │   ├── runner.ts   # Execution engine
│   │   └── judge.ts    # LLM judge
│   ├── cli/            # Command-line interface
│   └── wizard-*/       # Browser UI (backend + frontend)
├── demo/               # Demo support bot
└── evaldeck/          # Your eval data (auto-generated)
    ├── config.json
    ├── datasets/
    ├── results/
    └── fixtures/
```

## 🎯 How It Works

1. **Scan**: EvalDeck analyzes your codebase to find:
   - Prompt templates (JSON, YAML, or inline)
   - Tool definitions (async functions, API wrappers)
   - Test fixtures and seed data

2. **Generate**: Uses GPT-4o-mini to create realistic scenarios:
   - Happy path cases
   - Error handling
   - Policy compliance
   - Multi-turn conversations

3. **Run**: Executes scenarios against your AI agent:
   - Validates tool calls match expectations
   - Checks schema compliance
   - Runs LLM judge for turn-by-turn assessment

4. **Report**: Produces detailed artifacts:
   - `trace.json` - Full conversation log
   - `result.json` - Pass/fail status
   - `judge.json` - LLM judge verdict
   - `summary.json` - Aggregated metrics

## 📝 Scenario Format

```json
{
  "id": "refund_confirmation_01",
  "suite": "auto-generated",
  "description": "Log refund, ask for reason",
  "turns": [
    {
      "role": "user",
      "content": "I was charged twice, please refund."
    },
    {
      "role": "assistant_expected",
      "actions": [
        {
          "type": "tool_call",
          "tool": "createRefund",
          "arguments": { "amount": 20, "currency": "USD" }
        },
        {
          "type": "expectation",
          "expectation": "Confirm the refund and ask why the charge occurred."
        }
      ]
    }
  ]
}
```

## 🧪 Demo

Try EvalDeck with the included demo support bot:

```bash
# From repo root
cd demo
pnpm install

# Run EvalDeck initialization
npx evaldeck init

# View generated scenarios
ls evaldeck/datasets/auto-generated/

# Run evaluations
npx evaldeck run

# Launch wizard to see results
npx evaldeck wizard
```

## 🛠 Development

```bash
# Install dependencies
pnpm install

# Build all packages
pnpm build

# Watch mode for development
pnpm dev

# Run CLI in dev mode
pnpm cli

# Run wizard in dev mode
pnpm wizard
```

## 🎨 Architecture

- **Core Package** (`@evaldeck/core`): TypeScript modules for scanning, generation, execution, and judging
- **CLI** (`@evaldeck/cli`): Commander-based CLI using Chalk, Ora for beautiful terminal UI
- **Wizard Backend**: Express API server serving scenarios and results
- **Wizard Frontend**: React + Vite + Tailwind CSS for modern, responsive UI

## 🔑 Configuration

Set your OpenAI API key:

```bash
export OPENAI_API_KEY="sk-..."
```

Or create a `.env` file:

```
OPENAI_API_KEY=sk-...
```

## 📊 CI Integration

Add to your GitHub Actions workflow:

```yaml
- name: Run EvalDeck
  run: |
    npx evaldeck run --model gpt-4o
  env:
    OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}
```

Exit code is non-zero if any scenario fails.

## 🚧 Roadmap

- [ ] Multi-provider support (Anthropic, Azure OpenAI)
- [ ] Hosted dashboard with history and trends
- [ ] Scenario marketplace and templates
- [ ] Advanced analytics and coverage reports
- [ ] Human-in-the-loop review workflow
- [ ] Production traffic mirroring

## 📄 License

MIT

## 🙌 Contributing

Contributions welcome! This is an early-stage project with lots of room for improvement.

---

**Built with ❤️ for AI SaaS teams who ship with confidence**
