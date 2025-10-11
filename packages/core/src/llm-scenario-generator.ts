import OpenAI from 'openai';
import type { Scenario, ScanResult, ToolMetadata } from './types.js';

/**
 * LLM-powered scenario generator that creates realistic test scenarios
 * using GPT-4 to understand tool purpose and generate diverse test cases.
 */
export class LLMScenarioGenerator {
  private openai: OpenAI;

  constructor(
    private scanResults: ScanResult,
    apiKey?: string
  ) {
    this.openai = new OpenAI({
      apiKey: apiKey || process.env.OPENAI_API_KEY,
    });
  }

  /**
   * Generate scenarios for all tools using LLM
   */
  async generateScenarios(): Promise<Scenario[]> {
    const allScenarios: Scenario[] = [];

    // Generate scenarios for each tool
    for (const tool of this.scanResults.tools) {
      console.log(`🤖 Generating scenarios for tool: ${tool.name}...`);

      try {
        const scenarios = await this.generateScenariosForTool(tool);
        allScenarios.push(...scenarios);
      } catch (error) {
        console.warn(`⚠️  Failed to generate scenarios for ${tool.name}:`, error instanceof Error ? error.message : error);
      }
    }

    return allScenarios;
  }

  /**
   * Generate 3-5 scenarios for a single tool using GPT-4
   */
  private async generateScenariosForTool(tool: ToolMetadata): Promise<Scenario[]> {
    const prompt = this.buildPrompt(tool);

    const response = await this.openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        {
          role: 'system',
          content: 'You are an expert QA engineer creating test scenarios for AI assistants with tool calling capabilities. Generate realistic, diverse test scenarios that thoroughly test the tool.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      response_format: { type: 'json_object' },
      temperature: 0.8,
    });

    const content = response.choices[0]?.message?.content;
    if (!content) {
      throw new Error('No response from OpenAI');
    }

    const parsed = JSON.parse(content);
    return this.parseScenarios(parsed, tool);
  }

  /**
   * Build the prompt for scenario generation
   */
  private buildPrompt(tool: ToolMetadata): string {
    const contextHints = this.getContextHints();
    const relatedTools = this.getRelatedTools(tool);

    return `Generate 3-5 diverse test scenarios for the following tool:

**Tool Name**: ${tool.name}
**Description**: ${tool.description || 'No description provided'}
**Parameters**: ${JSON.stringify(tool.parameters || tool.schema?.properties || {}, null, 2)}

**Context**:
${contextHints}

**Related Tools**: ${relatedTools.join(', ')}

**Requirements**:
1. Create realistic user messages that would trigger this tool
2. Cover different difficulty levels: easy, medium, hard
3. Include edge cases (missing info, ambiguous requests, multi-step workflows)
4. Make scenarios diverse - different use cases, contexts, and user intents
5. Each scenario should have a clear expectation of what the assistant should do

**Output Format** (JSON):
{
  "scenarios": [
    {
      "id": "descriptive-slug-like-this",
      "suite": "tool-category",
      "description": "Brief description of what this scenario tests",
      "difficulty": "easy|medium|hard",
      "tags": ["tag1", "tag2"],
      "user_message": "The exact message the user would send",
      "expected_tool": "${tool.name}",
      "expected_arguments": { /* Expected tool call arguments */ },
      "expectation": "What the assistant should do/say after calling the tool"
    }
  ]
}

**IMPORTANT**: The "id" field should be a descriptive kebab-case slug based on what the scenario tests. Examples:
- "record-wine-consumption-with-notes"
- "search-cellar-by-vintage"
- "get-consumption-history-last-month"
- "add-wine-missing-details"

Generate 3-5 scenarios now:`;
  }

  /**
   * Get context hints from prompts
   */
  private getContextHints(): string {
    if (this.scanResults.prompts.length === 0) {
      return 'No system prompts available - infer context from tool names.';
    }

    const promptContext = this.scanResults.prompts
      .slice(0, 2)
      .map(p => p.content ? p.content.substring(0, 300) : 'No content')
      .join('\n\n');

    return `The assistant uses these system prompts:\n${promptContext}...`;
  }

  /**
   * Get related tools
   */
  private getRelatedTools(currentTool: ToolMetadata): string[] {
    return this.scanResults.tools
      .filter(t => t.name !== currentTool.name)
      .map(t => t.name)
      .slice(0, 5);
  }

  /**
   * Create a slug from a description
   */
  private createSlug(description: string, toolName: string): string {
    return description
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '') // Remove special chars
      .replace(/\s+/g, '-') // Replace spaces with dashes
      .replace(/-+/g, '-') // Remove duplicate dashes
      .substring(0, 50) // Limit length
      .replace(/^-|-$/g, '') // Remove leading/trailing dashes
      || `${toolName.toLowerCase()}-scenario-${Date.now()}`;
  }

  /**
   * Parse LLM response into Scenario objects
   */
  private parseScenarios(parsed: any, tool: ToolMetadata): Scenario[] {
    const scenarios: Scenario[] = [];

    if (!parsed.scenarios || !Array.isArray(parsed.scenarios)) {
      console.warn('Invalid scenario format from LLM');
      return [];
    }

    for (const s of parsed.scenarios) {
      try {
        // Generate a good ID: use LLM's ID if valid, otherwise create slug from description
        const scenarioId = s.id && s.id !== 'unique_id_001' && !s.id.includes('unique_id')
          ? s.id
          : this.createSlug(s.description || s.user_message || 'scenario', tool.name);

        const scenario: Scenario = {
          id: scenarioId,
          suite: s.suite || 'llm-generated',
          description: s.description || 'LLM-generated test scenario',
          metadata: {
            difficulty: s.difficulty || 'medium',
            tags: s.tags || [tool.name, 'llm-generated'],
            source_files: [tool.path],
          },
          turns: [
            {
              role: 'user',
              content: s.user_message,
            },
            {
              role: 'assistant_expected',
              actions: [
                {
                  type: 'tool_call',
                  tool: s.expected_tool || tool.name,
                  arguments: s.expected_arguments || {},
                },
                {
                  type: 'expectation',
                  expectation: s.expectation || 'Assistant should use the tool and provide a helpful response.',
                },
              ],
            },
          ],
        };

        scenarios.push(scenario);
      } catch (error) {
        console.warn('Failed to parse scenario:', error);
      }
    }

    return scenarios;
  }

  /**
   * Generate scenarios with fallback to template-based generator
   */
  static async generateWithFallback(
    scanResults: ScanResult,
    apiKey?: string
  ): Promise<Scenario[]> {
    try {
      const generator = new LLMScenarioGenerator(scanResults, apiKey);
      return await generator.generateScenarios();
    } catch (error) {
      console.warn('⚠️  LLM scenario generation failed, falling back to template-based generation');
      console.warn('Error:', error instanceof Error ? error.message : error);

      // Import and use the fallback generator
      const { ScenarioGenerator } = await import('./scenario-generator.js');
      const fallbackGenerator = new ScenarioGenerator(scanResults);
      return fallbackGenerator.generateScenarios();
    }
  }
}
