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
      preferredStyles: ['bold reds', 'oak-aged chardonnay'],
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
        { label: 'Domaine Tempier Bandol Rosé 2023', quantity: 6, readyToDrink: true },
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

export class RepoScanner {
  private llmClient?: OpenAI;
  private currentVariableHints = new Map<string, any>();
  private fixtureLibrary = new Map<string, any>();
  private contextBuilderCalls = new Map<string, { builderFunction?: string; contextFunction?: string; fixtureReferences?: string[]; buildPattern?: string }>();

  constructor(
    private rootPath: string,
    private scanPaths: string[] = ['**/*.{ts,js,tsx,jsx,json,yaml,yml}'],
    private excludePaths: string[] = ['**/node_modules/**', '**/dist/**', '**/build/**', '**/.git/**'],
    private useSemanticAnalysis: boolean = false
  ) {
    if (useSemanticAnalysis && process.env.OPENAI_API_KEY) {
      this.llmClient = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    }
  }

  async scan(): Promise<ScanResult> {
    console.log('🔍 Scanning repository for prompts and tools...');

    if (this.useSemanticAnalysis && this.llmClient) {
      console.log('🧠 Semantic analysis enabled - using LLM to detect patterns');
    }

    await this.loadFixtureLibrary();

    const files = await this.findFiles();
    const prompts: PromptMetadata[] = [];
    const tools: ToolMetadata[] = [];
    const fixtures: string[] = [];

    for (const file of files) {
      const ext = path.extname(file);

      if (ext === '.json' || ext === '.yaml' || ext === '.yml') {
        // Check for prompt templates or fixture data
        const content = await fs.readFile(file, 'utf-8');

        if (this.looksLikePrompt(content, file)) {
          prompts.push({
            path: file,
            type: 'template',
            content: content.substring(0, 500), // Preview
          });
        } else if (this.looksLikeFixture(file)) {
          fixtures.push(file);
        }
      } else if (['.ts', '.js', '.tsx', '.jsx'].includes(ext)) {
        // Parse TypeScript/JavaScript for function definitions
        try {
          const content = await fs.readFile(file, 'utf-8');
          const discovered = await this.parseCodeFile(file, content);

          prompts.push(...discovered.prompts);
          tools.push(...discovered.tools);
        } catch (error) {
          // Skip files that can't be parsed
          console.warn(`⚠️  Skipping ${file}: ${error}`);
        }
      }
    }

    console.log(`✅ Found ${prompts.length} prompts, ${tools.length} tools, ${fixtures.length} fixtures`);

    return {
      prompts,
      tools,
      contextBuilders: [],
      fixtures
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

  private looksLikePrompt(content: string, filePath: string): boolean {
    const lower = content.toLowerCase();
    const fileName = path.basename(filePath).toLowerCase();

    return (
      fileName.includes('prompt') ||
      fileName.includes('system') ||
      lower.includes('you are') ||
      lower.includes('assistant') ||
      (lower.includes('role') && lower.includes('content'))
    );
  }

  private looksLikeFixture(filePath: string): boolean {
    const fileName = path.basename(filePath).toLowerCase();
    const dirName = path.basename(path.dirname(filePath)).toLowerCase();

    return (
      fileName.includes('fixture') ||
      fileName.includes('seed') ||
      fileName.includes('mock') ||
      fileName.includes('sample') ||
      dirName.includes('fixtures') ||
      dirName.includes('seeds')
    );
  }

  private async parseCodeFile(
    filePath: string,
    content: string
  ): Promise<{ prompts: PromptMetadata[]; tools: ToolMetadata[] }> {
    const prompts: PromptMetadata[] = [];
    const tools: ToolMetadata[] = [];

    // Track metadata for this file
    const fileTools: Map<string, string> = new Map(); // toolName -> exportContext
    const filePrompts: Map<string, string> = new Map(); // promptName -> exportName
    const fileName = path.basename(filePath);

    try {
      const ast = parser.parse(content, {
        sourceType: 'module',
        plugins: ['typescript', 'jsx', 'decorators-legacy'],
      });

      this.currentVariableHints = new Map<string, any>();
      this.contextBuilderCalls = new Map();

      traverse(ast, {
        // ========== DETECT SDK CALLS ==========

        // OpenAI SDK: client.chat.completions.create()
        CallExpression: (path: any) => {
          const node = path.node;

          // Detect context builder patterns
          this.detectContextBuilderCall(node, filePath);

          // Check for OpenAI chat completion
          if (
            node.callee.type === 'MemberExpression' &&
            node.callee.property.type === 'Identifier' &&
            node.callee.property.name === 'create'
          ) {
            // Look for .chat.completions.create pattern
            let current = node.callee.object;
            const chain: string[] = [];

            while (current.type === 'MemberExpression') {
              if (current.property.type === 'Identifier') {
                chain.unshift(current.property.name);
              }
              current = current.object;
            }

            if (chain.includes('chat') && chain.includes('completions')) {
              // Extract messages/system prompt
              const args = node.arguments[0];
              if (args && args.type === 'ObjectExpression') {
                for (const prop of args.properties) {
                  if (
                    prop.type === 'ObjectProperty' &&
                    prop.key.type === 'Identifier' &&
                    prop.key.name === 'messages'
                  ) {
                    const extracted = this.extractMessagesArray(prop.value);
                    prompts.push(...extracted.map(p => ({ ...p, path: filePath })));
                  }
                }
              }
            }
          }

          // Check for axios.post('/chat/completions') pattern
          if (
            node.callee.type === 'MemberExpression' &&
            node.callee.property.type === 'Identifier' &&
            node.callee.property.name === 'post' &&
            node.arguments.length >= 1
          ) {
            // Check if URL contains chat/completions
            const urlArg = node.arguments[0];
            if (urlArg.type === 'StringLiteral' &&
                (urlArg.value.includes('chat/completions') || urlArg.value.includes('completions'))) {
              // Extract from second argument (payload)
              const payloadArg = node.arguments[1];
              if (payloadArg && payloadArg.type === 'ObjectExpression') {
                for (const prop of payloadArg.properties) {
                  if (prop.type === 'ObjectProperty' && prop.key.type === 'Identifier') {
                    if (prop.key.name === 'messages') {
                      const extracted = this.extractMessagesArray(prop.value);
                      prompts.push(...extracted.map(p => ({ ...p, path: filePath })));
                    }
                  }
                }
              }
            }
          }

          // Check for Anthropic messages.create
          if (
            node.callee.type === 'MemberExpression' &&
            node.callee.property.type === 'Identifier' &&
            node.callee.property.name === 'create' &&
            node.callee.object.type === 'MemberExpression' &&
            node.callee.object.property.type === 'Identifier' &&
            node.callee.object.property.name === 'messages'
          ) {
            const args = node.arguments[0];
            if (args && args.type === 'ObjectExpression') {
              for (const prop of args.properties) {
                if (prop.type === 'ObjectProperty' && prop.key.type === 'Identifier') {
                  // System prompt
                  if (prop.key.name === 'system' && prop.value.type === 'StringLiteral') {
                    prompts.push({
                      path: filePath,
                      type: 'system',
                      content: prop.value.value,
                    });
                  }
                  // Messages array
                  if (prop.key.name === 'messages') {
                    const extracted = this.extractMessagesArray(prop.value);
                    prompts.push(...extracted.map(p => ({ ...p, path: filePath })));
                  }
                }
              }
            }
          }
        },

        // ========== DETECT TOOLS ==========

        // Functions (declarations and expressions)
        FunctionDeclaration: (path: any) => {
          const node = path.node;
          if (node.id) {
            const tool = this.extractToolMetadata(node.id.name, node, filePath, content);
            if (tool) tools.push(tool);
          }
        },

        // Arrow functions and function expressions
        VariableDeclarator: (path: any) => {
          const node = path.node;
          if (node.id.type !== 'Identifier') return;

          // Check for tools
          if (
            node.init &&
            (node.init.type === 'ArrowFunctionExpression' || node.init.type === 'FunctionExpression')
          ) {
            const tool = this.extractToolMetadata(node.id.name, node.init, filePath, content);
            if (tool) tools.push(tool);
          }

          this.captureVariableHint(node.id.name, node.init);

          // Check for prompt strings (including template literals)
          const varName = node.id.name.toLowerCase();
          if (varName.includes('prompt') || varName.includes('system')) {
            // Direct string
            if (node.init?.type === 'StringLiteral') {
              prompts.push({
                path: filePath,
                type: 'system',
                content: node.init.value,
              });
            }
            // Template literal
            else if (node.init?.type === 'TemplateLiteral') {
              const content = this.extractTemplateLiteral(node.init);
              if (content) {
                prompts.push({
                  path: filePath,
                  type: 'system',
                  content,
                });
              }
            }
            // Ternary or logical operators with fallback strings
            // e.g., const systemPrompt = PROMPTS?.MAIN ?? 'You are...'
            else if (node.init?.type === 'ConditionalExpression' ||
                     node.init?.type === 'LogicalExpression') {
              const fallback = this.extractFallbackString(node.init);
              if (fallback) {
                prompts.push({
                  path: filePath,
                  type: 'system',
                  content: fallback,
                });
              }
            }
          }

          // Check for Zod tool schemas
          if (
            node.init?.type === 'CallExpression' &&
            node.init.callee.type === 'MemberExpression' &&
            node.init.callee.object.type === 'Identifier' &&
            node.init.callee.object.name === 'z'
          ) {
            // This is a Zod schema - likely a tool definition
            const zodTool = this.extractZodTool(node.id.name, node.init, filePath);
            if (zodTool) tools.push(zodTool);
          }

          // Check for tool arrays (e.g., const WINE_FUNCTIONS = [...])
          if (
            (varName.includes('function') || varName.includes('tool') || varName.includes('schema')) &&
            node.init?.type === 'ArrayExpression'
          ) {
            const arrayName = node.id.name;

            // Extract individual tools from array (ONLY top-level)
            for (const element of node.init.elements) {
              if (element?.type === 'ObjectExpression') {
                // Extract tool name, description, and parameters from top-level object
                let toolName = '';
                let toolDescription = '';
                let parametersSchema: any = null;

                for (const prop of element.properties) {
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

                // Only add if we found a name (this is a real tool definition)
                if (toolName) {
                  tools.push({
                    name: toolName,
                    path: filePath,
                    description: toolDescription || `Tool from ${arrayName}`,
                    exportContext: arrayName,
                    parameters: parametersSchema,
                    hasSchema: parametersSchema !== null,
                  });
                  fileTools.set(toolName, arrayName);
                }
              }
            }
          }
        },

        // Object properties (for prompts in config objects)
        ObjectProperty: (path: any) => {
          const node = path.node;

          if (node.key.type === 'Identifier') {
            const keyName = node.key.name.toLowerCase();
            const propertyName = node.key.name;

            // Check if we're inside a tool array element
            // If so, skip processing because we already handled it in VariableDeclarator
            let isInsideToolArray = false;
            let checkParent: typeof path.parentPath | null = path.parentPath;
            while (checkParent) {
              // Check if we're in an array that's assigned to a TOOLS/FUNCTIONS variable
              if (checkParent.node.type === 'VariableDeclarator' &&
                  checkParent.node.id.type === 'Identifier' &&
                  checkParent.node.init?.type === 'ArrayExpression') {
                const varName = checkParent.node.id.name.toLowerCase();
                if (varName.includes('function') || varName.includes('tool') || varName.includes('schema')) {
                  isInsideToolArray = true;
                  break;
                }
              }
              checkParent = checkParent.parentPath || null;
            }

            if (isInsideToolArray) {
              return; // Skip - already processed in VariableDeclarator
            }

            // Check if this property is in a PROMPTS/TOOLS object literal
            let isPromptsObject = false;
            let isToolsObject = false;
            let parentVarName = '';

            // Walk up to find if this is part of a variable declaration
            let current: typeof path.parentPath | null = path.parentPath;
            while (current) {
              if (current.node.type === 'VariableDeclarator' && current.node.id.type === 'Identifier') {
                const varName = current.node.id.name.toLowerCase();
                parentVarName = current.node.id.name;

                if (varName.includes('prompt')) {
                  isPromptsObject = true;
                } else if (varName.includes('tool') || varName.includes('function') || varName.includes('schema')) {
                  isToolsObject = true;
                }
                break;
              }
              current = current.parentPath || null;
            }

            // Detect prompts
            if (keyName.includes('prompt') || keyName.includes('system') || isPromptsObject) {
              let promptContent = '';
              let variables: DynamicVariable[] = [];

              if (node.value.type === 'StringLiteral') {
                promptContent = node.value.value;
              } else if (node.value.type === 'TemplateLiteral') {
                const extracted = this.extractTemplateLiteralWithVariables(node.value);
                promptContent = extracted.template || '';
                variables = extracted.variables;
              }

            if (promptContent) {
              this.captureVariableHint(propertyName, node.value);

              // Track this prompt
              filePrompts.set(propertyName, parentVarName);

                const contextHints: PromptContextHints = {
                  fileName,
                  exportName: propertyName,
                  variableName: parentVarName,
                };

                prompts.push({
                  path: filePath,
                  type: 'system',
                  content: promptContent,
                  variables: variables.length > 0 ? variables : undefined,
                  contextHints,
                  charCount: promptContent.length,
                });
              }
            }

            // Detect tools in object properties
            if (isToolsObject && node.value.type === 'ObjectExpression') {
              // This is a tool definition in a tools object
              const toolDef = this.extractToolFromObject(node.key.name, node.value, filePath);
              if (toolDef) {
                toolDef.exportContext = parentVarName;
                toolDef.hasSchema = true;
                tools.push(toolDef);
                fileTools.set(node.key.name, parentVarName);
              }
            }
          }
       },
     });

      // Post-processing: Associate tools with prompts from same file
      if (fileTools.size > 0 && prompts.length > 0) {
        const toolNames = Array.from(fileTools.keys());

        for (const prompt of prompts) {
          // All prompts in this file get associated with all tools in this file
          prompt.requiredTools = toolNames;

          // Update context hints with related prompts
          if (prompt.contextHints) {
            prompt.contextHints.relatedPrompts = Array.from(filePrompts.keys())
              .filter(name => name !== prompt.contextHints?.exportName);
          }
        }

        // Update tools with prompt references
        for (const tool of tools) {
          const promptNames = Array.from(filePrompts.keys());
          if (promptNames.length > 0) {
            tool.usedInPrompts = promptNames;
          }
        }
      }

      // Apply context builder info to prompts
      const contextBuilderInfo = this.contextBuilderCalls.get(filePath);
      if (contextBuilderInfo) {
        for (const prompt of prompts) {
          prompt.contextBuilder = {
            detected: true,
            builderFunction: contextBuilderInfo.builderFunction,
            contextFunction: contextBuilderInfo.contextFunction,
            fixtureReferences: contextBuilderInfo.fixtureReferences,
            buildPattern: contextBuilderInfo.buildPattern as any,
          };
        }
      }

      // Semantic analysis with LLM
      if (this.useSemanticAnalysis && this.llmClient && (prompts.length > 0 || tools.length > 0)) {
        const enriched = await this.enrichWithSemanticAnalysis(filePath, content, { prompts, tools });
        return enriched;
      }
    } catch (error) {
      // Parsing failed, skip
    }

    return { prompts, tools };
  }

  private extractMessagesArray(node: any): PromptMetadata[] {
    const messages: PromptMetadata[] = [];

    if (node.type === 'ArrayExpression') {
      for (const element of node.elements) {
        if (element?.type === 'ObjectExpression') {
          let role = '';
          let content = '';

          for (const prop of element.properties) {
            if (prop.type === 'ObjectProperty' && prop.key.type === 'Identifier') {
              if (prop.key.name === 'role' && prop.value.type === 'StringLiteral') {
                role = prop.value.value;
              }
              if (prop.key.name === 'content') {
                if (prop.value.type === 'StringLiteral') {
                  content = prop.value.value;
                } else if (prop.value.type === 'TemplateLiteral') {
                  content = this.extractTemplateLiteral(prop.value) || '';
                }
              }
            }
          }

          if (role === 'system') {
            messages.push({ path: '', type: 'system', content });
          }
        }
      }
    }

    return messages;
  }

  private extractTemplateLiteral(node: any): string | null {
    const { template } = this.extractTemplateLiteralWithVariables(node);
    return template;
  }

  private extractTemplateLiteralWithVariables(node: any): { template: string | null; variables: DynamicVariable[] } {
    if (node.type !== 'TemplateLiteral') {
      return { template: null, variables: [] };
    }

    let template = '';
    const variables: DynamicVariable[] = [];

    for (let i = 0; i < node.quasis.length; i++) {
      template += node.quasis[i].value.raw;

      if (i < node.expressions.length) {
        const expr = node.expressions[i];
        const placeholder = '${...}';
        template += placeholder;

        // Extract variable info from the expression
        const variable = this.extractDynamicVariable(expr, placeholder);
        if (variable) {
          variables.push(variable);
        }
      }
    }

    return { template, variables };
  }

  private extractDynamicVariable(node: any, placeholder: string): DynamicVariable | null {
    if (!node) return null;

    const variable: DynamicVariable = {
      placeholder,
      type: 'expression',
      astNode: node.type,
    };

    try {
      // Handle different expression types
      switch (node.type) {
        case 'Identifier':
          variable.type = 'variable';
          variable.variablePath = node.name;
          variable.code = node.name;
          break;

        case 'MemberExpression':
          variable.type = 'member_expression';
          variable.variablePath = this.extractMemberPath(node);
          variable.code = variable.variablePath;
          break;

        case 'CallExpression':
          variable.type = 'function_call';
          variable.code = this.extractCallExpression(node);
          // Try to generate a mock value for common patterns
          variable.defaultMock = this.generateMockValue(node);
          break;

        case 'ConditionalExpression':
        case 'LogicalExpression':
        case 'BinaryExpression':
          variable.type = 'expression';
          variable.code = this.serializeExpression(node);
          break;

        default:
          variable.type = 'expression';
          variable.code = `[${node.type}]`;
      }

      this.applyVariableContext(variable);
      return variable;
    } catch (error) {
      // If we can't extract cleanly, return basic info
      return {
        placeholder,
        type: 'expression',
        astNode: node.type,
        code: '[complex expression]',
      };
    }
  }

  private extractMemberPath(node: any): string {
    const parts: string[] = [];
    let current = node;

    while (current) {
      if (current.type === 'MemberExpression') {
        if (current.property.type === 'Identifier') {
          parts.unshift(current.property.name);
        }
        current = current.object;
      } else if (current.type === 'Identifier') {
        parts.unshift(current.name);
        break;
      } else {
        break;
      }
    }

    return parts.join('.');
  }

  private extractCallExpression(node: any): string {
    // Try to reconstruct a readable function call
    let callee = '';

    if (node.callee.type === 'Identifier') {
      callee = node.callee.name;
    } else if (node.callee.type === 'MemberExpression') {
      callee = this.extractMemberPath(node.callee);
    }

    // Add arguments count hint
    const argCount = node.arguments?.length || 0;
    return `${callee}(${argCount > 0 ? '...' : ''})`;
  }

  private applyVariableContext(variable: DynamicVariable): void {
    if (variable.defaultMock !== undefined) {
      return;
    }

    const variablePath = variable.variablePath || variable.code;
    if (!variablePath) {
      return;
    }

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

    const fixture = this.fixtureLibrary.get(variablePath) || this.fixtureLibrary.get(root);
    if (fixture !== undefined) {
      variable.defaultMock = fixture;
      return;
    }

    const heuristic = HEURISTIC_MOCKS.find(entry => entry.match.test(variablePath));
    if (heuristic) {
      variable.defaultMock = heuristic.value;
    }
  }

  private async loadFixtureLibrary(): Promise<void> {
    const candidates = [
      path.join(this.rootPath, 'evaldeck', 'fixtures'),
      path.join(this.rootPath, 'demo', 'evaldeck', 'fixtures'),
    ];

    const library = new Map<string, any>();

    for (const dir of candidates) {
      try {
        const entries = await fs.readdir(dir, { withFileTypes: true });
        for (const entry of entries) {
          if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
          const key = entry.name.replace(/\.json$/, '');
          const content = await fs.readFile(path.join(dir, entry.name), 'utf-8');
          try {
            const data = JSON.parse(content);
            library.set(key, data);
          } catch {
            // ignore invalid fixture
          }
        }
      } catch {
        // Directory may not exist
        continue;
      }
    }

    this.fixtureLibrary = library;
  }

  private captureVariableHint(name: string, init: any): void {
    if (!name || !init) return;

    const mock = this.convertNodeToMock(init);
    if (mock !== undefined) {
      this.currentVariableHints.set(name, mock);
    }
  }

  private resolveMockFromHint(hint: any, remainingPath: string[]): any {
    if (!remainingPath.length) {
      return hint;
    }

    const [next, ...rest] = remainingPath;

    if (hint && typeof hint === 'object') {
      if (Array.isArray(hint)) {
        const first = hint[0];
        return this.resolveMockFromHint(first, rest);
      }

      if (next in hint) {
        return this.resolveMockFromHint(hint[next], rest);
      }
    }

    return undefined;
  }

  private convertNodeToMock(node: any): any {
    if (!node) return undefined;

    switch (node.type) {
      case 'ObjectExpression': {
        const obj: Record<string, any> = {};
        for (const prop of node.properties) {
          if (prop.type === 'ObjectProperty') {
            const key = prop.key.type === 'Identifier' ? prop.key.name : prop.key.value;
            obj[key] = this.convertNodeToMock(prop.value);
          }
        }
        return obj;
      }
      case 'ArrayExpression':
        return node.elements.map((el: any) => this.convertNodeToMock(el ?? { type: 'Identifier', name: 'item' }));
      case 'StringLiteral':
        return node.value;
      case 'NumericLiteral':
        return node.value;
      case 'BooleanLiteral':
        return node.value;
      case 'NullLiteral':
        return null;
      case 'TemplateLiteral':
        return this.extractTemplateLiteral(node) ?? '';
      case 'CallExpression':
        return this.generateMockValue(node) ?? '[result]';
      case 'Identifier': {
        const fallback = this.currentVariableHints.get(node.name);
        return fallback ?? `[${node.name}]`;
      }
      default:
        return undefined;
    }
  }

  private serializeExpression(node: any): string {
    // Simple serialization for common expressions
    if (node.type === 'ConditionalExpression') {
      return '... ? ... : ...';
    } else if (node.type === 'LogicalExpression') {
      return `... ${node.operator} ...`;
    } else if (node.type === 'BinaryExpression') {
      return `... ${node.operator} ...`;
    }
    return '[expression]';
  }

  private generateMockValue(node: any): any {
    // Generate sensible mock values for common patterns
    if (node.type === 'CallExpression') {
      const calleePath = node.callee.type === 'MemberExpression'
        ? this.extractMemberPath(node.callee)
        : node.callee.name || '';

      // Date patterns
      if (calleePath.includes('Date') && calleePath.includes('toLocaleString')) {
        return 'January 15, 2025';
      }
      if (calleePath.includes('Date') && calleePath.includes('toISO')) {
        return '2025-01-15T12:00:00.000Z';
      }
      if (calleePath === 'Date.now') {
        return Date.now();
      }

      // String methods
      if (calleePath.includes('toString')) {
        return '[string]';
      }
      if (calleePath.includes('toUpperCase')) {
        return 'MOCK VALUE';
      }
      if (calleePath.includes('toLowerCase')) {
        return 'mock value';
      }
    }

    return undefined;
  }

  private extractFallbackString(node: any): string | null {
    // Handle: condition ? 'value' : 'fallback'
    if (node.type === 'ConditionalExpression') {
      // Check consequent (true branch)
      if (node.consequent.type === 'StringLiteral') {
        return node.consequent.value;
      }
      // Check alternate (false branch)
      if (node.alternate.type === 'StringLiteral') {
        return node.alternate.value;
      }
      // Recursively check nested ternaries
      return this.extractFallbackString(node.alternate) || this.extractFallbackString(node.consequent);
    }

    // Handle: value ?? 'fallback' or value || 'fallback'
    if (node.type === 'LogicalExpression') {
      // Right side is usually the fallback
      if (node.right.type === 'StringLiteral') {
        return node.right.value;
      }
      // Left side might be a string too
      if (node.left.type === 'StringLiteral') {
        return node.left.value;
      }
      // Recursively check nested logical expressions
      return this.extractFallbackString(node.right) || this.extractFallbackString(node.left);
    }

    return null;
  }

  private extractToolFromObject(name: string, node: any, filePath: string): ToolMetadata | null {
    // Extract basic tool info from an object expression
    let description = '';

    // Look for description property
    if (node.type === 'ObjectExpression') {
      for (const prop of node.properties) {
        if (prop.type === 'ObjectProperty' && prop.key.type === 'Identifier') {
          if (prop.key.name === 'description' && prop.value.type === 'StringLiteral') {
            description = prop.value.value;
          }
        }
      }
    }

    return {
      name,
      path: filePath,
      description: description || `Tool: ${name}`,
    };
  }

  private extractToolMetadata(
    name: string,
    node: any,
    filePath: string,
    fileContent: string
  ): ToolMetadata | null {
    // Enhanced tool detection patterns
    const toolPatterns = [
      /^(create|get|fetch|update|delete|send|post|put|patch|set|add|remove|find|search|query|execute|process|handle|manage|calculate|generate|analyze|validate|check|verify|save|load|read|write)/i,
      /tool$/i, // ends with "tool"
      /^[a-z]+[A-Z]/, // camelCase (likely a function)
    ];

    const looksLikeTool = toolPatterns.some(pattern => pattern.test(name));

    // Also check for JSDoc comments with @tool or @function tags
    const hasToolAnnotation = fileContent.includes(`@tool`) || fileContent.includes(`@function ${name}`);

    if (!looksLikeTool && !hasToolAnnotation) return null;

    // Try to extract description from JSDoc
    let description = `Function ${name} discovered in ${path.basename(filePath)}`;

    const jsdocMatch = fileContent.match(new RegExp(`/\\*\\*[^*]*\\*+(?:[^/*][^*]*\\*+)*/\\s*(?:export\\s+)?(?:async\\s+)?(?:function\\s+)?${name}`, 's'));
    if (jsdocMatch) {
      const jsdoc = jsdocMatch[0];
      const descMatch = jsdoc.match(/@description\s+([^\n@]+)/);
      if (descMatch) {
        description = descMatch[1].trim();
      } else {
        // Use first line of JSDoc as description
        const lines = jsdoc.split('\n').slice(1, -1).map(l => l.replace(/^\s*\*\s?/, ''));
        const firstLine = lines.find(l => l && !l.startsWith('@'));
        if (firstLine) description = firstLine;
      }
    }

    return {
      name,
      path: filePath,
      description,
    };
  }

  private extractZodTool(name: string, node: any, filePath: string): ToolMetadata | null {
    // Basic Zod schema detection - in production, we'd parse the full schema
    return {
      name,
      path: filePath,
      description: `Zod schema ${name} (likely tool definition)`,
    };
  }

  private async enrichWithSemanticAnalysis(
    filePath: string,
    content: string,
    initial: { prompts: PromptMetadata[]; tools: ToolMetadata[] }
  ): Promise<{ prompts: PromptMetadata[]; tools: ToolMetadata[] }> {
    if (!this.llmClient) return initial;

    try {
      const response = await this.llmClient.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: `You are a code analysis assistant. Analyze code to identify:
1. AI prompts (system prompts, user prompts, instructions to LLMs)
2. Tool/function definitions that might be used by LLMs

Return a JSON object with:
{
  "additionalPrompts": [{ "type": "system" | "user", "content": "...", "lineNumber": number }],
  "additionalTools": [{ "name": "...", "description": "...", "lineNumber": number }]
}`
          },
          {
            role: 'user',
            content: `File: ${path.basename(filePath)}\n\n\`\`\`typescript\n${content.substring(0, 3000)}\n\`\`\``
          }
        ],
        response_format: { type: 'json_object' },
        temperature: 0.1,
      });

      const result = JSON.parse(response.choices[0].message.content || '{}');

      const additionalPrompts: PromptMetadata[] = (result.additionalPrompts || []).map((p: any) => ({
        path: filePath,
        type: p.type,
        content: p.content,
      }));

      const additionalTools: ToolMetadata[] = (result.additionalTools || []).map((t: any) => ({
        name: t.name,
        path: filePath,
        description: t.description,
      }));

      return {
        prompts: [...initial.prompts, ...additionalPrompts],
        tools: [...initial.tools, ...additionalTools],
      };
    } catch (error) {
      console.warn('⚠️  Semantic analysis failed:', error);
      return initial;
    }
  }

  private detectContextBuilderCall(node: any, filePath: string): void {
    if (node.type !== 'CallExpression') return;

    let functionName = '';

    // Extract function name from different call patterns
    if (node.callee.type === 'Identifier') {
      functionName = node.callee.name;
    } else if (node.callee.type === 'MemberExpression') {
      functionName = this.extractMemberPath(node.callee);
    }

    const lowerName = functionName.toLowerCase();

    // Detect context building patterns
    const contextBuilderPatterns = [
      'buildcacheoptimizedprompt',
      'buildfullcontext',
      'fetchfullcontext',
      'buildcontext',
      'getcontext',
      'fetchcontext',
      'buildprompt',
      'constructprompt',
      'enhanceprompt',
    ];

    const contextFetchPatterns = [
      'fetchfullcontext',
      'getfullcontext',
      'loadcontext',
      'fetchusercontext',
    ];

    const isContextBuilder = contextBuilderPatterns.some(pattern =>
      lowerName.replace(/[._-]/g, '').includes(pattern)
    );

    const isContextFetch = contextFetchPatterns.some(pattern =>
      lowerName.replace(/[._-]/g, '').includes(pattern)
    );

    if (isContextBuilder || isContextFetch) {
      const info: any = {};

      if (isContextBuilder) {
        info.builderFunction = functionName;
      }

      if (isContextFetch) {
        info.contextFunction = functionName;
      }

      // Detect fixture references in arguments
      const fixtureRefs = new Set<string>();
      if (node.arguments) {
        for (const arg of node.arguments) {
          this.extractFixtureReferences(arg, fixtureRefs);
        }
      }

      if (fixtureRefs.size > 0) {
        info.fixtureReferences = Array.from(fixtureRefs);
      }

      // Determine build pattern
      if (lowerName.includes('cache') || lowerName.includes('optimized')) {
        info.buildPattern = 'cache-optimized';
      } else if (lowerName.includes('template')) {
        info.buildPattern = 'template-interpolation';
      } else if (lowerName.includes('concat') || lowerName.includes('join')) {
        info.buildPattern = 'simple-concat';
      } else {
        info.buildPattern = 'custom';
      }

      // Store with file path as key
      this.contextBuilderCalls.set(filePath, info);
    }
  }

  private extractFixtureReferences(node: any, refs: Set<string>): void {
    if (!node) return;

    switch (node.type) {
      case 'Identifier':
        // Check if this identifier matches known fixtures
        const name = node.name.toLowerCase();
        if (this.fixtureLibrary.has(name)) {
          refs.add(name);
        }
        // Also check for common fixture names
        const fixturePatterns = ['cellar', 'user', 'consumption', 'taste', 'profile', 'wine', 'acquisition'];
        if (fixturePatterns.some(p => name.includes(p))) {
          refs.add(name);
        }
        break;

      case 'MemberExpression':
        this.extractFixtureReferences(node.object, refs);
        this.extractFixtureReferences(node.property, refs);
        break;

      case 'ObjectExpression':
        for (const prop of node.properties) {
          if (prop.type === 'ObjectProperty') {
            this.extractFixtureReferences(prop.value, refs);
          }
        }
        break;

      case 'ArrayExpression':
        for (const element of node.elements) {
          this.extractFixtureReferences(element, refs);
        }
        break;

      case 'CallExpression':
        this.extractFixtureReferences(node.callee, refs);
        for (const arg of node.arguments) {
          this.extractFixtureReferences(arg, refs);
        }
        break;
    }
  }
}
