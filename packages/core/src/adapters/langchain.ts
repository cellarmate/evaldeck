import type { AgentTool } from '../types.js';

export interface LangChainLikeTool {
  name: string;
  description?: string;
  schema?: Record<string, any>;
  call: (input: Record<string, any>) => Promise<unknown> | unknown;
}

export function toolsFromLangChain(tools: LangChainLikeTool[]): {
  tools: Record<string, (args: Record<string, any>) => Promise<unknown>>;
  toolSchemas: AgentTool[];
} {
  const executors: Record<string, (args: Record<string, any>) => Promise<unknown>> = {};
  const schemas: AgentTool[] = [];

  for (const tool of tools) {
    executors[tool.name] = async (args: Record<string, any>) => tool.call(args);
    schemas.push({
      type: 'function',
      function: {
        name: tool.name,
        description: tool.description ?? `LangChain tool ${tool.name}`,
        parameters: tool.schema ?? {
          type: 'object',
          properties: {},
          additionalProperties: true,
        },
      },
    });
  }

  return { tools: executors, toolSchemas: schemas };
}
