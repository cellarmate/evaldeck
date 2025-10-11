import { z } from 'zod';

// ============================================================================
// Scenario Types
// ============================================================================

export const ToolCallActionSchema = z.object({
  type: z.literal('tool_call'),
  tool: z.string(),
  arguments: z.record(z.any()),
});

export const ExpectationActionSchema = z.object({
  type: z.literal('expectation'),
  expectation: z.string(),
});

export const AssistantExpectedTurnSchema = z.object({
  role: z.literal('assistant_expected'),
  actions: z.array(z.union([ToolCallActionSchema, ExpectationActionSchema])),
});

export const UserTurnSchema = z.object({
  role: z.literal('user'),
  content: z.string(),
});

export const TurnSchema = z.union([UserTurnSchema, AssistantExpectedTurnSchema]);

export const ScenarioSchema = z.object({
  id: z.string(),
  suite: z.string(),
  description: z.string(),
  metadata: z.object({
    difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
    tags: z.array(z.string()).optional(),
    context_fixture: z.string().optional(),
    source_files: z.array(z.string()).optional(),
    promptId: z.string().optional(),
    fixturesPath: z.string().optional(),
  }).optional(),
  turns: z.array(TurnSchema),
  fixtures: z.record(z.any()).optional(),
});

export type ToolCallAction = z.infer<typeof ToolCallActionSchema>;
export type ExpectationAction = z.infer<typeof ExpectationActionSchema>;
export type AssistantExpectedTurn = z.infer<typeof AssistantExpectedTurnSchema>;
export type UserTurn = z.infer<typeof UserTurnSchema>;
export type Turn = z.infer<typeof TurnSchema>;
export type Scenario = z.infer<typeof ScenarioSchema>;

// ============================================================================
// Trace Types
// ============================================================================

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

// ============================================================================
// Judge Types
// ============================================================================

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

// ============================================================================
// Result Types
// ============================================================================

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
  validations: ValidationResult[];
  judgeOutput?: JudgeOutput;
  trace?: Trace;
}

export interface RunSummary {
  timestamp: string;
  model: string;
  judgeProvider?: string;
  judgeModel?: string;
  totalScenarios: number;
  passed: number;
  failed: number;
  duration: number;
  results: ScenarioResult[];
}

// ============================================================================
// Scanner Types
// ============================================================================

export interface DynamicVariable {
  placeholder: string;        // "${...}" in the template
  type: 'expression' | 'variable' | 'function_call' | 'member_expression';
  code?: string;              // Original code: "new Date().toLocaleDateString(...)"
  variablePath?: string;      // "wine.producer", "user.name"
  defaultMock?: any;          // Auto-generated mock value
  description?: string;       // AI-inferred description
  astNode?: string;           // AST node type for debugging
}

export interface PromptContextHints {
  fileName?: string;          // File where prompt is defined
  exportName?: string;        // "MAIN_CHAT", "MINI_CHAT"
  variableName?: string;      // Variable name if assigned to const/let
  usageCount?: number;        // How many times referenced
  relatedPrompts?: string[];  // Other prompts in same file
  detectedTools?: string[];   // Tools referenced in the prompt
}

export interface ContextBuilderInfo {
  detected: boolean;                    // Whether context building was detected
  builderFunction?: string;             // Name of builder function (e.g., "buildCacheOptimizedPrompt")
  contextFunction?: string;             // Name of context fetch function (e.g., "fetchFullContext")
  fixtureReferences?: string[];         // Referenced fixtures (e.g., ["cellar", "user", "consumptions"])
  buildPattern?: 'cache-optimized' | 'simple-concat' | 'template-interpolation' | 'custom';
}

export interface PromptMetadata {
  path: string;
  type: 'template' | 'system' | 'function';
  content: string;                    // Template with ${...} placeholders
  rawContent?: string;                // Original source code (if different)
  variables?: DynamicVariable[];      // Dynamic parts extracted
  requiredTools?: string[];           // Associated tools (detected from same file/context)
  contextHints?: PromptContextHints;  // Usage hints
  contextBuilder?: ContextBuilderInfo; // Context building pattern info
  charCount?: number;                 // Character count for display
}

export interface ToolMetadata {
  name: string;
  description?: string;
  path: string;
  schema?: any;
  parameters?: Record<string, any>;
  usedInPrompts?: string[];          // Which prompts reference this tool
  exportContext?: string;            // "WINE_FUNCTIONS", "TOOLS", etc.
  hasSchema?: boolean;               // Whether tool has a complete schema
}

export interface ContextBuilderMetadata {
  path: string;
  className?: string;
  methods: {
    name: string;
    type: 'context_builder' | 'data_fetcher' | 'formatter';
    dataReferences: string[];  // e.g., ["user", "cellar", "consumptions"]
    returnType?: string;
  }[];
  dataDependencies: string[];  // All data sources this builder uses
  outputStructure?: {
    type: 'narrative' | 'structured' | 'cache-optimized' | 'mixed';
    fields?: string[];
  };
  connectedPrompts?: string[];  // Prompts that use this context builder
}

export interface ScanResult {
  prompts: PromptMetadata[];
  tools: ToolMetadata[];
  contextBuilders: ContextBuilderMetadata[];
  fixtures: string[];
}

// ============================================================================
// Config Types
// ============================================================================

export interface ProviderConfig {
  type: 'openai' | 'anthropic' | 'azure';
  apiKey?: string;
  baseURL?: string;
  models?: string[];
}

export interface EvalDeckConfig {
  version: string;
  providers: Record<string, ProviderConfig>;
  defaultProvider: string;
  judgeModel: string;
  scanPaths: string[];
  excludePaths: string[];
}

// ============================================================================
// Agent Types (for testing)
// ============================================================================

export interface AgentMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: {
      name: string;
      arguments: string;
    };
  }>;
}

export interface AgentTool {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: any;
  };
}
