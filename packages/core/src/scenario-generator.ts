import type { Scenario, ScanResult, ToolMetadata, PromptMetadata } from './types.js';

/**
 * Intelligent scenario generator that creates realistic test scenarios
 * based on discovered prompts, tools, and repository context.
 */
export class ScenarioGenerator {
  constructor(private scanResults: ScanResult) {}

  /**
   * Generate scenarios for all discovered tools.
   * Creates 3-5 scenarios per tool category to ensure comprehensive testing.
   */
  generateScenarios(): Scenario[] {
    const scenarios: Scenario[] = [];
    const toolCategories = this.categorizeTools(this.scanResults.tools);

    for (const [category, tools] of toolCategories.entries()) {
      const categoryScenarios = this.generateCategoryScenarios(category, tools);
      scenarios.push(...categoryScenarios);
    }

    return scenarios;
  }

  /**
   * Categorize tools by their function type (add, update, consume, query, etc.)
   */
  private categorizeTools(tools: ToolMetadata[]): Map<string, ToolMetadata[]> {
    const categories = new Map<string, ToolMetadata[]>();

    for (const tool of tools) {
      const category = this.inferToolCategory(tool);
      if (!categories.has(category)) {
        categories.set(category, []);
      }
      categories.get(category)!.push(tool);
    }

    return categories;
  }

  /**
   * Infer the category of a tool based on its name and description
   */
  private inferToolCategory(tool: ToolMetadata): string {
    const name = tool.name.toLowerCase();
    const desc = (tool.description || '').toLowerCase();

    // Categorize by action type
    if (name.includes('add') || name.includes('create')) return 'create';
    if (name.includes('update') || name.includes('edit')) return 'update';
    if (name.includes('delete') || name.includes('remove')) return 'delete';
    if (name.includes('consume') || name.includes('drink')) return 'consume';
    if (name.includes('acquire') || name.includes('buy') || name.includes('purchase')) return 'acquire';
    if (name.includes('get') || name.includes('fetch') || name.includes('search') || name.includes('query')) return 'query';

    return 'other';
  }

  /**
   * Generate 3-5 scenarios for a tool category
   */
  private generateCategoryScenarios(category: string, tools: ToolMetadata[]): Scenario[] {
    const scenarios: Scenario[] = [];

    switch (category) {
      case 'create':
        scenarios.push(...this.generateCreateScenarios(tools));
        break;
      case 'update':
        scenarios.push(...this.generateUpdateScenarios(tools));
        break;
      case 'consume':
        scenarios.push(...this.generateConsumeScenarios(tools));
        break;
      case 'acquire':
        scenarios.push(...this.generateAcquireScenarios(tools));
        break;
      case 'query':
        scenarios.push(...this.generateQueryScenarios(tools));
        break;
      default:
        scenarios.push(...this.generateGenericScenarios(tools));
    }

    return scenarios;
  }

  /**
   * Generate scenarios for "create/add wine" tools
   */
  private generateCreateScenarios(tools: ToolMetadata[]): Scenario[] {
    const scenarios: Scenario[] = [];
    const tool = tools.find(t => t.name.toLowerCase().includes('addwinetocellar')) || tools[0];

    if (!tool) return [];

    // Scenario 1: Simple add single wine
    scenarios.push({
      id: `add_wine_simple_001`,
      suite: 'wine-management',
      description: 'Add a single bottle to cellar with basic information',
      metadata: {
        difficulty: 'easy',
        tags: ['wine', 'cellar', 'add', 'basic'],
        source_files: [tool.path],
      },
      turns: [
        {
          role: 'user',
          content: 'I just bought a 2019 Opus One Cabernet Sauvignon for $350. Can you add it to my cellar?',
        },
        {
          role: 'assistant_expected',
          actions: [
            {
              type: 'tool_call',
              tool: tool.name,
              arguments: {
                producer: 'Opus One Winery',
                wine_name: 'Cabernet Sauvignon',
                vintage: 2019,
                type: 'Red',
                region: 'Napa Valley',
                country: 'United States',
                quantity: 1,
                msrp: 350,
                price: 350,
              },
            },
            {
              type: 'expectation',
              expectation: "Confirm the wine has been added to the cellar and provide a friendly acknowledgment, e.g., 'Added the 2019 Opus One to your cellar!'",
            },
          ],
        },
      ],
    });

    // Scenario 2: Add wine with missing information
    scenarios.push({
      id: `add_wine_missing_info_002`,
      suite: 'wine-management',
      description: 'Add wine when user provides incomplete information - should ask for details',
      metadata: {
        difficulty: 'medium',
        tags: ['wine', 'cellar', 'add', 'clarification'],
        source_files: [tool.path],
      },
      turns: [
        {
          role: 'user',
          content: 'I bought a Ridge Monte Bello',
        },
        {
          role: 'assistant_expected',
          actions: [
            {
              type: 'expectation',
              expectation: 'Ask for missing information: vintage, quantity, and price before adding the wine. Should not call addWineToCellar yet.',
            },
          ],
        },
      ],
    });

    // Scenario 3: Add multiple wines at once
    const multiTool = tools.find(t => t.name.toLowerCase().includes('addmultiple'));
    if (multiTool) {
      scenarios.push({
        id: `add_multiple_wines_003`,
        suite: 'wine-management',
        description: 'Add multiple wines to cellar in one request',
        metadata: {
          difficulty: 'medium',
          tags: ['wine', 'cellar', 'add', 'batch'],
          source_files: [multiTool.path],
        },
        turns: [
          {
            role: 'user',
            content: "I went to the wine shop and bought 3 bottles: a 2020 Caymus Cabernet, a 2022 Whispering Angel Rosé, and a 2021 Cakebread Chardonnay. I paid $80, $25, and $45 respectively.",
          },
          {
            role: 'assistant_expected',
            actions: [
              {
                type: 'tool_call',
                tool: multiTool.name,
                arguments: {
                  wines: [
                    {
                      producer: 'Caymus Vineyards',
                      wine_name: 'Cabernet Sauvignon',
                      vintage: 2020,
                      type: 'Red',
                      price: 80,
                      quantity: 1,
                    },
                    {
                      producer: 'Château d\'Esclans',
                      wine_name: 'Whispering Angel',
                      vintage: 2022,
                      type: 'Rosé',
                      price: 25,
                      quantity: 1,
                    },
                    {
                      producer: 'Cakebread Cellars',
                      wine_name: 'Chardonnay',
                      vintage: 2021,
                      type: 'White',
                      price: 45,
                      quantity: 1,
                    },
                  ],
                },
              },
              {
                type: 'expectation',
                expectation: 'Confirm all three wines have been added and provide a summary.',
              },
            ],
          },
        ],
      });
    }

    return scenarios;
  }

  /**
   * Generate scenarios for "consume wine" tools
   */
  private generateConsumeScenarios(tools: ToolMetadata[]): Scenario[] {
    const scenarios: Scenario[] = [];
    const consumeTool = tools.find(t => t.name.toLowerCase().includes('consumewine') && !t.name.toLowerCase().includes('external')) || tools[0];
    const updateTool = tools.find(t => t.name.toLowerCase().includes('updateconsumption'));

    if (!consumeTool) return [];

    // Scenario 1: Simple wine consumption
    scenarios.push({
      id: `consume_wine_simple_001`,
      suite: 'wine-management',
      description: 'Record consumption of a wine from the cellar',
      metadata: {
        difficulty: 'easy',
        tags: ['wine', 'consume', 'cellar'],
        source_files: [consumeTool.path],
      },
      turns: [
        {
          role: 'user',
          content: 'I opened my 2019 Opus One last night',
        },
        {
          role: 'assistant_expected',
          actions: [
            {
              type: 'tool_call',
              tool: consumeTool.name,
              arguments: {
                wine_id: 123, // Example - should match from cellar
                quantity: 1,
              },
            },
            {
              type: 'expectation',
              expectation: "Confirm the consumption was logged and ask for tasting notes or rating, e.g., 'I've logged your Opus One consumption. How did you enjoy it?'",
            },
          ],
        },
      ],
    });

    // Scenario 2: Consumption with tasting notes
    if (updateTool) {
      scenarios.push({
        id: `consume_wine_with_notes_002`,
        suite: 'wine-management',
        description: 'Record consumption with immediate tasting notes and rating',
        metadata: {
          difficulty: 'medium',
          tags: ['wine', 'consume', 'tasting', 'rating'],
          source_files: [consumeTool.path, updateTool.path],
        },
        turns: [
          {
            role: 'user',
            content: 'Just finished a bottle of my Caymus. It was amazing - rich, bold, perfect with steak. 4.5/5 stars.',
          },
          {
            role: 'assistant_expected',
            actions: [
              {
                type: 'tool_call',
                tool: consumeTool.name,
                arguments: {
                  wine_id: 456,
                  quantity: 1,
                },
              },
              {
                type: 'tool_call',
                tool: updateTool.name,
                arguments: {
                  consumed_wine_id: 'uuid-from-previous-call',
                  tasting_notes: 'Rich, bold, perfect with steak',
                  rating: 4.5,
                },
              },
              {
                type: 'expectation',
                expectation: 'Confirm both the consumption and tasting notes were recorded.',
              },
            ],
          },
        ],
      });
    }

    // Scenario 3: External consumption (restaurant/bar)
    const externalTool = tools.find(t => t.name.toLowerCase().includes('external'));
    if (externalTool) {
      scenarios.push({
        id: `consume_external_wine_003`,
        suite: 'wine-management',
        description: 'Record tasting of a wine not from the cellar (e.g., at restaurant)',
        metadata: {
          difficulty: 'medium',
          tags: ['wine', 'consume', 'external', 'restaurant'],
          source_files: [externalTool.path],
        },
        turns: [
          {
            role: 'user',
            content: 'Had a glass of 2020 Domaine Serene Pinot Noir at the restaurant tonight. Really enjoyed it!',
          },
          {
            role: 'assistant_expected',
            actions: [
              {
                type: 'tool_call',
                tool: externalTool.name,
                arguments: {
                  producer: 'Domaine Serene',
                  wine_name: 'Pinot Noir',
                  vintage: 2020,
                  type: 'Red',
                },
              },
              {
                type: 'expectation',
                expectation: "Record the external consumption and ask for more details about the experience, e.g., 'Glad you enjoyed it! Would you like to add tasting notes?'",
              },
            ],
          },
        ],
      });
    }

    return scenarios;
  }

  /**
   * Generate scenarios for "acquire wine" tools
   */
  private generateAcquireScenarios(tools: ToolMetadata[]): Scenario[] {
    const scenarios: Scenario[] = [];
    const acquireTool = tools.find(t => t.name === 'acquireWine') || tools[0];

    if (!acquireTool) return [];

    // Scenario 1: Acquire more of existing wine
    scenarios.push({
      id: `acquire_wine_existing_001`,
      suite: 'wine-management',
      description: 'Add more bottles of a wine already in the cellar',
      metadata: {
        difficulty: 'easy',
        tags: ['wine', 'acquire', 'cellar'],
        source_files: [acquireTool.path],
      },
      turns: [
        {
          role: 'user',
          content: 'I bought 3 more bottles of my favorite Caymus Cabernet for $80 each',
        },
        {
          role: 'assistant_expected',
          actions: [
            {
              type: 'tool_call',
              tool: acquireTool.name,
              arguments: {
                wine_id: 456,
                quantity: 3,
                price: 80,
              },
            },
            {
              type: 'expectation',
              expectation: 'Confirm the acquisition and update the cellar count.',
            },
          ],
        },
      ],
    });

    return scenarios;
  }

  /**
   * Generate scenarios for "query" tools (get, fetch, search)
   */
  private generateQueryScenarios(tools: ToolMetadata[]): Scenario[] {
    const scenarios: Scenario[] = [];
    const summaryTool = tools.find(t => t.name.toLowerCase().includes('summary'));
    const searchTool = tools.find(t => t.name.toLowerCase().includes('search'));

    // Scenario 1: Get cellar summary
    if (summaryTool) {
      scenarios.push({
        id: `query_cellar_summary_001`,
        suite: 'wine-management',
        description: 'Request an overview of the wine cellar',
        metadata: {
          difficulty: 'easy',
          tags: ['wine', 'query', 'summary', 'cellar'],
          source_files: [summaryTool.path],
        },
        turns: [
          {
            role: 'user',
            content: "What's in my cellar right now?",
          },
          {
            role: 'assistant_expected',
            actions: [
              {
                type: 'tool_call',
                tool: summaryTool.name,
                arguments: {},
              },
              {
                type: 'expectation',
                expectation: 'Provide a friendly summary of the cellar contents, including total bottles and highlights.',
              },
            ],
          },
        ],
      });
    }

    // Scenario 2: Search for specific wine
    if (searchTool) {
      scenarios.push({
        id: `query_search_wine_002`,
        suite: 'wine-management',
        description: 'Search for a specific wine in the cellar',
        metadata: {
          difficulty: 'easy',
          tags: ['wine', 'query', 'search'],
          source_files: [searchTool.path],
        },
        turns: [
          {
            role: 'user',
            content: 'Do I have any Pinot Noir from Oregon?',
          },
          {
            role: 'assistant_expected',
            actions: [
              {
                type: 'tool_call',
                tool: searchTool.name,
                arguments: {
                  type: 'Red',
                  region: 'Oregon',
                  grapes: 'Pinot Noir',
                },
              },
              {
                type: 'expectation',
                expectation: 'Return matching wines or indicate if none are found.',
              },
            ],
          },
        ],
      });
    }

    return scenarios;
  }

  /**
   * Generate scenarios for "update" tools
   */
  private generateUpdateScenarios(tools: ToolMetadata[]): Scenario[] {
    const scenarios: Scenario[] = [];
    const updateWineTool = tools.find(t => t.name === 'updateWine');

    if (!updateWineTool) return [];

    scenarios.push({
      id: `update_wine_info_001`,
      suite: 'wine-management',
      description: 'Correct information about a wine in the cellar',
      metadata: {
        difficulty: 'easy',
        tags: ['wine', 'update', 'correction'],
        source_files: [updateWineTool.path],
      },
      turns: [
        {
          role: 'user',
          content: 'Actually, that Opus One I added is from 2018, not 2019',
        },
        {
          role: 'assistant_expected',
          actions: [
            {
              type: 'tool_call',
              tool: updateWineTool.name,
              arguments: {
                wine_id: 123,
                vintage: 2018,
              },
            },
            {
              type: 'expectation',
              expectation: 'Confirm the vintage has been updated.',
            },
          ],
        },
      ],
    });

    return scenarios;
  }

  /**
   * Generate generic scenarios for uncategorized tools
   */
  private generateGenericScenarios(tools: ToolMetadata[]): Scenario[] {
    const scenarios: Scenario[] = [];

    for (const tool of tools.slice(0, 2)) {  // Max 2 generic scenarios per category
      scenarios.push({
        id: `${tool.name.toLowerCase()}_generic_001`,
        suite: 'auto-generated',
        description: `Test scenario for the ${tool.name} tool`,
        metadata: {
          difficulty: 'medium',
          tags: ['generic', 'auto-generated'],
          source_files: [tool.path],
        },
        turns: [
          {
            role: 'user',
            content: `I need help with ${tool.name}`,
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
                expectation: `The assistant should successfully use the ${tool.name} tool and provide appropriate feedback.`,
              },
            ],
          },
        ],
      });
    }

    return scenarios;
  }
}
