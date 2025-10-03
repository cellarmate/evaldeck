import type { ToolMetadata, ScanResult } from './types.js';

/**
 * Intelligent fixture generator that creates realistic mock data
 * based on discovered tools and their schemas.
 */
export class FixtureGenerator {
  constructor(private scanResults: ScanResult) {}

  /**
   * Generate fixtures for all tools and save them
   */
  generateFixtures(): Record<string, any> {
    const fixtures: Record<string, any> = {};

    // Detect domain from tool names
    const domain = this.detectDomain(this.scanResults.tools);

    switch (domain) {
      case 'wine':
        fixtures['cellar'] = this.generateWineCellar();
        fixtures['user'] = this.generateWineUser();
        fixtures['consumptions'] = this.generateWineConsumptions();
        fixtures['acquisitions'] = this.generateWineAcquisitions();
        break;
      default:
        // Generic fixtures based on tool schemas
        fixtures['generic'] = this.generateGenericFixtures();
    }

    return fixtures;
  }

  /**
   * Detect the domain/type of application from tool names
   */
  private detectDomain(tools: ToolMetadata[]): string {
    const toolNames = tools.map(t => t.name.toLowerCase()).join(' ');

    if (toolNames.includes('wine') || toolNames.includes('cellar') || toolNames.includes('bottle')) {
      return 'wine';
    }
    if (toolNames.includes('task') || toolNames.includes('todo')) {
      return 'task-manager';
    }
    if (toolNames.includes('order') || toolNames.includes('cart') || toolNames.includes('product')) {
      return 'ecommerce';
    }

    return 'generic';
  }

  /**
   * Generate a realistic wine cellar with diverse bottles
   */
  private generateWineCellar() {
    return {
      wines: [
        {
          id: 1,
          producer: 'Opus One Winery',
          wine_name: 'Cabernet Sauvignon',
          vintage: 2019,
          type: 'Red',
          region: 'Napa Valley',
          country: 'United States',
          quantity: 2,
          price: 350,
          msrp: 375,
          purchase_date: '2023-01-15',
          storage_location: 'Rack A, Shelf 2',
        },
        {
          id: 2,
          producer: 'Caymus Vineyards',
          wine_name: 'Cabernet Sauvignon',
          vintage: 2020,
          type: 'Red',
          region: 'Napa Valley',
          country: 'United States',
          quantity: 3,
          price: 80,
          msrp: 85,
          purchase_date: '2023-06-10',
          storage_location: 'Rack B, Shelf 1',
        },
        {
          id: 3,
          producer: 'Château d\'Esclans',
          wine_name: 'Whispering Angel',
          vintage: 2022,
          type: 'Rosé',
          region: 'Provence',
          country: 'France',
          quantity: 4,
          price: 25,
          msrp: 28,
          purchase_date: '2023-07-22',
          storage_location: 'Rack C, Shelf 3',
        },
        {
          id: 4,
          producer: 'Cakebread Cellars',
          wine_name: 'Chardonnay',
          vintage: 2021,
          type: 'White',
          region: 'Napa Valley',
          country: 'United States',
          quantity: 2,
          price: 45,
          msrp: 48,
          purchase_date: '2023-08-05',
          storage_location: 'Rack A, Shelf 1',
        },
        {
          id: 5,
          producer: 'Domaine Serene',
          wine_name: 'Pinot Noir',
          vintage: 2020,
          type: 'Red',
          region: 'Oregon',
          country: 'United States',
          quantity: 1,
          price: 60,
          msrp: 65,
          purchase_date: '2023-09-12',
          storage_location: 'Rack B, Shelf 2',
        },
        {
          id: 6,
          producer: 'Ridge Vineyards',
          wine_name: 'Monte Bello',
          vintage: 2018,
          type: 'Red',
          region: 'Santa Cruz Mountains',
          country: 'United States',
          quantity: 1,
          price: 220,
          msrp: 240,
          purchase_date: '2022-12-20',
          storage_location: 'Rack A, Shelf 3',
        },
        {
          id: 7,
          producer: 'Stag\'s Leap Wine Cellars',
          wine_name: 'Artemis Cabernet Sauvignon',
          vintage: 2020,
          type: 'Red',
          region: 'Napa Valley',
          country: 'United States',
          quantity: 3,
          price: 55,
          msrp: 58,
          purchase_date: '2023-03-18',
          storage_location: 'Rack C, Shelf 1',
        },
        {
          id: 8,
          producer: 'La Crema',
          wine_name: 'Chardonnay',
          vintage: 2021,
          type: 'White',
          region: 'Sonoma Coast',
          country: 'United States',
          quantity: 2,
          price: 28,
          msrp: 30,
          purchase_date: '2023-05-25',
          storage_location: 'Rack B, Shelf 3',
        },
      ],
      summary: {
        total_bottles: 18,
        total_value: 2385,
        by_type: {
          Red: 12,
          White: 4,
          Rosé: 4,
        },
        by_country: {
          'United States': 16,
          'France': 4,
        },
      },
    };
  }

  /**
   * Generate a wine enthusiast user profile
   */
  private generateWineUser() {
    return {
      id: 'user_001',
      name: 'Sarah Thompson',
      email: 'sarah@example.com',
      preferences: {
        favorite_types: ['Red', 'Rosé'],
        favorite_regions: ['Napa Valley', 'Provence'],
        favorite_grapes: ['Cabernet Sauvignon', 'Pinot Noir'],
        price_range: { min: 20, max: 400 },
      },
      taste_profile: {
        sweetness: 2,
        acidity: 7,
        tannin: 8,
        body: 7,
        alcohol: 6,
      },
      stats: {
        wines_in_cellar: 18,
        wines_consumed: 42,
        total_spent: 5240,
        avg_rating: 4.3,
      },
      cellar_capacity: 100,
      created_at: '2022-01-10',
    };
  }

  /**
   * Generate wine consumption history
   */
  private generateWineConsumptions() {
    return {
      consumptions: [
        {
          id: 'c001',
          wine_id: 1,
          wine_name: '2019 Opus One Cabernet Sauvignon',
          quantity: 1,
          consumed_date: '2023-12-25',
          occasion: 'Christmas dinner',
          rating: 5,
          tasting_notes: 'Exceptional. Rich, velvety, with notes of blackcurrant and cedar. Perfect with prime rib.',
          pairing: 'Prime rib roast',
        },
        {
          id: 'c002',
          wine_id: 2,
          wine_name: '2020 Caymus Cabernet Sauvignon',
          quantity: 1,
          consumed_date: '2024-01-15',
          occasion: 'Dinner party',
          rating: 4.5,
          tasting_notes: 'Bold and fruit-forward. Dark cherry, vanilla, smooth finish.',
          pairing: 'Grilled ribeye steak',
        },
        {
          id: 'c003',
          wine_id: 3,
          wine_name: '2022 Whispering Angel Rosé',
          quantity: 1,
          consumed_date: '2024-02-14',
          occasion: 'Valentine\'s Day',
          rating: 4,
          tasting_notes: 'Light, crisp, refreshing. Strawberry and citrus notes. Perfect for romantic dinner.',
          pairing: 'Grilled salmon',
        },
      ],
      stats: {
        total_consumed: 42,
        avg_rating: 4.3,
        favorite_pairing: 'Steak',
        most_consumed_type: 'Red',
      },
    };
  }

  /**
   * Generate wine acquisition history
   */
  private generateWineAcquisitions() {
    return {
      acquisitions: [
        {
          id: 'a001',
          wine_id: 2,
          wine_name: '2020 Caymus Cabernet Sauvignon',
          quantity: 3,
          price: 80,
          total: 240,
          purchase_date: '2023-11-20',
          source: 'Total Wine & More',
        },
        {
          id: 'a002',
          wine_id: 6,
          wine_name: '2018 Ridge Monte Bello',
          quantity: 1,
          price: 220,
          total: 220,
          purchase_date: '2023-10-05',
          source: 'K&L Wine Merchants',
        },
      ],
      stats: {
        total_acquisitions: 23,
        total_spent: 5240,
        avg_bottle_price: 87,
        favorite_source: 'Total Wine & More',
      },
    };
  }

  /**
   * Generate generic fixtures based on tool schemas
   */
  private generateGenericFixtures() {
    const tools = this.scanResults.tools;
    const fixtures: Record<string, any> = {};

    for (const tool of tools) {
      if (tool.schema?.properties) {
        const mockData = this.generateMockFromSchema(tool.schema);
        fixtures[tool.name] = mockData;
      }
    }

    return fixtures;
  }

  /**
   * Generate mock data from a JSON schema
   */
  private generateMockFromSchema(schema: any): any {
    if (!schema.properties) return {};

    const mock: Record<string, any> = {};

    for (const [key, propSchema] of Object.entries<any>(schema.properties)) {
      mock[key] = this.generateValueForType(propSchema);
    }

    return mock;
  }

  /**
   * Generate a value based on JSON schema type
   */
  private generateValueForType(schema: any): any {
    const type = schema.type;

    switch (type) {
      case 'string':
        return schema.format === 'date-time' ? new Date().toISOString() : 'Sample string';
      case 'number':
      case 'integer':
        return 42;
      case 'boolean':
        return true;
      case 'array':
        return [];
      case 'object':
        return this.generateMockFromSchema(schema);
      default:
        return null;
    }
  }
}
