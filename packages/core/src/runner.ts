import OpenAI from 'openai';
import type {
  Scenario,
  Trace,
  ConversationTurn,
  ToolCall,
  ScenarioResult,
  ValidationResult,
  AgentTool,
} from './types.js';
import { LLMJudge, type JudgeProvider } from './judge.js';
import { FixtureContextBuilder } from './fixture-context-builder.js';

export interface RunnerOptions {
  model: string;
  tools: Record<string, Function>;
  toolSchemas: AgentTool[];
  systemPrompt?: string;
  useJudge?: boolean;
  judgeProvider?: JudgeProvider;
  judgeModel?: string;
  apiKey?: string;
  fixtures?: Record<string, any>;
  fixturesPosition?: 'before' | 'after';
}

export class ScenarioRunner {
  private client: OpenAI;
  private judge?: LLMJudge;

  constructor(private options: RunnerOptions) {
    this.client = new OpenAI({
      apiKey: options.apiKey || process.env.OPENAI_API_KEY,
    });

    if (options.useJudge !== false) {
      this.judge = new LLMJudge({
        provider: options.judgeProvider || 'openai',
        model: options.judgeModel || 'gpt-4o',
        apiKey: options.apiKey,
      });
    }
  }

  async run(scenario: Scenario, scenarioFixtures?: Record<string, any>): Promise<ScenarioResult> {
    const startTime = Date.now();
    console.log(`\n▶️  Running scenario: ${scenario.id}`);

    try {
      // Execute the conversation
      const trace = await this.executeConversation(scenario, scenarioFixtures);

      // Validate
      const validations: ValidationResult[] = [];

      // Tool presence validation
      validations.push(this.validateToolPresence(scenario, trace));

      // Judge evaluation
      let judgeOutput;
      if (this.judge) {
        console.log('⚖️  Invoking LLM judge...');
        judgeOutput = await this.judge.evaluate(scenario, trace);
        validations.push({
          validator: 'judge',
          passed: judgeOutput.passed,
          message: judgeOutput.justification,
        });
      }

      const passed = validations.every(v => v.passed);
      const duration = Date.now() - startTime;

      const result: ScenarioResult = {
        scenarioId: scenario.id,
        suite: scenario.suite,
        model: this.options.model,
        timestamp: new Date().toISOString(),
        passed,
        duration,
        validations,
        judgeOutput,
        trace,
      };

      console.log(passed ? '✅ PASSED' : '❌ FAILED');
      return result;
    } catch (error) {
      const duration = Date.now() - startTime;
      console.error('❌ Error running scenario:', error);

      return {
        scenarioId: scenario.id,
        suite: scenario.suite,
        model: this.options.model,
        timestamp: new Date().toISOString(),
        passed: false,
        duration,
        validations: [{
          validator: 'runner',
          passed: false,
          message: `Runtime error: ${error}`,
        }],
      };
    }
  }

  private async executeConversation(scenario: Scenario, scenarioFixtures?: Record<string, any>): Promise<Trace> {
    const conversation: ConversationTurn[] = [];
    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [];

    // Build system prompt with context if fixtures are provided
    let finalSystemPrompt = this.options.systemPrompt || 'You are a helpful AI assistant.';

    // Use scenario-specific fixtures if provided, otherwise fall back to runner-level fixtures
    const fixtures = scenarioFixtures || this.options.fixtures;

    if (fixtures && Object.keys(fixtures).length > 0) {
      console.log(`[Runner] Using fixtures for scenario ${scenario.id}:`, Object.keys(fixtures));
      const contextBuilder = new FixtureContextBuilder(fixtures);
      const userContext = contextBuilder.buildFullContext();
      const fixturesPosition = this.options.fixturesPosition || 'after';
      finalSystemPrompt = contextBuilder.buildCacheOptimizedPrompt(
        finalSystemPrompt,
        userContext,
        null,
        fixturesPosition
      );
      console.log(`[Runner] System prompt length after context: ${finalSystemPrompt.length} chars`);
      console.log(`[Runner] Fixtures injected ${fixturesPosition} system prompt`);
    } else {
      console.log(`[Runner] No fixtures provided for scenario ${scenario.id}`);
    }

    messages.push({
      role: 'system',
      content: finalSystemPrompt,
    });

    let turnIndex = 0;

    for (const turn of scenario.turns) {
      if (turn.role !== 'user') continue;

      messages.push({
        role: 'user',
        content: turn.content,
      });

      const toolCalls: ToolCall[] = [];
      let assistantContent = '';
      let iteration = 0;

      while (iteration < 6) {
        const response = await this.client.chat.completions.create({
          model: this.options.model,
          messages,
          tools: this.options.toolSchemas.length > 0 ? this.options.toolSchemas : undefined,
          temperature: 0,
        });

        const assistantMessage = response.choices[0].message;
        const pendingToolCalls = assistantMessage.tool_calls ?? [];

        if (pendingToolCalls.length === 0) {
          const content = assistantMessage.content || '';
          assistantContent = content || assistantContent;
          messages.push({
            role: 'assistant',
            content,
          });
          break;
        }

        messages.push({
          role: 'assistant',
          content: assistantMessage.content || '',
          tool_calls: pendingToolCalls,
        });

        for (const tc of pendingToolCalls) {
          const toolName = tc.function.name;
          let toolArgs: Record<string, any> = {};

          try {
            toolArgs = tc.function.arguments ? JSON.parse(tc.function.arguments) : {};
          } catch (error) {
            toolArgs = { __raw: tc.function.arguments, __parseError: String(error) };
          }

          console.log(`  🔧 Tool call: ${toolName}(${JSON.stringify(toolArgs)})`);

          let result: any;
          const toolImpl = this.options.tools[toolName];
          if (toolImpl) {
            try {
              result = await toolImpl(toolArgs);
            } catch (error) {
              result = { error: String(error) };
            }
          } else {
            result = { simulated: true, tool: toolName, received: toolArgs };
          }

          toolCalls.push({
            name: toolName,
            arguments: toolArgs,
            result,
          });

          messages.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: JSON.stringify(result),
          });
        }

        assistantContent = assistantMessage.content || assistantContent;
        iteration += 1;
      }

      if (iteration >= 6 && assistantContent === '') {
        console.warn('⚠️  Tool-call loop exceeded iteration limit for scenario', scenario.id);
        assistantContent = '[No final assistant response - tool call loop exceeded limit]';
      }

      conversation.push({
        turnIndex,
        user: turn.content,
        assistant: {
          content: assistantContent,
        },
        toolCalls,
      });

      turnIndex++;
    }

    return {
      scenarioId: scenario.id,
      model: this.options.model,
      timestamp: new Date().toISOString(),
      conversation,
    };
  }

  private validateToolPresence(scenario: Scenario, trace: Trace): ValidationResult {
    const expectedTools: string[] = [];

    for (const turn of scenario.turns) {
      if (turn.role === 'assistant_expected') {
        for (const action of turn.actions) {
          if (action.type === 'tool_call') {
            expectedTools.push(action.tool);
          }
        }
      }
    }

    const actualTools = trace.conversation.flatMap(turn =>
      turn.toolCalls.map(tc => tc.name)
    );

    const missingTools = expectedTools.filter(tool => !actualTools.includes(tool));

    return {
      validator: 'tool-presence',
      passed: missingTools.length === 0,
      message: missingTools.length > 0
        ? `Missing tools: ${missingTools.join(', ')}`
        : 'All expected tools called',
      details: { expected: expectedTools, actual: actualTools },
    };
  }
}
