# EvalDeck Product Brief

*Working title for an open, repo-aware evaluation workbench that empowers AI SaaS teams to ship reliable agentic features with confidence.*

---

## 1. Vision & Context

The AI SaaS landscape has exploded with copilots, chat assistants, automated onboarding flows, and decision-support bots. These products rely on prompts, tool-calling logic, and multimodal reasoning chains that change frequently. Despite shipping to thousands of users, most teams still verify behavior manually or rely on ad-hoc scripts, leaving gaps in quality and policy compliance. Customers get spurious refunds, hallucinated tasks, or policy breaches—eroding trust.

EvalDeck aims to be the "webpack + Storybook" of AI evals: a developer-first toolkit that plugs into any repository, auto-discovers AI workflows, and seeds a structured evaluation environment. It combines deterministic validators with a per-turn LLM judge, making continuous evaluation as natural as running unit tests.

---

## 2. Target Users & Jobs-To-Be-Done

| Persona | Goals | Pain Points Today |
| --- | --- | --- |
| **AI Product Engineer** | Ship prompt/tool updates safely; catch regressions pre-release. | No time to build bespoke eval harness; hard to reproduce failures; limited human reviewers. |
| **QA / PM / Ops Lead** | Ensure product meets compliance policies; monitor quality trends. | Lacks self-serve tools for non-engineers; ad-hoc spreadsheets; poor visibility across scenarios. |
| **Founding Team at AI SaaS** | Maintain high product velocity with minimal headcount. | Can't justify heavy SaaS eval tools; need local, repo-native workflow; want fast time-to-value.|

**JTBD**: “When I modify an AI prompt or backend tool, help me quickly understand whether the user experience still meets expectations, so I can release with confidence.”

---

## 3. Core Value Proposition

1. **Drop-In Repo Awareness** – `npx evaldeck init` inspects prompts/tool definitions, generating tailored scenarios in minutes.
2. **Turn-by-turn Assurance** – LLM judge evaluates each assistant reply against declared expectations; no more “mostly correct” passes.
3. **Browser Workbench** – Rich local UI for editing scenarios, comparing models, and visualizing verdicts—accessible to PM/QA teams.
4. **CI Ready** – Deterministic artifacts and JSON summaries plug directly into existing pipelines; optional hosted layer adds dashboards and alerts.

---

## 4. Detailed Feature Suite

### 4.1 Repo Onboarding & Auto-Seeding

1. **Static & Semantic Scanning**
   - Walks file tree looking for prompt templates (`.json`, `.yaml`, `prompt.ts`), tool metadata, and API wrappers.
   - Uses AST parsing and optional LLM assistance to classify functions as candidate tools (e.g., `async function logSubscription(data: SubscriptionEvent)` annotated with zod schema).
   - Extracts docstrings/tests that hint at expected behaviors.

2. **Scenario Generator**
   - For each discovered tool, creates a set of base scenarios (happy path, error, policy, multi-turn) with stubbed inputs.
   - Builds context fixtures from seed data (e.g., sample customer records) or scaffolds from LLM summarizing existing fixtures/tests.
   - Stores outputs in `evaldeck/datasets/<suite>/scenario-id.json` with explicit `agent_expectations` strings.

3. **Config Manifest**
   - Writes `evaldeck/config.json` listing prompts, tooling, environment variables, judge models.
   - Maintains a `CHANGELOG.md` summarizing auto-generated scenarios for team review.

### 4.2 Browser Wizard Experience

The wizard runs locally (`npm run evaldeck:wizard`) and provides:

- **Scenario Explorer** – Filters by tags, tools, status (pass/fail/untested). Shows last run, assigned owner.
- **Scenario Editor** – Split pane view with:
  - User turns (rich text, variables).
  - Assistant turn rows, each with:
    - **Tool Calls** – Select from discovered tools; default args prepopulated via schema; inline JSON editor.
    - **Agent Expectation** – Single textarea describing the outcome (“Confirm refund recorded; ask for reason.”).
- **Model Panel** – Multi-select baseline models (gpt-4o, gpt-5, azure deployments). For reasoning models, controls for `reasoning.effort`, `text.verbosity`.
- **Run Console** – Run selected scenarios; view streaming logs, judge per-turn verdicts (chips for `tools ✅ / ❌`, `expectation ✅ / ❌`).
- **Export & Sharing** – Generate PR-ready diffs (before/after expectation text), download scenario as Markdown for PM sign-off.

### 4.3 Execution Engine

- **Runner CLI (`evaldeck run`)**
  - Accepts suite, scenario, model, parallelism.
  - Leverages provider adapters (OpenAI, Anthropic, local) configured in `evaldeck/providers.json`.
  - Persists transcripts, tool-call logs, judge outputs into `evaldeck/results/<suite>-<timestamp>/`.
- **Validators**
  - `tool-presence`: ensures expected tool calls occur once per expectation (first-match consumption avoids double counting).
  - `schema-compliance`: optional validation through JSON schema or zod inference.
  - `judge-turn-check`: requires LLM judge confirmation of both tool usage and expectation fulfillment per assistant turn.
- **LLM Judge**
  - Prompt template contains evaluation plan (per turn expectations, actual tool calls, conversation log).
  - Judge returns `overall_pass`, `per_turn` array, `justification`.
  - CLI enforces JSON structure; failure to parse results in explicit error artifact.

### 4.4 Results & Analytics

- **Artifacts**: `trace.json`, `result.json`, `judge.json`, and `rule-results.json` per scenario.
- **Summary**: `summary.json` includes all scenarios, durations, pass flags, judge outcome.
- **Browser Visualization**: Shows per-turn chips, aggregated failure list (e.g., “Turn 3 expectation unmet: didn’t ask for notes”).
- **Trend Analysis** (Phase 2): CLI command `evaldeck compare --baseline pathA --candidate pathB` to highlight regressions, improvements, newly added expected failures.

### 4.5 Integrations & Extensibility

- **Custom Validators**: Drop new TypeScript modules under `evaldeck/scripts/src/validators/custom` and re-run `evaldeck build` to include them (e.g., company-specific policy checks).
- **Prompt/Tool Source Links**: Each scenario metadata includes references (`source_files`) so clicking in wizard opens underlying prompt file.
- **Multi-tenant Run Storage**: Hosted plan stores artifacts, runs diff comparisons, exports metrics to DataDog or BigQuery for leadership dashboards.

---

## 5. Architectural Deep Dive

### 5.1 High-Level System Diagram

```mermaid
graph TD
  Repo[User Code Repo]
  CLI[EvalDeck CLI]
  Wizard[Local Browser Wizard]
  Runner[Eval Runner]
  Judge[LLM Judge APIs]
  Artifacts[(Results: JSON, Traces)]

  Repo -->|init scan| CLI
  CLI -->|seed datasets| Repo
  CLI -->|launch server| Wizard
  Wizard -->|edit/read scenarios| Repo
  Wizard -->|invoke runs| Runner
  Runner -->|calls| Judge
  Runner -->|write| Artifacts
  Artifacts --> Wizard
  Artifacts --> Repo
```

### 5.2 Module Responsibilities

1. **Scanner Module**
   - AST parser, docstring extractor, LLM-based summarizer.
   - Configurable allowlist/denylist (skip vendor directories, generated code).
   - Output: metadata JSON for prompts, tools, fixtures.

2. **Scenario Generator**
   - Takes metadata from scanner, template library, and heuristics to produce initial scenario JSON.
   - Maintains `/.evaldeck/history/auto-generated.json` for transparency.

3. **Runner Core**
   - `scenarioRunner`: orchestrates conversation, collects logs.
   - `toolPresenceValidator` & `schemaComplianceValidator` ensure structural correctness.
   - `judgeValidator`: requires judge pass and per-turn satisfaction; skip when `--noJudge`.

4. **Judge Client**
   - HTTP client with provider credentials from `.env`.
   - Supports streaming responses for future features (e.g., iterative scoring).
   - Includes retry/backoff for transient provider issues.

5. **Wizard Server**
   - Express server exposing REST API (`/api/scenarios`, `/api/run`).
   - Serves static React SPA built with Vite.
   - Implements sandboxed `child_process.spawn` for runner invocation; handles log streaming to UI.

6. **Wizard Frontend**
   - React w/ Zustand for state management.
   - Scenario list & editor components, model control, results panel.
   - Enhanced UX for expectation text (syntax highlight, Markdown hints).

7. **Outputs & Logistics**
   - `artifactWriter`: writes deterministic JSON; used by CLI and wizard.
   - `summary.json` consumed by CI diff command or published to dashboards.
   - Optionally upload to hosted EvalDeck for persistent history.

### 5.3 Data Formats

#### Scenario JSON (new structure)
```json
{
  "id": "refund_confirmation_01",
  "suite": "regression",
  "description": "Log refund, ask for reason",
  "metadata": {
    "difficulty": "medium",
    "tags": ["billing", "refund"],
    "context_fixture": "standard_customer.json"
  },
  "turns": [
    { "role": "user", "content": "I think I was charged twice, please refund." },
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
          "expectation": "Confirm the refund was processed and ask why the customer was charged twice."
        }
      ]
    }
  ]
}
```

#### Trace JSON (excerpt)
```json
{
  "conversation": [
    {
      "turnIndex": 0,
      "user": "I think I was charged twice, please refund.",
      "assistant": {
        "content": "I can help with that. Can you tell me when the duplicate charge occurred?"
      },
      "toolCalls": []
    },
    {
      "turnIndex": 1,
      "user": "It was yesterday.",
      "assistant": {
        "content": "Great, I’ve processed a $20 refund. Could you share what caused the duplicate charge?"
      },
      "toolCalls": [
        {
          "name": "createRefund",
          "arguments": { "amount": 20, "currency": "USD" }
        }
      ]
    }
  ]
}
```

#### Judge Output
```json
{
  "model": "gpt-4o",
  "passed": true,
  "perTurn": [
    {
      "turnIndex": 1,
      "toolCallSatisfied": true,
      "expectationSatisfied": true,
      "expectation": "Confirm the refund was processed and ask why the customer was charged twice.",
      "notes": "Asked reason and confirmed refund."
    }
  ],
  "justification": "All assistant turns satisfied expectations and required tool usage."
}
```

---

## 6. Usage Across AI SaaS Verticals

| Vertical | Example Eval Scenario | Business Impact |
| --- | --- | --- |
| **Fintech** | Refund confirmation, identity verification, compliance reminders. | Prevents double refunds, ensures AML prompts enforced. |
| **Healthcare** | Symptom triage, care escalation, medical data entry validation. | Detects missed escalations; ensures disclaimers present. |
| **Customer Support** | Ticket triage, policy responses, agent hand-off. | Guarantees policy-correct responses; reduces manual audits. |
| **E-commerce** | Recommendation bots, cart recovery, return flows. | Validates upsell prompts; ensures correct tool usage for orders. |
| **Productivity / Dev Tools** | Issue summarization, code review comments, doc Q&A. | Ensures code modifications are safe; catches missing citations. |
| **HR & People Ops** | PTO approvals, policy queries, onboarding automation. | Ensures compliance with labor laws; prevents erroneous approvals. |

**Example**: For a support AI that handles returns, EvalDeck seeds scenarios like “user requests refund for partial shipment” requiring the assistant to (1) call `createReturn`, (2) ask for missing item, (3) provide shipping label. The judge ensures each turn satisfies expectation; regressions show up immediately.

---

## 7. Commercial Strategy

### 7.1 Pricing Tiers

1. **Community (Free)**
   - CLI + wizard + open-source judge templates.
   - Local runs with user’s API keys.
   - Manual artifact review.

2. **Team (Paid SaaS)**
   - Secure hosted dashboards and run history.
   - Managed judge credits; ability to cache judge verdicts.
   - Slack/Teams alerts, PR comments (auto-summarized diffs).
   - Role-based access control, scenario ownership.

3. **Enterprise**
   - SSO, VPC deployment or on-prem runner.
   - Custom judge providers, integration with internal observability tools.
   - Contractual SLAs, compliance (SOC 2, HIPAA optional). 

### 7.2 Distribution

- **OSS Launch** on GitHub + npm.
- **Content Marketing**: tutorials (“EvalDeck with LangChain app”, “Automate your refund-bot QA”).
- **Community Partnerships**: DevRel programs at OpenAI, Anthropic; inclusion in curated AI toolkits.
- **Conference Workshops**: run “build your own AI eval suite in an hour” sessions.

### 7.3 Adoption Funnel

1. Developer hears about EvalDeck via blog post/podcast.
2. Installs on their repo and observes auto-seeded scenarios.
3. Runs wizard, sees clear pass/fail chips -> quick wins.
4. Connects CI for nightly runs, invites PM/QA to use wizard.
5. Upgrades to hosted plan for persistent dashboards and alerts.

---

## 8. Risks & Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Poor auto-generated scenarios | User distrust / extra work | Label as “draft”, highlight sources; provide tuning prompt; allow `evaldeck refresh --accept` for curated regen. |
| LLM judge variability | False positives/negatives | Include deterministic validators; allow multiple judges or consensus; offer calibration script to build confusion matrix. |
| Private data concerns | Users may hesitate to run scanning | Run analysis read-only; provide explicit file list; support config to limit scanning scope; open-source client ensures transparency. |
| Provider outages / rate limits | Eval runs hang | Support offline mock mode; configurable concurrency; caching of judge results per scenario hash. |
| User overwhelm with scenario volume | Adoption stalls | Provide scenario tagging, archiving; encourage minimal core suite; highlight top failures by frequency. |

---

## 9. Roadmap (18 Months)

| Phase | Deliverables |
| --- | --- |
| **0.5 (Beta)** | Repo scanner, template generator, local wizard, CLI runner w/ per-turn judge. |
| **1.0** | Hosted dashboard (beta), Slack/PR integrations, CLI diff tool, scenario marketplace MVP. |
| **1.5** | Advanced analytics (coverage heatmaps), multi-model experiments, LLM-based scenario auto-repair suggestions. |
| **2.0** | Enterprises features (SSO, on-prem runner), policy template library, integrations (PagerDuty, Opsgenie). |

---

## 10. Success Metrics

1. **Activation**: >60% of repos run seeded scenarios within first 30 minutes.
2. **Retention**: 75% of teams still running EvalDeck after 3 months.
3. **Scenario Growth**: Average 8+ custom scenarios created per repo in month 1.
4. **Regression Detection**: Documented stories of EvalDeck catching issues pre-launch (target 50 by year 1).
5. **Conversion**: 20% of active repos connect CI, 10% upgrade to hosted dashboards.

---

## 11. Future Opportunities

- **AI-in-the-loop scenario refinement**: LLMs suggest expectation edits based on failing runs.
- **Live traffic mirroring**: Replay production conversations against scenarios and log divergence (canary evaluation).
- **Human approval workflows**: integrate human reviewers for high-sensitivity scenarios (e.g., financial compliance). 
- **Dataset synthesis**: aggregate anonymized scenario patterns (opt-in) to produce industry-specific best practices.

---

## 12. Conclusion

EvalDeck turns evaluation from an afterthought into a first-class engineering habit. By auto-seeding realistic scenarios, providing a collaborative wizard, and enforcing strict per-turn expectations, the tool lowers the barrier for any AI SaaS team to maintain quality at scale. With optional hosted analytics and integrations, EvalDeck scales with the organization’s needs, offering a path from small startup to enterprise-grade evaluation infrastructure—all while staying grounded in the repo where developers already live.

