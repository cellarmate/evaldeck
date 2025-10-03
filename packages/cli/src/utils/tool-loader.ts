import fs from 'fs/promises';
import path from 'path';
import { pathToFileURL } from 'url';
import chalk from 'chalk';
import type { AgentTool, ToolMetadata, ScanResult } from '@evaldeck/core';

interface ToolRegistryModule {
  tools?: Record<string, (args: any) => Promise<any> | any>;
  toolSchemas?: AgentTool[];
}

async function importRegistry(registryPath: string): Promise<ToolRegistryModule | null> {
  try {
    await fs.access(registryPath);
  } catch {
    return null;
  }

  try {
    const moduleUrl = pathToFileURL(registryPath).href;
    const mod = await import(moduleUrl);
    return mod as ToolRegistryModule;
  } catch (error) {
    console.warn(chalk.yellow(`⚠️  Failed to import tool registry at ${registryPath}: ${error}`));
    return null;
  }
}

function schemaFromMetadata(tool: ToolMetadata): AgentTool {
  const fallbackParameters = tool.schema ?? tool.parameters ?? {
    type: 'object',
    properties: {},
    additionalProperties: true,
  };

  return {
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description ?? `Tool ${tool.name}`,
      parameters: fallbackParameters,
    },
  };
}

export async function loadToolRegistry(
  rootPath: string,
  scanResults?: ScanResult
): Promise<{
  tools: Record<string, (args: any) => Promise<any> | any>;
  toolSchemas: AgentTool[];
  fixtures: Record<string, any>;
}> {
  const registryPath = path.join(rootPath, 'evaldeck', 'tools', 'index.js');
  const registry = await importRegistry(registryPath);

  // Always load fixtures
  const fixtures = await loadFixtures(rootPath);

  if (registry) {
    return {
      tools: registry.tools ?? {},
      toolSchemas: registry.toolSchemas ?? [],
      fixtures,
    };
  }

  const tools: Record<string, (args: any) => any> = {};
  const toolSchemas: AgentTool[] = [];

  if (scanResults) {
    for (const toolMeta of scanResults.tools ?? []) {
      toolSchemas.push(schemaFromMetadata(toolMeta));
      tools[toolMeta.name] = async (args: any) => {
        return getFixtureDataForTool(toolMeta.name, args, fixtures);
      };
    }
  }

  return { tools, toolSchemas, fixtures };
}

async function loadFixtures(rootPath: string): Promise<Record<string, any>> {
  const fixturesPath = path.join(rootPath, 'evaldeck', 'fixtures');
  const fixtures: Record<string, any> = {};

  try {
    const files = await fs.readdir(fixturesPath);
    for (const file of files) {
      if (file.endsWith('.json')) {
        const content = await fs.readFile(path.join(fixturesPath, file), 'utf-8');
        const name = file.replace('.json', '');
        fixtures[name] = JSON.parse(content);
      }
    }
  } catch {
    // No fixtures directory
  }

  return fixtures;
}

function getFixtureDataForTool(toolName: string, args: any, fixtures: Record<string, any>): any {
  const lowerToolName = toolName.toLowerCase();

  // Map tool names to fixture data intelligently
  if (lowerToolName.includes('cellar') || lowerToolName.includes('wine') && !lowerToolName.includes('consum')) {
    if (lowerToolName.includes('get') || lowerToolName.includes('all')) {
      return fixtures.cellar?.wines || fixtures.cellar || [];
    }
  }

  if (lowerToolName.includes('consumption') || lowerToolName.includes('consume')) {
    if (lowerToolName.includes('get') || lowerToolName.includes('all')) {
      return fixtures.consumptions?.consumptions || fixtures.consumptions || [];
    }
    // For add/record consumption
    return { success: true, id: `consumption_${Date.now()}`, ...args };
  }

  if (lowerToolName.includes('acquisition') || lowerToolName.includes('acquire') || lowerToolName.includes('purchase')) {
    if (lowerToolName.includes('get') || lowerToolName.includes('all')) {
      return fixtures.acquisitions?.acquisitions || fixtures.acquisitions || [];
    }
    return { success: true, id: `acquisition_${Date.now()}`, ...args };
  }

  if (lowerToolName.includes('user') || lowerToolName.includes('profile')) {
    return fixtures.user || { id: 'user_001', name: 'Test User' };
  }

  // Default: try to find matching fixture by name
  for (const [fixtureName, fixtureData] of Object.entries(fixtures)) {
    if (lowerToolName.includes(fixtureName.toLowerCase())) {
      return fixtureData;
    }
  }

  // Fallback: return a success response with args
  return { success: true, ...args };
}
