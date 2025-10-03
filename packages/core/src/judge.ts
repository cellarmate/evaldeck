import OpenAI from 'openai';
import Anthropic from '@anthropic-ai/sdk';
import { GoogleGenerativeAI } from '@google/generative-ai';
import type { Scenario, Trace, JudgeOutput, PerTurnJudgment } from './types.js';

export type JudgeProvider = 'openai' | 'anthropic' | 'google';

export interface JudgeConfig {
  provider: JudgeProvider;
  model: string;
  apiKey?: string;
}

export class LLMJudge {
  private provider: JudgeProvider;
  private model: string;
  private openaiClient?: OpenAI;
  private anthropicClient?: Anthropic;
  private googleClient?: GoogleGenerativeAI;

  constructor(config: JudgeConfig) {
    this.provider = config.provider;
    this.model = config.model;

    switch (config.provider) {
      case 'openai':
        this.openaiClient = new OpenAI({
          apiKey: config.apiKey || process.env.OPENAI_API_KEY,
        });
        break;
      case 'anthropic':
        this.anthropicClient = new Anthropic({
          apiKey: config.apiKey || process.env.ANTHROPIC_API_KEY,
        });
        break;
      case 'google':
        const googleApiKey = config.apiKey || process.env.GOOGLE_API_KEY;
        if (!googleApiKey) {
          throw new Error('GOOGLE_API_KEY is required for Google provider');
        }
        this.googleClient = new GoogleGenerativeAI(googleApiKey);
        break;
    }
  }

  async evaluate(scenario: Scenario, trace: Trace): Promise<JudgeOutput> {
    const prompt = this.buildJudgePrompt(scenario, trace);

    try {
      let resultText: string;

      switch (this.provider) {
        case 'openai':
          resultText = await this.evaluateWithOpenAI(prompt);
          break;
        case 'anthropic':
          resultText = await this.evaluateWithAnthropic(prompt);
          break;
        case 'google':
          resultText = await this.evaluateWithGoogle(prompt);
          break;
        default:
          throw new Error(`Unknown provider: ${this.provider}`);
      }

      const result = JSON.parse(resultText);

      return {
        model: this.model,
        passed: result.passed || false,
        perTurn: result.perTurn || [],
        justification: result.justification || 'No justification provided',
      };
    } catch (error) {
      console.error('Judge evaluation failed:', error);
      throw error;
    }
  }

  private async evaluateWithOpenAI(prompt: string): Promise<string> {
    if (!this.openaiClient) {
      throw new Error('OpenAI client not initialized');
    }

    const response = await this.openaiClient.chat.completions.create({
      model: this.model,
      messages: [
        {
          role: 'system',
          content: 'You are an expert AI evaluation judge. Your job is to assess whether an AI assistant\'s behavior matches the expected outcomes defined in a test scenario. Be strict but fair in your evaluation.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      response_format: { type: 'json_object' },
      temperature: 0.1,
    });

    const content = response.choices[0].message.content;
    if (!content) {
      throw new Error('OpenAI returned empty response');
    }

    return content;
  }

  private async evaluateWithAnthropic(prompt: string): Promise<string> {
    if (!this.anthropicClient) {
      throw new Error('Anthropic client not initialized');
    }

    const response = await this.anthropicClient.messages.create({
      model: this.model,
      max_tokens: 4096,
      temperature: 0.1,
      system: 'You are an expert AI evaluation judge. Your job is to assess whether an AI assistant\'s behavior matches the expected outcomes defined in a test scenario. Be strict but fair in your evaluation. Always respond with valid JSON.',
      messages: [
        {
          role: 'user',
          content: prompt + '\n\nRespond with ONLY valid JSON, no other text.',
        }
      ],
    });

    const content = response.content[0];
    if (content.type !== 'text') {
      throw new Error('Anthropic returned non-text response');
    }

    return content.text;
  }

  private async evaluateWithGoogle(prompt: string): Promise<string> {
    if (!this.googleClient) {
      throw new Error('Google client not initialized');
    }

    const model = this.googleClient.getGenerativeModel({
      model: this.model,
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
      },
    });

    const systemPrompt = 'You are an expert AI evaluation judge. Your job is to assess whether an AI assistant\'s behavior matches the expected outcomes defined in a test scenario. Be strict but fair in your evaluation. Always respond with valid JSON.';

    const result = await model.generateContent(`${systemPrompt}\n\n${prompt}`);
    const response = result.response;
    const text = response.text();

    if (!text) {
      throw new Error('Google returned empty response');
    }

    return text;
  }

  private buildJudgePrompt(scenario: Scenario, trace: Trace): string {
    // Extract expectations from scenario
    const expectations: Array<{ turnIndex: number; tools: string[]; expectation: string }> = [];

    let turnIndex = 0;
    for (const turn of scenario.turns) {
      if (turn.role === 'assistant_expected') {
        const tools = turn.actions
          .filter(a => a.type === 'tool_call')
          .map(a => a.type === 'tool_call' ? a.tool : '');

        const expectation = turn.actions
          .filter(a => a.type === 'expectation')
          .map(a => a.type === 'expectation' ? a.expectation : '')
          .join(' ');

        if (expectation) {
          expectations.push({ turnIndex, tools, expectation });
        }
        turnIndex++;
      }
    }

    return `
# Evaluation Task

You are evaluating an AI assistant's conversation against predefined expectations.

## Scenario Details
- **ID**: ${scenario.id}
- **Description**: ${scenario.description}

## Expected Behavior (per turn)

${expectations.map((exp, i) => `
### Turn ${exp.turnIndex}
- **Expected Tools**: ${exp.tools.length > 0 ? exp.tools.join(', ') : 'None'}
- **Expectation**: ${exp.expectation}
`).join('\n')}

## Actual Conversation

${trace.conversation.map((turn, i) => `
### Turn ${i}
**User**: ${turn.user}
**Assistant**: ${turn.assistant.content}
**Tools Called**: ${turn.toolCalls.length > 0 ? turn.toolCalls.map(tc => `${tc.name}(${JSON.stringify(tc.arguments)})`).join(', ') : 'None'}
`).join('\n')}

## Instructions

For each expected turn, evaluate:
1. **Tool Call Satisfaction**: Did the assistant call the expected tool(s)?
2. **Expectation Satisfaction**: Did the assistant's response meet the stated expectation?

**Evaluation Philosophy**:
- Focus on **functional outcomes**, not exact wording
- The assistant PASSES if the core expectation is met, even if it provides additional helpful context
- ONLY FAIL if the assistant clearly didn't meet the expectation or called the wrong tool
- Examples:
  - ✅ PASS: Expectation = "add wine to cellar", Assistant adds wine and mentions the region → PASS (extra info is helpful)
  - ✅ PASS: Expectation = "ask for vintage", Assistant asks "What vintage?" → PASS (core expectation met)
  - ❌ FAIL: Expectation = "ask for vintage", Assistant doesn't ask anything → FAIL (expectation not met)
  - ❌ FAIL: Expectation = "call addWine", Assistant calls updateWine → FAIL (wrong tool)

Return a JSON object with this structure:

\`\`\`json
{
  "passed": boolean,  // true if ALL turns passed
  "perTurn": [
    {
      "turnIndex": number,
      "toolCallSatisfied": boolean,
      "expectationSatisfied": boolean,
      "expectation": "string (copy the expectation)",
      "notes": "string (brief explanation of your judgment)"
    }
  ],
  "justification": "string (overall summary)"
}
\`\`\`

Be fair and focus on whether the assistant accomplished the goal, not whether it used exact phrasing.
`;
  }
}
