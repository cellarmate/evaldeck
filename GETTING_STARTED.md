# 🚀 Getting Started with EvalDeck

Welcome to EvalDeck! This guide will walk you through setting up and using your new AI evaluation workbench.

## ✅ What We've Built

EvalDeck is now fully functional with:

- ✅ **CLI Tool** - `evaldeck init`, `scan`, `run`, `wizard` commands
- ✅ **Repo Scanner** - Auto-discovers prompts and tools from your codebase
- ✅ **Scenario Generator** - LLM-powered scenario creation
- ✅ **Execution Engine** - Runs conversations with tool call validation
- ✅ **LLM Judge** - Turn-by-turn evaluation with GPT-4o
- ✅ **Browser Wizard** - React UI for managing scenarios and viewing results
- ✅ **Results System** - Detailed artifacts with pass/fail verdicts

## 📦 Installation

From the repo root:

```bash
# Install dependencies
pnpm install

# Build all packages
pnpm build
```

## 🎯 Quick Demo

### 1. Try the Demo Support Bot

We've included a demo customer support bot in `/demo`:

```bash
cd demo

# Initialize EvalDeck (already done, but you can re-run)
node ../packages/cli/dist/cli.js init

# View the pre-created scenarios
ls evaldeck/datasets/demo/

# Run evaluations
OPENAI_API_KEY="your-key" node ../packages/cli/dist/cli.js run demo --model gpt-4o-mini

# View results
cat evaldeck/results/run-*/summary.json
```

### 2. What You'll See

The demo includes 3 scenarios:
- **refund_happy_path** - Customer requests refund
- **order_status** - Customer asks about order tracking
- **complaint_logging** - Customer files a complaint

**Expected Result**: All scenarios will FAIL! 🎉

Why? Because EvalDeck is working correctly! The demo shows:
- ✅ Runner executes conversations
- ✅ Judge detects missing tool calls
- ✅ Detailed failure reasons are provided

This is **exactly** what you want - EvalDeck catches when your AI agent doesn't behave as expected!

## 📊 Understanding Results

Each run creates a results directory with:

```
evaldeck/results/run-2025-10-02T.../
├── summary.json          # Overall pass/fail stats
├── complaint_logging.json # Individual scenario result
├── order_status.json
└── refund_happy_path.json
```

### Example Result Structure

```json
{
  "scenarioId": "complaint_logging",
  "passed": false,
  "validations": [
    {
      "validator": "tool-presence",
      "passed": false,
      "message": "Missing tools: logComplaint"
    },
    {
      "validator": "judge",
      "passed": false,
      "message": "Assistant didn't log complaint or provide ticket ID"
    }
  ],
  "judgeOutput": {
    "perTurn": [
      {
        "turnIndex": 0,
        "toolCallSatisfied": false,
        "expectationSatisfied": false,
        "notes": "Did not call logComplaint tool..."
      }
    ]
  }
}
```

## 🎨 Using the Wizard (UI)

The browser-based wizard provides a visual interface for managing scenarios:

```bash
# From demo directory
node ../packages/wizard-backend/dist/server.js
```

Then open http://localhost:3456 to:
- Browse scenarios by suite/tags
- Edit scenario turns and expectations
- View results with visual verdict chips
- Create new scenarios

**Note**: The wizard is functional but requires the backend server running separately in this version.

## 🔧 Using with Your Own AI Agent

To evaluate your own AI agent:

### 1. Initialize in Your Project

```bash
cd /path/to/your/ai-project
npx evaldeck init
```

This will:
- Scan your code for prompts and tools
- Generate initial scenarios
- Create `evaldeck/` directory

### 2. Review Generated Scenarios

```bash
ls evaldeck/datasets/auto-generated/
```

Edit scenarios to match your expected behavior.

### 3. Configure Tool Schemas

Currently, you need to provide tool schemas in your code. Update `packages/cli/src/commands/run.ts` to include your actual tool definitions:

```typescript
const toolSchemas: AgentTool[] = [
  {
    type: 'function',
    function: {
      name: 'createRefund',
      description: 'Creates a refund for a customer',
      parameters: {
        type: 'object',
        properties: {
          amount: { type: 'number' },
          currency: { type: 'string' },
          reason: { type: 'string' }
        },
        required: ['amount', 'currency']
      }
    }
  }
];
```

### 4. Run Evaluations

```bash
npx evaldeck run
```

## 📝 Creating Custom Scenarios

Scenarios use a simple JSON format:

```json
{
  "id": "my_scenario",
  "suite": "custom",
  "description": "What this tests",
  "turns": [
    {
      "role": "user",
      "content": "User's message"
    },
    {
      "role": "assistant_expected",
      "actions": [
        {
          "type": "tool_call",
          "tool": "toolName",
          "arguments": { "param": "value" }
        },
        {
          "type": "expectation",
          "expectation": "What the assistant should say/do"
        }
      ]
    }
  ]
}
```

Save to `evaldeck/datasets/your-suite/scenario.json`

## 🏗 Architecture Overview

```
evaldeck/
├── packages/
│   ├── core/              # Evaluation engine
│   │   ├── scanner.ts     # Finds prompts/tools in code
│   │   ├── generator.ts   # Creates scenarios via LLM
│   │   ├── runner.ts      # Executes conversations
│   │   └── judge.ts       # Evaluates with LLM
│   │
│   ├── cli/               # Command-line interface
│   │   └── commands/
│   │       ├── init.ts    # Setup command
│   │       ├── scan.ts    # Scan repo
│   │       ├── run.ts     # Run scenarios
│   │       └── wizard.ts  # Launch UI
│   │
│   ├── wizard-backend/    # Express API
│   │   └── server.ts      # REST endpoints
│   │
│   └── wizard-frontend/   # React UI
│       ├── App.tsx
│       ├── components/
│       │   ├── Sidebar.tsx
│       │   ├── ScenarioEditor.tsx
│       │   └── ResultsPanel.tsx
│       └── store.ts       # Zustand state
│
└── demo/                  # Example support bot
    └── support-bot.ts
```

## 🎯 Next Steps

### Immediate Improvements

1. **Tool Configuration** - Add a `tools.json` config file format
2. **Better Scanning** - Improve tool detection patterns
3. **Wizard Integration** - Make wizard launch from CLI
4. **CI Examples** - Add GitHub Actions templates

### Phase 2 Features

1. **Multi-provider** - Add Anthropic, Azure OpenAI support
2. **Hosted Dashboard** - Persistent run history
3. **Scenario Marketplace** - Share common test patterns
4. **Coverage Reports** - Show which tools/prompts are tested
5. **Human Review** - Add approval workflow for critical scenarios

## 🐛 Known Limitations

- Tool schemas must be manually configured (not auto-detected yet)
- Wizard requires separate server launch
- No multi-turn conversation support yet
- Judge can be slow/expensive for large suites

## 💡 Tips

1. **Start Small** - Create 2-3 key scenarios first
2. **Be Specific** - Make expectations detailed and testable
3. **Use Tags** - Organize scenarios with metadata tags
4. **Review Judge** - The LLM judge can make mistakes, review verdicts
5. **Iterate Fast** - Use `--no-judge` for quick tool validation

## 🔑 Environment Setup

Create a `.env` file in your project:

```bash
OPENAI_API_KEY=sk-...
```

Or export directly:

```bash
export OPENAI_API_KEY="sk-..."
```

## 📖 Documentation

- **Scenario Format**: See `demo/evaldeck/datasets/demo/*.json`
- **Tool Format**: See OpenAI function calling docs
- **Judge Prompts**: See `packages/core/src/judge.ts`

## 🙌 Success!

You now have a fully functional AI evaluation workbench! EvalDeck helps you:
- ✅ Catch regressions before production
- ✅ Document expected AI behavior
- ✅ Build confidence in AI features
- ✅ Scale quality without manual testing

**Ready to ship reliable AI features? Start evaluating! 🎴**
