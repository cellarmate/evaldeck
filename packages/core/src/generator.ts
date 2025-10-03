import OpenAI from 'openai';
import { ScenarioSchema } from './types.js';
import type { Scenario, ToolMetadata, PromptMetadata } from './types.js';

export interface GeneratorOptions {
  model?: string;
  apiKey?: string;
}

export class ScenarioGenerator {
  private client: OpenAI;

  constructor(options: GeneratorOptions = {}) {
    this.client = new OpenAI({
      apiKey: options.apiKey || process.env.OPENAI_API_KEY,
    });
  }

  async generateScenarios(
    tools: ToolMetadata[],
    prompts: PromptMetadata[]
  ): Promise<Scenario[]> {
    console.log('🎬 Generating scenarios from discovered tools and prompts...');

    const scenarios: Scenario[] = [];

    // Generate scenarios for each tool
    for (const tool of tools.slice(0, 5)) { // Limit to 5 tools for demo
      try {
        const scenario = await this.generateToolScenario(tool);
        scenarios.push(scenario);
      } catch (error) {
        console.warn(`⚠️  Failed to generate scenario for tool ${tool.name}:`, error);
        scenarios.push(this.buildFallbackScenario(tool));
      }
    }

    console.log(`✅ Generated ${scenarios.length} scenarios`);
    return scenarios;
  }

  private async generateToolScenario(tool: ToolMetadata): Promise<Scenario> {
    const prompt = `
You are helping to generate test scenarios for an AI agent evaluation system.

Given this tool:
- **Name**: ${tool.name}
- **Description**: ${tool.description || 'No description'}
- **File**: ${tool.path}

Generate a realistic test scenario where a user would interact with an AI assistant that needs to use this tool.

The scenario should include:
1. A user request that necessitates calling this tool
2. Expected tool call with realistic arguments
3. An expectation for what the assistant should say/do after calling the tool

Return a JSON object with this structure:

\`\`\`json
{
  "id": "unique_id_based_on_tool_name",
  "suite": "auto-generated",
  "description": "Brief description of what this scenario tests",
  "metadata": {
    "difficulty": "easy|medium|hard",
    "tags": ["relevant", "tags"],
    "source_files": ["${tool.path}"]
  },
  "turns": [
    {
      "role": "user",
      "content": "User's request"
    },
    {
      "role": "assistant_expected",
      "actions": [
        {
          "type": "tool_call",
          "tool": "${tool.name}",
          "arguments": { "key": "realistic_value" }
        },
        {
          "type": "expectation",
          "expectation": "What the assistant should say/do after the tool call"
        }
      ]
    }
  ]
}
\`\`\`

Make it realistic and practical. The expectation should be specific and testable.
`;

    const response = await this.client.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are an expert at creating test scenarios for AI systems. Always respond with valid JSON.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      response_format: { type: 'json_object' },
      temperature: 0.7,
    });

    const content = response.choices[0].message.content;
    if (!content) {
      throw new Error('Generator returned empty response');
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch (error) {
      throw new Error(`Scenario generator returned invalid JSON: ${error}`);
    }

    const validation = ScenarioSchema.safeParse(parsed);
    if (!validation.success) {
      throw new Error(`Generated scenario failed validation: ${validation.error.message}`);
    }

    return validation.data;
  }

  async generateMultiTurnScenario(tools: ToolMetadata[]): Promise<Scenario> {
    // Generate a more complex multi-turn scenario
    // This would involve multiple user turns and tool calls
    // For now, we'll keep it simple and focus on single-turn scenarios
    throw new Error('Multi-turn scenarios not yet implemented');
  }

  private buildFallbackScenario(tool: ToolMetadata): Scenario {
    const safeId = tool.name.replace(/[^a-z0-9]+/gi, '_').toLowerCase() || 'tool';

    return {
      id: `${safeId}_fallback`,
      suite: 'auto-generated',
      description: `Fallback scenario for ${tool.name}`,
      metadata: {
        difficulty: 'medium',
        tags: ['fallback', 'auto-generated'],
        source_files: tool.path ? [tool.path] : undefined,
      },
      turns: [
        {
          role: 'user',
          content: `Invoke ${tool.name} with representative arguments.`,
        },
        {
          role: 'assistant_expected',
          actions: [
            {
              type: 'tool_call',
              tool: tool.name,
              arguments: {},
            },
            {
              type: 'expectation',
              expectation: 'Summarize the tool outcome for the user and confirm next steps.',
            },
          ],
        },
      ],
    };
  }
}
