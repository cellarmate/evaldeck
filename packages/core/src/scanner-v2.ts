import fs from 'fs/promises';
import path from 'path';
import { glob } from 'glob';
import * as parser from '@babel/parser';
import traverseModule from '@babel/traverse';
import OpenAI from 'openai';
import type {
  PromptMetadata,
  ToolMetadata,
  ScanResult,
  DynamicVariable,
  PromptContextHints
} from './types.js';

// Handle ESM/CJS interop for @babel/traverse
const traverse = (traverseModule as any).default || traverseModule;

const HEURISTIC_MOCKS: Array<{ match: RegExp; value: any }> = [
  {
    match: /(taste[_-]?profile|preference|palate)/i,
    value: {
      preferredStyles: ['bold reds', 'sparkling rosé'],
      avoidNotes: ['excess oak', 'overripe fruit'],
      sweetness: 'dry',
      body: 'medium-plus',
    },
  },
  {
    match: /(cellar|inventory)/i,
    value: {
      totalBottles: 42,
      highlights: [
        { label: 'Ridge Monte Bello 2016', quantity: 2, readyToDrink: false },
        { label: 'Domaine Tempier Rosé 2023', quantity: 6, readyToDrink: true },
      ],
    },
  },
  {
    match: /(tasting|journal)/i,
    value: [
      {
        wine: 'Château de Pommard 2020',
        rating: 94,
        notes: 'Silky tannins, red cherry, hint of spice.',
        occasion: 'Anniversary dinner',
      },
    ],
  },
];

/**
 * Highly selective scanner that ONLY extracts prompts and tools
 * explicitly designed for LLM usage.
 *
 * Strategy:
 * - Look for variables with VERY SPECIFIC LLM-related names
 * - Deduplicate tools by name
 * - Ignore everything else to avoid noise
 */
export class RepoScannerV2 {
  private llmClient?: OpenAI;
  private currentVariableHints = new Map<string, any>();
  private fixtureLibrary = new Map<string, any>();

  constructor(
    private rootPath: string,
    private scanPaths: string[] = ['**/*.{ts,js,tsx,jsx}'],
    private excludePaths: string[] = [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      '**/.git/**',
      '**/*.test.*',
      '**/*.spec.*',
      '**/test/**',
      '**/__tests__/**',
    ],
    private useSemanticAnalysis: boolean = false
  ) {
    if (useSemanticAnalysis && process.env.OPENAI_API_KEY) {
      this.llmClient = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    }
  }

  async scan(): Promise<ScanResult> {
    console.log('🔍 Scanning repository for LLM-related prompts and tools...');

    await this.loadFixtureLibrary();

    const files = await this.findFiles();
    const prompts: PromptMetadata[] = [];
    const toolsMap = new Map<string, ToolMetadata>();  // Deduplicate by tool name

    for (const file of files) {
      try {
        const content = await fs.readFile(file, 'utf-8');
        const discovered = await this.parseCodeFile(file, content);

        prompts.push(...discovered.prompts);

        // Deduplicate tools by name
        for (const tool of discovered.tools) {
          if (!toolsMap.has(tool.name)) {
            toolsMap.set(tool.name, tool);
          }
        }
      } catch (error) {
        // Skip files that can't be parsed
        if ((error as any).code !== 'ENOENT') {
          console.warn(`⚠️  Skipping ${file}: ${error}`);
        }
      }
    }

    const tools = Array.from(toolsMap.values());
    console.log(`✅ Found ${prompts.length} LLM prompts, ${tools.length} unique LLM tools`);

    return {
      prompts,
      tools,
      contextBuilders: [],
      fixtures: []
    };
  }

  private async findFiles(): Promise<string[]> {
    const files: string[] = [];

    for (const pattern of this.scanPaths) {
      const matches = await glob(pattern, {
        cwd: this.rootPath,
        ignore: this.excludePaths,
        absolute: true,
      });
      files.push(...matches);
    }

    return files;
  }

  private async parseCodeFile(
    filePath: string,
    content: string
  ): Promise<{ prompts: PromptMetadata[]; tools: ToolMetadata[] }> {
    try {
      const ast = parser.parse(content, {
        sourceType: 'module',
        plugins: ['typescript', 'jsx', 'decorators-legacy'],
      });

      this.currentVariableHints = new Map<string, any>();

      // Find LLM-specific exports using STRICT naming patterns
      const llmContext = this.findLLMExports(ast, content);

      // Extract only those specific variables
      return this.extractLLMVariables(ast, filePath, content, llmContext);
    } catch (error) {
      return { prompts: [], tools: [] };
    }
  }

  /**
   * Find ONLY exports with explicit LLM-related names.
   * This is VERY strict to avoid false positives.
   */
  private findLLMExports(ast: any, content: string): {
    promptVars: Set<string>;
    toolArrays: Set<string>;
  } {
    const promptVars = new Set<string>();
    const toolArrays = new Set<string>();

    // STRICT list of acceptable prompt variable names
    const PROMPT_NAMES = new Set([
      'SYSTEM_PROMPTS',
      'SYSTEMPROMPTS',
      'AI_PROMPTS',
      'LLM_PROMPTS',
      'PROMPTS',
    ]);

    // STRICT list of acceptable tool array names
    const TOOL_NAMES = new Set([
      'WINE_FUNCTIONS',
      'AI_WINE_FUNCTIONS',
      'AI_FUNCTIONS',
      'TOOLS',
      'LLM_TOOLS',
      'FUNCTIONS',
      'functions',  // lowercase for backwards compatibility
    ]);

    traverse(ast, {
      // Check exported variable declarations
      ExportNamedDeclaration: (path: any) => {
        const node = path.node;

        if (node.declaration?.type === 'VariableDeclaration') {
          for (const declarator of node.declaration.declarations) {
            if (declarator.id.type === 'Identifier') {
              const varName = declarator.id.name;

              // Check if this is a recognized prompt export
              if (PROMPT_NAMES.has(varName)) {
                if (declarator.init?.type === 'ObjectExpression') {
                  // Add all properties as prompt refs
                  for (const prop of declarator.init.properties) {
                    if (prop.type === 'ObjectProperty' && prop.key.type === 'Identifier') {
                      promptVars.add(`${varName}.${prop.key.name}`);
                    }
                  }
                } else {
                  promptVars.add(varName);
                }
              }

              // Check if this is a recognized tool array export
              if (TOOL_NAMES.has(varName) && declarator.init?.type === 'ArrayExpression') {
                toolArrays.add(varName);
              }
            }
          }
        }
      },

      // Also check const declarations (not just exports)
      VariableDeclarator: (path: any) => {
        const node = path.node;
        if (node.id.type !== 'Identifier') return;

        const varName = node.id.name;

        // Only exact matches for prompt objects
        if (PROMPT_NAMES.has(varName) && node.init?.type === 'ObjectExpression') {
          for (const prop of node.init.properties) {
            if (prop.type === 'ObjectProperty' && prop.key.type === 'Identifier') {
              promptVars.add(`${varName}.${prop.key.name}`);
            }
          }
        }

        // Only exact matches for tool arrays
        if (TOOL_NAMES.has(varName) && node.init?.type === 'ArrayExpression') {
          toolArrays.add(varName);
        }
      },
    });

    console.log(`   🎯 Found ${promptVars.size} prompt refs, ${toolArrays.size} tool arrays`);
    return { promptVars, toolArrays };
  }

  /**
   * Extract only the variables identified as LLM-related
   */
  private extractLLMVariables(
    ast: any,
    filePath: string,
    content: string,
    context: { promptVars: Set<string>; toolArrays: Set<string> }
  ): { prompts: PromptMetadata[]; tools: ToolMetadata[] } {
    const prompts: PromptMetadata[] = [];
    const tools: ToolMetadata[] = [];

    traverse(ast, {
      // Extract tool arrays (e.g., const WINE_FUNCTIONS = [...])
      VariableDeclarator: (path: any) => {
        const node = path.node;
        if (node.id.type !== 'Identifier') return;

        const varName = node.id.name;

        // Check if this tool array is in our allowlist
        if (context.toolArrays.has(varName) && node.init?.type === 'ArrayExpression') {
          // Extract individual tools from array
          for (const element of node.init.elements) {
            if (element?.type === 'ObjectExpression') {
              const tool = this.extractToolFromObject(element, filePath, varName);
              if (tool) tools.push(tool);
            }
          }
        }

        // Check if this is a prompt variable in our allowlist
        if (context.promptVars.has(varName)) {
          const prompt = this.extractPromptFromNode(node.init, filePath, varName);
          if (prompt) prompts.push(prompt);
        }

        this.captureVariableHint(varName, node.init);
      },

      // Extract prompt objects (e.g., SYSTEM_PROMPTS = { main: "...", mini: "..." })
      ObjectProperty: (path: any) => {
        const node = path.node;

        // Check if this is a property of a referenced prompt object
        const parentVar = this.findParentVariableName(path);
        if (parentVar && context.promptVars.has(`${parentVar}.${node.key.name}`)) {
          const prompt = this.extractPromptFromNode(node.value, filePath, node.key.name, parentVar);
          if (prompt) prompts.push(prompt);
          this.captureVariableHint(node.key.name, node.value);
        }
      },
    });

    return { prompts, tools };
  }

  /**
   * Extract a prompt from a node
   */
  private extractPromptFromNode(
    node: any,
    filePath: string,
    varName: string,
    parentVar?: string
  ): PromptMetadata | null {
    if (!node) return null;

    const exportName = parentVar ? `${parentVar}.${varName}` : varName;

    // String literal
    if (node.type === 'StringLiteral') {
      return {
        path: filePath,
        type: 'system',
        content: node.value,
        charCount: node.value.length,
        contextHints: {
          exportName,
          fileName: path.basename(filePath),
        },
      };
    }

    // Template literal
    if (node.type === 'TemplateLiteral') {
      const { template, variables } = this.extractTemplateLiteralWithVariables(node);
      if (template) {
        return {
          path: filePath,
          type: 'template',
          content: template,
          variables,
          charCount: template.length,
          contextHints: {
            exportName,
            fileName: path.basename(filePath),
          },
        };
      }
    }

    return null;
  }

  /**
   * Extract a tool from an object literal
   */
  private extractToolFromObject(
    node: any,
    filePath: string,
    exportContext: string
  ): ToolMetadata | null {
    let toolName = '';
    let toolDescription = '';
    let parametersSchema: any = null;

    for (const prop of node.properties) {
      if (prop.type === 'ObjectProperty' && prop.key.type === 'Identifier') {
        if (prop.key.name === 'name' && prop.value.type === 'StringLiteral') {
          toolName = prop.value.value;
        }
        if (prop.key.name === 'description' && prop.value.type === 'StringLiteral') {
          toolDescription = prop.value.value;
        }
        if (prop.key.name === 'parameters' && prop.value.type === 'ObjectExpression') {
          // Extract the parameters schema as a plain object
          parametersSchema = this.convertNodeToMock(prop.value);
        }
      }
    }

    if (toolName) {
      return {
        name: toolName,
        path: filePath,
        description: toolDescription || `Tool from ${exportContext}`,
        exportContext,
        parameters: parametersSchema,
        hasSchema: parametersSchema !== null,
      };
    }

    return null;
  }

  /**
   * Extract template literal with variable tracking
   */
  private extractTemplateLiteralWithVariables(node: any): {
    template: string;
    variables: DynamicVariable[];
  } {
    const variables: DynamicVariable[] = [];
    let template = '';

    for (let i = 0; i < node.quasis.length; i++) {
      template += node.quasis[i].value.raw;

      if (i < node.expressions.length) {
        const expr = node.expressions[i];
        const placeholder = '${...}';
        template += placeholder;

        const variable: DynamicVariable = {
          placeholder,
          type: this.inferExpressionType(expr),
          astNode: expr.type,
        };

        // Extract code representation
        if (expr.type === 'Identifier') {
          variable.code = expr.name;
          variable.variablePath = expr.name;
          variable.type = 'variable';
        } else if (expr.type === 'MemberExpression') {
          const path = this.extractMemberPath(expr);
          variable.code = path;
          variable.variablePath = path;
          variable.type = 'member_expression';
        } else if (expr.type === 'CallExpression') {
          variable.code = this.extractCallSignature(expr);
          variable.type = 'function_call';
        }

        // Apply intelligent mocking
        this.applyVariableContext(variable);

        variables.push(variable);
      }
    }

    return { template, variables };
  }

  /**
   * Infer the type of expression
   */
  private inferExpressionType(expr: any): DynamicVariable['type'] {
    if (expr.type === 'Identifier') return 'variable';
    if (expr.type === 'MemberExpression') return 'member_expression';
    if (expr.type === 'CallExpression') return 'function_call';
    return 'expression';
  }

  /**
   * Extract member expression path (e.g., user.profile.name)
   */
  private extractMemberPath(node: any): string {
    const parts: string[] = [];
    let current = node;

    while (current.type === 'MemberExpression') {
      if (current.property.type === 'Identifier') {
        parts.unshift(current.property.name);
      }
      current = current.object;
    }

    if (current.type === 'Identifier') {
      parts.unshift(current.name);
    }

    return parts.join('.');
  }

  /**
   * Extract call signature
   */
  private extractCallSignature(node: any): string {
    if (node.callee.type === 'MemberExpression') {
      const path = this.extractMemberPath(node.callee);
      return `${path}(...)`;
    }
    if (node.callee.type === 'Identifier') {
      return `${node.callee.name}(...)`;
    }
    return 'function(...)';
  }

  /**
   * Apply intelligent mocking based on variable context
   */
  private applyVariableContext(variable: DynamicVariable): void {
    const variablePath = variable.variablePath || variable.code;
    if (!variablePath) return;

    const segments = variablePath.split('.');
    const root = segments[0];
    const hint = this.currentVariableHints.get(root);

    if (hint !== undefined) {
      const resolved = this.resolveMockFromHint(hint, segments.slice(1));
      if (resolved !== undefined) {
        variable.defaultMock = resolved;
        return;
      }
    }

    // Apply heuristic mocks
    const heuristic = HEURISTIC_MOCKS.find(entry => entry.match.test(variablePath));
    if (heuristic) {
      variable.defaultMock = heuristic.value;
    }
  }

  /**
   * Resolve mock value from hint
   */
  private resolveMockFromHint(hint: any, path: string[]): any {
    if (path.length === 0) return hint;

    let current = hint;
    for (const segment of path) {
      if (typeof current === 'object' && current !== null && segment in current) {
        current = current[segment];
      } else {
        return undefined;
      }
    }

    return current;
  }

  /**
   * Capture variable hint from AST node
   */
  private captureVariableHint(varName: string, node: any): void {
    if (!node) return;

    const mock = this.convertNodeToMock(node);
    if (mock !== undefined) {
      this.currentVariableHints.set(varName, mock);
    }
  }

  /**
   * Convert AST node to mock data
   */
  private convertNodeToMock(node: any): any {
    if (!node) return undefined;

    if (node.type === 'StringLiteral') return node.value;
    if (node.type === 'NumericLiteral') return node.value;
    if (node.type === 'BooleanLiteral') return node.value;
    if (node.type === 'NullLiteral') return null;

    if (node.type === 'ObjectExpression') {
      const obj: any = {};
      for (const prop of node.properties) {
        if (prop.type === 'ObjectProperty' && prop.key.type === 'Identifier') {
          obj[prop.key.name] = this.convertNodeToMock(prop.value);
        }
      }
      return obj;
    }

    if (node.type === 'ArrayExpression') {
      return node.elements.map((el: any) => this.convertNodeToMock(el));
    }

    return undefined;
  }

  /**
   * Find parent variable name
   */
  private findParentVariableName(path: any): string | null {
    let current = path;
    while (current) {
      if (current.node.type === 'VariableDeclarator' && current.node.id.type === 'Identifier') {
        return current.node.id.name;
      }
      current = current.parentPath;
    }
    return null;
  }

  private async loadFixtureLibrary(): Promise<void> {
    // Placeholder for future fixture loading
  }
}
