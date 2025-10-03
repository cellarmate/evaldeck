import fs from 'fs/promises';
import path from 'path';
import type { EvalDeckConfig } from './types.js';

export const DEFAULT_CONFIG: EvalDeckConfig = {
  version: '0.5.0',
  providers: {
    openai: {
      type: 'openai',
      models: ['gpt-4o', 'gpt-4o-mini', 'gpt-3.5-turbo'],
    },
  },
  defaultProvider: 'openai',
  judgeModel: 'gpt-4o',
  scanPaths: ['**/*.{ts,js,json,yaml,yml}'],
  excludePaths: [
    '**/node_modules/**',
    '**/dist/**',
    '**/build/**',
    '**/.git/**',
    '**/evaldeck/**',
    '**/.evaldeck/**',
  ],
};

export class ConfigManager {
  constructor(private rootPath: string) {}

  async load(): Promise<EvalDeckConfig> {
    const configPath = path.join(this.rootPath, 'evaldeck', 'config.json');

    try {
      const content = await fs.readFile(configPath, 'utf-8');
      return JSON.parse(content);
    } catch (error) {
      // Return default if config doesn't exist
      return DEFAULT_CONFIG;
    }
  }

  async save(config: EvalDeckConfig): Promise<void> {
    const configPath = path.join(this.rootPath, 'evaldeck', 'config.json');
    await fs.mkdir(path.dirname(configPath), { recursive: true });
    const sanitized: EvalDeckConfig = {
      ...config,
      providers: Object.fromEntries(
        Object.entries(config.providers).map(([key, provider]) => {
          const { apiKey: _apiKey, ...rest } = provider;
          return [key, rest];
        })
      ),
    };

    await fs.writeFile(configPath, JSON.stringify(sanitized, null, 2));
  }

  async initialize(): Promise<void> {
    const config = await this.load();
    await this.save(config);
    console.log('✅ Config initialized');
  }
}
