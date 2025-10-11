export interface ToolCallAction {
  type: 'tool_call';
  tool: string;
  arguments: Record<string, any>;
  description?: string;
}

export interface ExpectationAction {
  type: 'expectation';
  expectation: string;
  description?: string;
}

export type Action = ToolCallAction | ExpectationAction;

export interface AssistantExpectedTurn {
  role: 'assistant_expected';
  actions: Action[];
}

export interface UserTurn {
  role: 'user';
  content: string;
}

export type Turn = UserTurn | AssistantExpectedTurn;

export interface Scenario {
  id: string;
  suite: string;
  description: string;
  metadata?: {
    tags?: string[];
    context_fixture?: string;
    source_files?: string[];
    promptId?: string;
    selectedFixtures?: string[];
    fixturesPosition?: 'before' | 'after';
    testModel?: string;
  };
  turns: Turn[];
}

export interface PerTurnJudgment {
  turnIndex: number;
  toolCallSatisfied: boolean;
  expectationSatisfied: boolean;
  expectation: string;
  notes: string;
}

export interface JudgeOutput {
  model: string;
  passed: boolean;
  perTurn: PerTurnJudgment[];
  justification: string;
}

export interface ToolCall {
  name: string;
  arguments: Record<string, any>;
  result?: any;
}

export interface ConversationTurn {
  turnIndex: number;
  user: string;
  assistant: {
    content: string;
  };
  toolCalls: ToolCall[];
}

export interface Trace {
  scenarioId: string;
  model: string;
  timestamp: string;
  conversation: ConversationTurn[];
}

export interface ValidationResult {
  validator: string;
  passed: boolean;
  message?: string;
  details?: any;
}

export interface ScenarioResult {
  scenarioId: string;
  suite: string;
  model: string;
  timestamp: string;
  passed: boolean;
  duration: number;
  validations?: ValidationResult[];
  judgeOutput?: JudgeOutput;
  trace?: Trace;
}

export interface RunSummary {
  run: string;
  totalScenarios: number;
  passed: number;
  failed: number;
  duration: number;
  timestamp: string;
  results: ScenarioResult[];
}

export interface PromptMetadata {
  path: string;
  type: 'template' | 'system' | 'function';
  content: string;
  rawContent?: string;
  selectionId?: string;
  requiredTools?: string[];
  contextHints?: {
    fileName?: string;
    exportName?: string;
    variableName?: string;
    usageCount?: number;
    relatedPrompts?: string[];
  };
  charCount?: number;
}

export interface ToolMetadata {
  name: string;
  description?: string;
  path: string;
  schema?: any;
  parameters?: Record<string, any>;
  usedInPrompts?: string[];
  exportContext?: string;
  hasSchema?: boolean;
}

export interface ScanResult {
  prompts: PromptMetadata[];
  tools: ToolMetadata[];
  fixtures: string[];
}

export interface FixtureItem {
  name: string;
  path: string;
  data?: any;
}
