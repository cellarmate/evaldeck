/**
 * The Ultimate Scanner™
 *
 * The entire value prop of EvalDeck. This scanner is PERFECT.
 * It's resource-intensive and takes time, but it does everything right.
 *
 * Features:
 * 1. Finds ALL prompts for any LLM provider (OpenAI, Anthropic, etc.)
 * 2. Detects context builders and maps data dependencies
 * 3. Generates realistic fixtures using LLM
 * 4. Creates 2 seed scenarios for every (prompt, tool) combination
 * 5. Validates everything end-to-end during setup
 * 6. INSANELY descriptive logging so users see the magic
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { parse } from '@babel/parser';
import traverseModule from '@babel/traverse';
import * as t from '@babel/types';
import Anthropic from '@anthropic-ai/sdk';
import prompts from 'prompts';

const traverse = (traverseModule as any).default || traverseModule;
import type {
  ScanResult,
  PromptMetadata,
  ToolMetadata,
  ContextBuilderMetadata,
  DynamicVariable,
  AgentTool
} from './types.js';

interface ScanOptions {
  rootDir: string;
  outputDir?: string;
  verbose?: boolean;
  apiKey?: string;
  interactive?: boolean;
}

interface PromptToolMapping {
  promptId: string;
  promptPath: string;
  tools: string[];
}

/**
 * The Ultimate Scanner
 */
export class UltimateScanner {
  private rootDir: string;
  private outputDir: string;
  private verbose: boolean;
  private interactive: boolean;
  private client: Anthropic;
  private prompts: PromptMetadata[] = [];
  private tools: ToolMetadata[] = [];
  private contextBuilders: ContextBuilderMetadata[] = [];
  private promptToolMappings: PromptToolMapping[] = [];

  constructor(options: ScanOptions) {
    this.rootDir = options.rootDir;
    this.outputDir = options.outputDir || path.join(this.rootDir, 'evaldeck');
    this.verbose = options.verbose ?? true;
    this.interactive = options.interactive ?? false;
    this.client = new Anthropic({
      apiKey: options.apiKey || process.env.ANTHROPIC_API_KEY,
    });
  }

  /**
   * Main scan orchestration
   */
  async scan(): Promise<ScanResult> {
    this.log('🔍 STARTING ULTIMATE SCAN', 'title');
    this.log(`Root directory: ${this.rootDir}`, 'info');
    this.log(`Output directory: ${this.outputDir}`, 'info');
    this.log('');

    // Phase 1: Discovery
    this.log('📡 PHASE 1: DISCOVERY', 'title');
    await this.discoverPrompts();
    await this.discoverTools();
    await this.discoverContextBuilders();

    // Phase 1.5: AI Filtering
    this.log('\n🤖 PHASE 1.5: AI FEATURE FILTERING', 'title');
    await this.filterAIRelatedItems();

    // Phase 1.6: Interactive Prompt Selection (DEFAULT)
    if (this.prompts.length > 0) {
      this.log('\n✨ PHASE 1.6: INTERACTIVE PROMPT SELECTION', 'title');
      await this.interactivePromptSelection();
    }

    await this.mapPromptToolConnections();

    // Phase 2: Fixture Generation
    this.log('\n🏗️  PHASE 2: FIXTURE GENERATION', 'title');
    const fixtures = await this.generateFixtures();

    // Phase 3: Scenario Generation
    this.log('\n🎬 PHASE 3: SCENARIO GENERATION', 'title');
    const actualScenarioCount = await this.generateScenarios(fixtures);

    // Phase 4: Validation
    this.log('\n✅ PHASE 4: VALIDATION', 'title');
    await this.validateSetup(fixtures);

    // Save results
    const result: ScanResult = {
      prompts: this.prompts,
      tools: this.tools,
      contextBuilders: this.contextBuilders,
      fixtures: [],
    };

    // Debug: Check requiredTools before saving
    this.log(`\n🔍 DEBUG: Checking requiredTools before saving...`, 'info');
    for (const prompt of this.prompts) {
      const exportName = prompt.contextHints?.exportName || 'unknown';
      this.log(`  ${exportName}: requiredTools=${prompt.requiredTools?.length || 0}`, 'detail');
    }

    await this.saveResults(result);

    this.log('\n🎉 SCAN COMPLETE!', 'success');
    this.log(`Found ${this.prompts.length} prompts, ${this.tools.length} tools, ${this.contextBuilders.length} context builders`);
    this.log(`Generated ${Object.keys(fixtures).length} fixtures and ${actualScenarioCount} scenarios`);

    return result;
  }

  /**
   * Phase 1: Discover all prompts
   */
  private async discoverPrompts(): Promise<void> {
    this.log('🔎 Scanning for prompts...', 'step');

    const files = await this.findSourceFiles();
    let promptCount = 0;

    for (const file of files) {
      const relativePath = path.relative(this.rootDir, file);
      this.log(`  Scanning ${relativePath}...`, 'detail');

      const content = await fs.readFile(file, 'utf-8');
      const prompts = await this.extractPromptsFromFile(file, content);

      if (prompts.length > 0) {
        this.log(`    ✓ Found ${prompts.length} prompt(s)`, 'success');
        this.prompts.push(...prompts);
        promptCount += prompts.length;
      }
    }

    this.log(`✓ Discovered ${promptCount} total prompts`, 'success');
  }

  /**
   * Extract prompts from a single file
   */
  private async extractPromptsFromFile(filePath: string, content: string): Promise<PromptMetadata[]> {
    const prompts: PromptMetadata[] = [];
    const ext = path.extname(filePath);

    try {
      let ast;
      if (ext === '.ts' || ext === '.tsx') {
        ast = parse(content, {
          sourceType: 'module',
          plugins: ['typescript', 'jsx', ['optionalChainingAssign', { version: '2023-07' }]],
        });
      } else if (ext === '.js' || ext === '.jsx') {
        ast = parse(content, {
          sourceType: 'module',
          plugins: ['jsx'],
        });
      } else {
        return prompts;
      }

      // Track visited nodes to avoid duplicates
      const visitedPrompts = new Set<string>();

      traverse(ast, {
        // Look for system prompts in various patterns
        StringLiteral: (path: any) => {
          const value = path.node.value;

          // Must be substantial (likely a prompt)
          if (value.length > 80) {
            // Check if it looks like an AI prompt
            const promptScore = this.calculatePromptScore(value);
            if (promptScore >= 3) { // Need at least 3 indicators
              const promptKey = this.createPromptKey(value);
              if (!visitedPrompts.has(promptKey)) {
                visitedPrompts.add(promptKey);
                const prompt = this.buildPromptMetadata(filePath, value, path);
                if (prompt) {
                  prompts.push(prompt);
                }
              }
            }
          }
        },

        TemplateLiteral: (path: any) => {
          // Reconstruct template literal value
          const { reconstructed, variables } = this.reconstructTemplateLiteral(path.node);

          if (reconstructed.length > 80) {
            const promptScore = this.calculatePromptScore(reconstructed);
            if (promptScore >= 3) { // Need at least 3 indicators
              const promptKey = this.createPromptKey(reconstructed);
              if (!visitedPrompts.has(promptKey)) {
                visitedPrompts.add(promptKey);
                const prompt = this.buildPromptMetadata(filePath, reconstructed, path, variables);
                if (prompt) {
                  prompts.push(prompt);
                }
              }
            }
          }
        },
      });
    } catch (error) {
      // Skip files that can't be parsed
      this.log(`    ⚠ Could not parse file: ${error}`, 'warn');
    }

    return prompts;
  }

  /**
   * Calculate a score for how likely text is an AI prompt
   * Returns number of indicators found (higher = more confident)
   */
  private calculatePromptScore(text: string): number {
    let score = 0;

    // Strong indicators (worth 2 points each)
    const strongIndicators = [
      /you are (?:a|an|the)/i,                    // "You are a helpful assistant"
      /your (?:role|task|job|goal) (?:is|as)/i,   // "Your role is to..."
      /(?:^|\n)## /m,                               // Markdown headers (common in prompts)
      /(?:system|assistant|user):/i,               // Role labels
      /\${[^}]+}/,                                  // Template variables ${...}
    ];

    strongIndicators.forEach(pattern => {
      if (pattern.test(text)) score += 2;
    });

    // Medium indicators (worth 1 point each)
    const mediumIndicators = [
      /\b(?:instructions?|guidelines?|rules?)\s*:/i,  // "Instructions:", "Guidelines:"
      /\b(?:must|should|always|never)\b.*\b(?:respond|reply|answer|call|use)/i,  // Behavioral rules
      /\b(?:function|tool|action)s?\s+(?:available|provided|to use)/i,  // Function/tool descriptions
      /\b(?:context|information|data)\s+(?:about|for|regarding)/i,  // Context descriptions
      /\bwhen\s+(?:user|the user|users?)\b/i,         // User interaction patterns
      /\b(?:example|sample)\s*:/i,                    // Examples section
      /\bcritical\s*:/i,                              // Critical instructions
      /\b(?:do not|don't)\s+(?:mention|tell|say|reveal)/i,  // Negative instructions
    ];

    mediumIndicators.forEach(pattern => {
      if (pattern.test(text)) score += 1;
    });

    // Weak indicators (worth 0.5 points each, need multiple)
    const weakIndicators = [
      /\bLLM\b/i,
      /\bAI\b/,
      /\b(?:conversational|friendly|helpful|professional)\s+(?:tone|style|manner)/i,
      /\bprompt\b/i,
      /\b(?:model|assistant)\s+(?:should|must|will)/i,
    ];

    let weakCount = 0;
    weakIndicators.forEach(pattern => {
      if (pattern.test(text)) weakCount++;
    });
    score += Math.floor(weakCount / 2); // Every 2 weak indicators = 1 point

    // Bonus points for structural characteristics
    if (text.split('\n').length > 5) score += 0.5;  // Multi-line
    if (text.length > 300) score += 0.5;             // Substantial length
    if (/(?:^|\n)(?:-|\*|\d+\.)\s+/m.test(text)) score += 0.5;  // Bullet points or numbered lists

    return score;
  }

  /**
   * Create a unique key for a prompt to avoid duplicates
   */
  private createPromptKey(content: string): string {
    // Use first 100 chars + length as key
    const preview = content.substring(0, 100).replace(/\s+/g, ' ').trim();
    return `${preview}_${content.length}`;
  }

  /**
   * Build prompt metadata from AST node
   */
  private buildPromptMetadata(
    filePath: string,
    content: string,
    astPath: any,
    variables?: DynamicVariable[]
  ): PromptMetadata | null {
    const parent = astPath.parent;
    let exportName: string | undefined;
    let variableName: string | undefined;
    let isExported = false;

    // Try to find export name and context
    if (t.isVariableDeclarator(parent)) {
      if (t.isIdentifier(parent.id)) {
        variableName = parent.id.name;
        exportName = variableName;

        // Check if this variable is exported
        let currentPath = astPath;
        while (currentPath && !isExported) {
          if (t.isExportNamedDeclaration(currentPath.parent) ||
              t.isExportDefaultDeclaration(currentPath.parent)) {
            isExported = true;
          }
          currentPath = currentPath.parentPath;
        }
      }
    } else if (t.isObjectProperty(parent)) {
      if (t.isIdentifier(parent.key)) {
        exportName = parent.key.name;
      } else if (t.isStringLiteral(parent.key)) {
        exportName = parent.key.value;
      }

      // Check if parent object is exported
      let currentPath = astPath;
      while (currentPath && !isExported) {
        if (t.isExportNamedDeclaration(currentPath.parent) ||
            t.isExportDefaultDeclaration(currentPath.parent)) {
          isExported = true;
        }
        currentPath = currentPath.parentPath;
      }
    }

    // Detect type based on content
    let type: 'template' | 'system' | 'function' = 'system';
    if (variables && variables.length > 0) {
      type = 'template';
    } else if (/function|tool|call/i.test(content)) {
      type = 'function';
    }

    return {
      path: filePath,
      type,
      content,
      variables: variables || [],
      contextHints: {
        fileName: path.basename(filePath),
        exportName,
        variableName,
        detectedTools: this.detectToolsInPrompt(content),
      },
      charCount: content.length,
    };
  }

  /**
   * Detect which tools are referenced in a prompt
   */
  private detectToolsInPrompt(content: string): string[] {
    const candidates = new Set<string>();

    const STOP_WORDS = new Set([
      'a', 'an', 'and', 'call', 'calls', 'calling', 'function', 'functions', 'for',
      'in', 'of', 'on', 'the', 'tool', 'tools', 'usage', 'use', 'using', 'with',
      'only', 'so', 'yet', 'name', 'names', 'automatically', 'behavior', 'behaviour',
    ]);

    const cleanIdentifier = (raw: string | undefined): string | null => {
      if (!raw) return null;
      const trimmed = raw.trim().replace(/[^A-Za-z0-9_]/g, '');
      if (!trimmed) return null;
      const lower = trimmed.toLowerCase();
      if (STOP_WORDS.has(lower)) return null;
      if (lower.length < 3) return null;
      if (/^[a-z]+$/.test(trimmed) && !(/[A-Z]/.test(trimmed) || trimmed.includes('_'))) {
        return null;
      }
      return trimmed;
    };

    const directivePattern = /(?:call|use|invoke|trigger|run)\s+(?:the\s+|a\s+|an\s+)?([A-Za-z_][A-Za-z0-9_]*)/gi;
    for (const match of content.matchAll(directivePattern)) {
      const cleaned = cleanIdentifier(match[1]);
      if (cleaned) {
        candidates.add(cleaned);
      }
    }

    const callPattern = /([A-Za-z_][A-Za-z0-9_]*)\s*\(/g;
    for (const match of content.matchAll(callPattern)) {
      const cleaned = cleanIdentifier(match[1]);
      if (cleaned) {
        candidates.add(cleaned);
      }
    }

    return Array.from(candidates);
  }

  private ensureToolMetadata(toolName: string, sourcePrompt: PromptMetadata, exportName?: string): void {
    if (this.tools.some(tool => tool.name === toolName)) {
      return;
    }

    this.log(`  ⚠ Adding stub metadata for referenced tool '${toolName}'`, 'warn');
    this.tools.push({
      name: toolName,
      path: sourcePrompt.path,
      description: `Auto-detected from prompt ${exportName || sourcePrompt.contextHints?.variableName || 'unknown'}`,
      parameters: {},
      exportContext: 'AUTO_DETECTED',
    });
  }

  /**
   * Reconstruct template literal value with variable tracking
   */
  private reconstructTemplateLiteral(node: t.TemplateLiteral): {
    reconstructed: string;
    variables: DynamicVariable[];
  } {
    let result = '';
    const variables: DynamicVariable[] = [];

    for (let i = 0; i < node.quasis.length; i++) {
      result += node.quasis[i].value.raw;

      if (i < node.expressions.length) {
        const expr = node.expressions[i];
        if (t.isExpression(expr)) {
          const variable = this.extractDynamicVariable(expr);
          result += variable.placeholder;
          variables.push(variable);
        } else {
          result += '${...}';
        }
      }
    }

    return { reconstructed: result, variables };
  }

  /**
   * Extract dynamic variable information from an expression
   */
  private extractDynamicVariable(expr: t.Expression): DynamicVariable {
    // Handle simple identifiers: ${user}
    if (t.isIdentifier(expr)) {
      return {
        placeholder: `\${${expr.name}}`,
        type: 'variable',
        variablePath: expr.name,
        astNode: 'Identifier',
      };
    }

    // Handle member expressions: ${user.name}, ${wine.producer}
    if (t.isMemberExpression(expr)) {
      const path = this.getMemberExpressionPath(expr);
      return {
        placeholder: `\${${path}}`,
        type: 'member_expression',
        variablePath: path,
        astNode: 'MemberExpression',
      };
    }

    // Handle function calls: ${getCurrentDate()}, ${new Date().toLocaleDateString(...)}
    if (t.isCallExpression(expr)) {
      const code = this.extractCallExpressionCode(expr);
      return {
        placeholder: `\${${code}}`,
        type: 'function_call',
        code,
        astNode: 'CallExpression',
      };
    }

    // Handle new expressions: ${new Date()}
    if (t.isNewExpression(expr)) {
      const code = this.extractNewExpressionCode(expr);
      return {
        placeholder: `\${${code}}`,
        type: 'expression',
        code,
        astNode: 'NewExpression',
      };
    }

    // Handle template literals (nested): ${`...${x}...`}
    if (t.isTemplateLiteral(expr)) {
      return {
        placeholder: '${...}',
        type: 'expression',
        code: 'template',
        astNode: 'TemplateLiteral',
      };
    }

    // Default fallback for complex expressions
    return {
      placeholder: '${...}',
      type: 'expression',
      astNode: expr.type,
    };
  }

  /**
   * Get the full path of a member expression (e.g., "user.profile.name")
   */
  private getMemberExpressionPath(expr: t.MemberExpression): string {
    const parts: string[] = [];

    let current: t.Expression | t.Super = expr;
    while (t.isMemberExpression(current)) {
      if (t.isIdentifier(current.property)) {
        parts.unshift(current.property.name);
      } else if (t.isStringLiteral(current.property)) {
        parts.unshift(current.property.value);
      }
      current = current.object;
    }

    if (t.isIdentifier(current)) {
      parts.unshift(current.name);
    }

    return parts.join('.');
  }

  /**
   * Extract readable code from a call expression
   */
  private extractCallExpressionCode(expr: t.CallExpression): string {
    if (t.isIdentifier(expr.callee)) {
      return `${expr.callee.name}()`;
    } else if (t.isMemberExpression(expr.callee)) {
      const path = this.getMemberExpressionPath(expr.callee);
      return `${path}()`;
    }
    return 'function()';
  }

  /**
   * Extract readable code from a new expression
   */
  private extractNewExpressionCode(expr: t.NewExpression): string {
    if (t.isIdentifier(expr.callee)) {
      return `new ${expr.callee.name}()`;
    }
    return 'new Object()';
  }

  /**
   * Phase 1: Discover all tools
   */
  private async discoverTools(): Promise<void> {
    this.log('\n🔨 Scanning for tools...', 'step');

    const files = await this.findSourceFiles();
    let toolCount = 0;

    for (const file of files) {
      const relativePath = path.relative(this.rootDir, file);
      const content = await fs.readFile(file, 'utf-8');
      const tools = await this.extractToolsFromFile(file, content);

      if (tools.length > 0) {
        this.log(`  ${relativePath}: Found ${tools.length} tool(s)`, 'detail');
        this.tools.push(...tools);
        toolCount += tools.length;
      }
    }

    this.log(`✓ Discovered ${toolCount} total tools`, 'success');
  }

  /**
   * Extract tools from a file (similar to existing scanner logic)
   */
  private async extractToolsFromFile(filePath: string, content: string): Promise<ToolMetadata[]> {
    const tools: ToolMetadata[] = [];
    const ext = path.extname(filePath);

    try {
      let ast;
      if (ext === '.ts' || ext === '.tsx') {
        ast = parse(content, {
          sourceType: 'module',
          plugins: ['typescript', 'jsx', ['optionalChainingAssign', { version: '2023-07' }]],
        });
      } else if (ext === '.js' || ext === '.jsx') {
        ast = parse(content, {
          sourceType: 'module',
          plugins: ['jsx'],
        });
      } else {
        return tools;
      }

      // STRICT list of acceptable tool array names (whitelist)
      const TOOL_EXPORT_NAMES = new Set([
        'WINE_FUNCTIONS',
        'AI_WINE_FUNCTIONS',
        'AI_FUNCTIONS',
        'TOOLS',
        'LLM_TOOLS',
        'FUNCTIONS',
        'functions',  // lowercase for backwards compatibility
      ]);

      traverse(ast, {
        // Look for variable declarations with whitelisted names
        VariableDeclarator: (astPath: any) => {
          const node = astPath.node;
          if (node.id.type !== 'Identifier') return;

          const varName = node.id.name;

          // Check if this variable name is in the whitelist
          if (TOOL_EXPORT_NAMES.has(varName) && node.init?.type === 'ArrayExpression') {
            // Extract individual tools from the array
            for (const element of node.init.elements) {
              if (element?.type === 'ObjectExpression') {
                const tool = this.extractToolFromObject(element, filePath, varName);
                if (tool) {
                  tools.push(tool);
                }
              }
            }
          }
        },
      });
    } catch (error) {
      this.log(`    ⚠ Could not parse file for tools: ${error}`, 'warn');
    }

    return tools;
  }

  /**
   * Extract a tool definition from an object literal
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
          parametersSchema = this.convertNodeToPlainObject(prop.value);
        }
      }
    }

    if (toolName) {
      return {
        name: toolName,
        path: filePath,
        description: toolDescription || `Tool from ${exportContext}`,
        schema: parametersSchema,
      };
    }

    return null;
  }

  /**
   * Convert AST node to plain JavaScript object
   */
  private convertNodeToPlainObject(node: any): any {
    if (!node) return undefined;

    if (node.type === 'StringLiteral') return node.value;
    if (node.type === 'NumericLiteral') return node.value;
    if (node.type === 'BooleanLiteral') return node.value;
    if (node.type === 'NullLiteral') return null;

    if (node.type === 'ObjectExpression') {
      const obj: any = {};
      for (const prop of node.properties) {
        if (prop.type === 'ObjectProperty') {
          let key: string;
          if (prop.key.type === 'Identifier') {
            key = prop.key.name;
          } else if (prop.key.type === 'StringLiteral') {
            key = prop.key.value;
          } else {
            continue;
          }
          obj[key] = this.convertNodeToPlainObject(prop.value);
        }
      }
      return obj;
    }

    if (node.type === 'ArrayExpression') {
      return node.elements.map((el: any) => this.convertNodeToPlainObject(el));
    }

    return undefined;
  }

  /**
   * Phase 1: Discover context builders
   */
  private async discoverContextBuilders(): Promise<void> {
    this.log('\n🏗️  Scanning for context builders...', 'step');

    const files = await this.findSourceFiles();
    let builderCount = 0;

    for (const file of files) {
      const relativePath = path.relative(this.rootDir, file);
      const content = await fs.readFile(file, 'utf-8');
      const builders = await this.extractContextBuildersFromFile(file, content);

      if (builders.length > 0) {
        this.log(`  ${relativePath}: Found ${builders.length} context builder(s)`, 'detail');
        this.contextBuilders.push(...builders);
        builderCount += builders.length;
      }
    }

    this.log(`✓ Discovered ${builderCount} context builders`, 'success');
  }

  /**
   * Extract context builders from file
   */
  private async extractContextBuildersFromFile(filePath: string, content: string): Promise<ContextBuilderMetadata[]> {
    const builders: ContextBuilderMetadata[] = [];
    const ext = path.extname(filePath);

    try {
      let ast;
      if (ext === '.ts' || ext === '.tsx') {
        ast = parse(content, {
          sourceType: 'module',
          plugins: ['typescript', 'jsx', ['optionalChainingAssign', { version: '2023-07' }]],
        });
      } else if (ext === '.js' || ext === '.jsx') {
        ast = parse(content, {
          sourceType: 'module',
          plugins: ['jsx'],
        });
      } else {
        return builders;
      }

      // Track classes that look like context builders
      const contextBuilderClasses = new Map<string, {
        className: string;
        methods: any[];
        dataDependencies: Set<string>;
      }>();

      traverse(ast, {
        ClassDeclaration: (path: any) => {
          const className = path.node.id?.name;
          if (!className) return;

          // Check if class name suggests context building
          if (this.isContextBuilderClass(className)) {
            const methods: any[] = [];
            const dataDeps = new Set<string>();

            // Analyze methods
            path.node.body.body.forEach((member: any) => {
              if (t.isClassMethod(member) && t.isIdentifier(member.key)) {
                const methodName = member.key.name;
                const methodInfo = this.analyzeContextMethod(member, content);

                if (methodInfo) {
                  methods.push({
                    name: methodName,
                    type: methodInfo.type,
                    dataReferences: methodInfo.dataReferences,
                    returnType: methodInfo.returnType,
                  });

                  // Aggregate data dependencies
                  methodInfo.dataReferences.forEach(ref => dataDeps.add(ref));
                }
              }
            });

            if (methods.length > 0) {
              contextBuilderClasses.set(className, {
                className,
                methods,
                dataDependencies: dataDeps,
              });
            }
          }
        },

        // Also look for standalone context builder functions
        FunctionDeclaration: (path: any) => {
          const functionName = path.node.id?.name;
          if (!functionName) return;

          if (this.isContextBuilderFunction(functionName)) {
            const methodInfo = this.analyzeContextMethod(path.node, content);

            if (methodInfo) {
              builders.push({
                path: filePath,
                methods: [{
                  name: functionName,
                  type: methodInfo.type,
                  dataReferences: methodInfo.dataReferences,
                  returnType: methodInfo.returnType,
                }],
                dataDependencies: methodInfo.dataReferences,
                outputStructure: methodInfo.outputStructure,
              });
            }
          }
        },
      });

      // Convert class-based builders to metadata
      contextBuilderClasses.forEach((builder) => {
        const outputStructure = this.inferOutputStructure(builder.methods);

        builders.push({
          path: filePath,
          className: builder.className,
          methods: builder.methods,
          dataDependencies: Array.from(builder.dataDependencies),
          outputStructure,
        });
      });

    } catch (error) {
      this.log(`    ⚠ Could not parse context builder from file: ${error}`, 'warn');
    }

    return builders;
  }

  /**
   * Check if class name suggests context building
   */
  private isContextBuilderClass(name: string): boolean {
    const patterns = [
      /Context.*Builder/i,
      /Builder.*Context/i,
      /.*ContextBuilder/i,
      /.*Aggregator/i,
      /.*ContextProvider/i,
      /.*DataBuilder/i,
    ];

    return patterns.some(p => p.test(name));
  }

  /**
   * Check if function name suggests context building
   */
  private isContextBuilderFunction(name: string): boolean {
    const patterns = [
      /build.*Context/i,
      /fetch.*Context/i,
      /get.*Context/i,
      /aggregate.*(?:Data|Context)/i,
      /construct.*Context/i,
      /prepare.*Context/i,
    ];

    return patterns.some(p => p.test(name));
  }

  /**
   * Analyze a method to determine if it builds context and what data it uses
   */
  private analyzeContextMethod(node: any, sourceCode: string): {
    type: 'context_builder' | 'data_fetcher' | 'formatter';
    dataReferences: string[];
    returnType?: string;
    outputStructure?: { type: 'narrative' | 'structured' | 'cache-optimized' | 'mixed'; fields?: string[] };
  } | null {
    const methodName = node.key?.name || node.id?.name;
    if (!methodName) return null;

    const dataRefs = new Set<string>();
    let methodType: 'context_builder' | 'data_fetcher' | 'formatter' = 'context_builder';
    let returnType: string | undefined;
    let outputType: 'narrative' | 'structured' | 'cache-optimized' | 'mixed' | undefined;

    // Determine method type based on name
    if (/fetch|get|load|query/i.test(methodName)) {
      methodType = 'data_fetcher';
    } else if (/format|serialize|transform|convert/i.test(methodName)) {
      methodType = 'formatter';
    } else if (/build|construct|create|aggregate/i.test(methodName)) {
      methodType = 'context_builder';
    }

    // Detect output structure type from method name
    if (/cache.*optimiz/i.test(methodName)) {
      outputType = 'cache-optimized';
    } else if (/narrative/i.test(methodName)) {
      outputType = 'narrative';
    } else if (/structured|json|object/i.test(methodName)) {
      outputType = 'structured';
    }

    // Extract data references from method body using code analysis
    const methodStart = node.start || 0;
    const methodEnd = node.end || sourceCode.length;
    const methodCode = sourceCode.slice(methodStart, methodEnd);

    // Look for fixture patterns: this.fixtures.X, fixtures.X
    const fixturePattern = /(?:this\.)?fixtures\.(\w+)/g;
    let match;
    while ((match = fixturePattern.exec(methodCode)) !== null) {
      dataRefs.add(match[1]);
    }

    // Look for common data entity patterns
    const dataEntities = [
      'user', 'profile', 'cellar', 'wines', 'consumptions',
      'taste', 'tasteProfile', 'preferences', 'history',
      'context', 'session', 'conversation', 'messages'
    ];

    dataEntities.forEach(entity => {
      // Look for patterns like: const user =, user:, user.,  etc.
      const entityPattern = new RegExp(`\\b${entity}\\b(?:[.:=\\s])`, 'g');
      if (entityPattern.test(methodCode)) {
        dataRefs.add(entity);
      }
    });

    // Only return if we found meaningful data references
    if (dataRefs.size === 0 && methodType !== 'context_builder') {
      return null;
    }

    return {
      type: methodType,
      dataReferences: Array.from(dataRefs),
      returnType,
      outputStructure: outputType ? { type: outputType } : undefined,
    };
  }

  /**
   * Infer output structure from methods
   */
  private inferOutputStructure(methods: any[]): {
    type: 'narrative' | 'structured' | 'cache-optimized' | 'mixed';
    fields?: string[];
  } | undefined {
    const types = new Set<string>();
    const fields = new Set<string>();

    methods.forEach(method => {
      if (method.type === 'context_builder' && /narrative/i.test(method.name)) {
        types.add('narrative');
      } else if (method.type === 'context_builder' && /cache.*optimiz/i.test(method.name)) {
        types.add('cache-optimized');
      } else if (method.type === 'formatter' || /structured|json/i.test(method.name)) {
        types.add('structured');
      }

      method.dataReferences.forEach((ref: string) => fields.add(ref));
    });

    if (types.size === 0) return undefined;

    const type = types.size > 1 ? 'mixed' :
                 types.has('cache-optimized') ? 'cache-optimized' :
                 types.has('narrative') ? 'narrative' : 'structured';

    return {
      type,
      fields: Array.from(fields),
    };
  }

  /**
   * Interactive prompt selection - let user choose which prompts to include
   */
  private async interactivePromptSelection(): Promise<void> {
    this.log('📋 Select which prompts to include in your evaluation suite...', 'step');
    this.log('  Use ↑↓ to navigate, space to select/deselect, enter to confirm', 'info');
    this.log('', 'info');

    // Build choices array with prompt details
    const choices = this.prompts.map((prompt, index) => {
      const exportName = prompt.contextHints?.exportName || prompt.contextHints?.variableName || 'unknown';
      const fileName = path.basename(prompt.path);
      const preview = prompt.content ? prompt.content.substring(0, 100).replace(/\n/g, ' ') : 'No content';

      return {
        title: `${exportName} (${fileName})`,
        description: preview + (prompt.content && prompt.content.length > 100 ? '...' : ''),
        value: index,
        selected: true, // All selected by default
      };
    });

    try {
      const response = await prompts({
        type: 'multiselect',
        name: 'selectedIndexes',
        message: 'Select prompts to include:',
        choices,
        hint: '- Space to select. Return to submit',
        instructions: false,
      });

      // If user cancelled (Ctrl+C), keep all prompts
      if (response.selectedIndexes === undefined) {
        this.log('  ⚠ Selection cancelled - including all prompts', 'warn');
        return;
      }

      // Filter prompts based on selection
      const selectedSet = new Set(response.selectedIndexes);
      const originalCount = this.prompts.length;
      this.prompts = this.prompts.filter((_, index) => selectedSet.has(index));

      this.log(`\n  ✓ Selected ${this.prompts.length} of ${originalCount} prompts`, 'success');

      if (this.prompts.length === 0) {
        this.log('  ⚠ No prompts selected - scan will complete with no scenarios', 'warn');
      }
    } catch (error) {
      // If prompts fails (e.g., non-interactive terminal), keep all prompts
      this.log('  ⚠ Interactive selection not available - including all prompts', 'warn');
    }
  }

  /**
   * Filter prompts and tools to only AI-related features using AI analysis
   */
  private async filterAIRelatedItems(): Promise<void> {
    this.log('🧠 Using AI to identify AI-related prompts and tools...', 'step');

    const originalPromptCount = this.prompts.length;
    const originalToolCount = this.tools.length;

    // Build summary of all prompts
    const promptSummary = this.prompts.map((p, idx) => {
      const exportName = p.contextHints?.exportName || p.contextHints?.variableName || 'unknown';
      const preview = p.content ? p.content.substring(0, 200) : 'No content';
      return `${idx + 1}. ${exportName} (${p.path.split('/').pop()}) - "${preview}..."`;
    }).join('\n');

    // Build summary of all tools
    const toolSummary = this.tools.map((t, idx) => {
      const desc = t.description || 'No description';
      return `${idx + 1}. ${t.name}: ${desc}`;
    }).join('\n');

    try {
      const message = await this.client.messages.create({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 2048,
        messages: [{
          role: 'user',
          content: `You are an expert at identifying LLM system prompts in codebases. Your task is to filter a list of strings to ONLY include actual LLM system prompts.

An LLM system prompt is:
- A string that defines the AI assistant's role, personality, behavior, or instructions
- Text that would be passed as the "system" message in an OpenAI/Anthropic API call
- Multi-sentence instructions that tell an AI how to behave or respond
- Context or guidelines that shape an AI's responses

Common characteristics of REAL LLM prompts:
- Usually 500+ characters (though some can be shorter)
- Written in instructional tone ("You are...", "Your task is...", "Always...")
- Contains behavioral guidelines or personality definition
- May reference "user", "assistant", "conversation", "response"
- Often includes examples or formatting instructions
- Typically starts with role definition like "You are a helpful..."

PROMPTS TO **EXCLUDE** (these are NOT LLM prompts):
- SQL queries (SELECT, INSERT, UPDATE, DELETE, CREATE TABLE)
- Database migration scripts
- GraphQL queries
- Error messages and validation text ("User not found", "Invalid email")
- Email templates and notification text
- Toast/alert messages
- Log messages and debugging strings
- Form labels and UI text
- API error responses
- Configuration strings
- Test data and fixtures
- Short template strings (< 300 chars unless clearly AI instructions)
- Context builder code (unless it's a prompt itself)
- Regular function descriptions or JSDoc comments

PROMPTS FOUND:
${promptSummary}

TOOLS FOUND:
${toolSummary}

For TOOLS: Only include if they're clearly designed for LLM function calling (have proper schemas, are exposed to AI agents).

Return ONLY a JSON object with two arrays:
{
  "promptIndexes": [1, 2, 5],  // 1-based indexes of ACTUAL LLM prompts ONLY
  "toolIndexes": [1, 3, 4]      // 1-based indexes of LLM-callable tools
}

Be STRICT and SELECTIVE. When in doubt, EXCLUDE it. Only include items you're confident are actual LLM prompts or function-calling tools.`
        }]
      });

      const content = message.content[0];
      if (content.type === 'text') {
        // Extract JSON from response (handle cases where Claude adds commentary)
        const text = content.text.trim();
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (!jsonMatch) {
          throw new Error('No JSON found in response');
        }

        const result = JSON.parse(jsonMatch[0]);

        // Filter prompts based on AI analysis
        const aiPromptIndexes = new Set(result.promptIndexes || []);
        const filteredPrompts = this.prompts.filter((_, idx) => aiPromptIndexes.has(idx + 1));

        // Filter tools based on AI analysis
        const aiToolIndexes = new Set(result.toolIndexes || []);
        const filteredTools = this.tools.filter((_, idx) => aiToolIndexes.has(idx + 1));

        // Only apply filters if we got reasonable results
        if (filteredPrompts.length > 0 && filteredTools.length > 0) {
          this.prompts = filteredPrompts;
          this.tools = filteredTools;
          this.log(`  ✓ Filtered to ${this.prompts.length} AI prompts (from ${originalPromptCount})`, 'success');
          this.log(`  ✓ Filtered to ${this.tools.length} AI tools (from ${originalToolCount})`, 'success');
        } else {
          this.log(`  ⚠ AI filtering produced empty results, keeping all items`, 'warn');
        }
      }
    } catch (error) {
      this.log(`  ⚠ AI filtering failed, keeping all items: ${error}`, 'warn');
    }
  }

  /**
   * Map which tools are available to which prompts
   */
  private async mapPromptToolConnections(): Promise<void> {
    this.log('\n🔗 Mapping prompt-tool connections...', 'step');

    // Get unique tool names (deduplicate)
    const uniqueTools = new Map<string, ToolMetadata>();
    for (const tool of this.tools) {
      if (!uniqueTools.has(tool.name)) {
        uniqueTools.set(tool.name, tool);
      }
    }
    const uniqueToolNames = Array.from(uniqueTools.keys());

    // Filter prompts to only AI prompts (exclude SQL queries, etc.)
    const aiPrompts = this.prompts.filter(p => {
      const exportName = p.contextHints?.exportName || p.contextHints?.variableName || '';
      const charCount = p.charCount || 0;

      // Keep known AI prompts
      if (['MAIN_CHAT', 'MINI_CHAT', 'ONBOARDING', 'CONSUMPTION', 'THINKING_MESSAGES'].includes(exportName)) {
        return true;
      }
      // Filter out SQL queries and other non-AI strings
      if (exportName === 'sql' || p.content.startsWith('SELECT') || p.content.startsWith('INSERT')) {
        return false;
      }
      // Keep long prompts that look like AI prompts (>1000 chars)
      if (charCount > 1000 && p.type !== 'function') {
        return true;
      }
      // Keep prompts that mention AI, assistant, or tools
      if (p.content.match(/\b(assistant|AI|tool|function)\b/i) && charCount > 300) {
        return true;
      }
      return false;
    });

    this.log(`  Filtered to ${aiPrompts.length} AI prompts (from ${this.prompts.length} total)`, 'info');

    // Strategy 1: Map tools defined in the same file as prompts
    for (const prompt of aiPrompts) {
      const exportName = prompt.contextHints?.exportName || prompt.contextHints?.variableName;

      // Use AI to intelligently determine which tools are exposed to this prompt
      const promptTools = await this.analyzePromptToolMapping(prompt, exportName);

      if (promptTools.length > 0) {
        const promptId = this.generatePromptId(prompt);
        this.promptToolMappings.push({
          promptId,
          promptPath: prompt.path,
          tools: promptTools,
        });

        // Immediately update the prompt with requiredTools
        prompt.requiredTools = promptTools;
        prompt.contextHints = {
          ...(prompt.contextHints || {}),
          detectedTools: [...promptTools],
        };

        // Ensure tool metadata exists for all referenced tools
        for (const toolName of promptTools) {
          this.ensureToolMetadata(toolName, prompt, exportName);
        }

        // Verify it was set
        this.log(`  ${promptId}: ${promptTools.length} tool(s) - requiredTools=${prompt.requiredTools?.length}`, 'detail');

        // Also verify the prompt in this.prompts has it
        const promptInArray = this.prompts.find(p => this.generatePromptId(p) === promptId);
        if (promptInArray) {
          promptInArray.requiredTools = promptTools;
          promptInArray.contextHints = {
            ...(promptInArray.contextHints || {}),
            detectedTools: [...promptTools],
          };
          for (const toolName of promptTools) {
            this.ensureToolMetadata(toolName, promptInArray, exportName);
          }
          this.log(`  Verification: prompt in this.prompts has requiredTools=${promptInArray.requiredTools?.length}`, 'detail');
        } else {
          this.log(`  WARNING: Could not find prompt ${promptId} in this.prompts!`, 'warn');
        }
      }
    }

    // Strategy 2: If we found NO mappings, create a default mapping with all tools
    // This ensures we generate scenarios even if tools/prompts are in separate files
    if (this.promptToolMappings.length === 0 && this.prompts.length > 0 && this.tools.length > 0) {
      this.log('  No explicit prompt-tool connections found. Creating default mapping...', 'detail');

      // Group prompts by file
      const promptsByFile = new Map<string, PromptMetadata[]>();
      for (const prompt of this.prompts) {
        if (!promptsByFile.has(prompt.path)) {
          promptsByFile.set(prompt.path, []);
        }
        promptsByFile.get(prompt.path)!.push(prompt);
      }

      // Create one mapping per prompt file with all tools
      for (const [filePath, prompts] of promptsByFile) {
        const representativePrompt = prompts[0]; // Use first prompt from file
        const promptId = this.generatePromptId(representativePrompt);

        this.promptToolMappings.push({
          promptId,
          promptPath: filePath,
          tools: uniqueToolNames,
        });

        // Also update the prompt with requiredTools
        representativePrompt.requiredTools = uniqueToolNames;
        representativePrompt.contextHints = {
          ...(representativePrompt.contextHints || {}),
          detectedTools: [...uniqueToolNames],
        };

        for (const toolName of uniqueToolNames) {
          this.ensureToolMetadata(toolName, representativePrompt, representativePrompt.contextHints?.exportName);
        }

        this.log(`  ${promptId} (${path.basename(filePath)}): ${uniqueToolNames.length} tool(s)`, 'detail');
      }
    }

    // Final safety net: make sure every required tool has metadata
    for (const prompt of this.prompts) {
      const required = prompt.requiredTools || [];
      const exportName = prompt.contextHints?.exportName || prompt.contextHints?.variableName;
      for (const toolName of required) {
        this.ensureToolMetadata(toolName, prompt, exportName);
      }
    }

    // Ensure every tool referenced in mappings is represented
    const missingToolNames = new Set<string>();
    for (const mapping of this.promptToolMappings) {
      for (const toolName of mapping.tools) {
        if (!this.tools.some(tool => tool.name === toolName)) {
          missingToolNames.add(toolName);
        }
      }
    }

    if (missingToolNames.size > 0) {
      this.log(`  ⚠ Adding stub metadata for ${missingToolNames.size} missing tool(s) from mappings`, 'warn');
      for (const toolName of missingToolNames) {
        this.ensureToolMetadata(toolName, this.prompts[0], undefined);
      }
    }

    this.log(`  Tools after mapping: ${this.tools.map(t => t.name).join(', ')}`, 'detail');

    this.log(`✓ Mapped ${this.promptToolMappings.length} prompt-tool connection(s)`, 'success');
  }

  /**
   * Detect tool references in prompt content
   */
  private detectToolReferences(content: string): string[] {
    const tools = new Set<string>();

    // ONLY match exact function names (camelCase/PascalCase), not common words
    // This prevents false positives like matching random words
    for (const tool of this.tools) {
      // Skip if tool name is too short or is a common word
      if (tool.name.length < 4) continue;

      // Skip common words that might match
      const commonWords = ['call', 'the', 'in', 'for', 'it', 'when', 'and', 'or', 'not', 'calls', 'name', 'names', 'response', 'a', 'yet'];
      if (commonWords.includes(tool.name.toLowerCase())) continue;

      // Only match if it looks like a function name (has camelCase or contains uppercase)
      const looksLikeFunctionName = /[A-Z]/.test(tool.name) || tool.name.includes('_');
      if (!looksLikeFunctionName) continue;

      // Check for exact tool name mentions with word boundaries
      // Must be the EXACT camelCase/snake_case function name
      const toolNamePattern = new RegExp(`\\b${tool.name}\\b`);
      if (toolNamePattern.test(content)) {
        tools.add(tool.name);
      }
    }

    return Array.from(tools);
  }

  /**
   * Extract tools from "Available Functions:" section in prompts
   * Parses sections like:
   * ## Available Functions
   * - **consumeExternalWine**: Record a wine...
   * - **updateConsumption**: Update an existing...
   */
  /**
   * Use AI to intelligently determine which tools are exposed to a prompt
   */
  private async analyzePromptToolMapping(prompt: PromptMetadata, exportName?: string): Promise<string[]> {
    this.log(`  Analyzing tool mapping for ${exportName || 'prompt'}...`, 'detail');

    // Build a list of all available tools with descriptions
    const toolList = this.tools.map(t => `- ${t.name}: ${t.description || 'No description'}`).join('\n');

    // Use ONLY AI to analyze which tools are mentioned in the prompt
    try {
      const message = await this.client.messages.create({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 2048,
        messages: [{
          role: 'user',
          content: `You are analyzing an AI system prompt to determine which function tools are available to it.

PROMPT CONTENT:
${prompt.content}

AVAILABLE TOOLS IN CODEBASE:
${toolList}

Your task: Carefully read the prompt and identify ALL tools that are mentioned or made available. Look for:
1. Explicit lists like "Available Functions:", "You have access to:", "Tools:", etc.
2. Tool names mentioned anywhere in the prompt (e.g., consumeWine, updateConsumption, searchWines)
3. Function descriptions that match tool descriptions
4. Be thorough - include ALL tools mentioned, not just a sample

IMPORTANT:
- Include every tool that appears in the prompt, whether in a list or mentioned in instructions
- Use exact tool names from the AVAILABLE TOOLS list
- If a tool is mentioned multiple times, only include it once
- If you see phrases like "available functions include" or "you can call", extract ALL the function names from that section

Return ONLY a JSON array of tool names. Example: ["consumeExternalWine", "updateConsumption", "searchWines"]

If no tools are mentioned, return: []`
        }]
      });

      const content = message.content[0];
      if (content.type === 'text') {
        // Extract JSON from response
        const text = content.text.trim();
        const jsonMatch = text.match(/\[[\s\S]*\]/);
        if (!jsonMatch) {
          this.log(`  ⚠ No JSON array found in AI response for ${exportName}`, 'warn');
          return [];
        }

        const toolNames = JSON.parse(jsonMatch[0]);
        this.log(`  ${exportName || 'prompt'}: AI identified ${toolNames.length} tools`, 'detail');
        return toolNames;
      }
    } catch (error) {
      this.log(`  ⚠ AI analysis failed for ${exportName}: ${error}`, 'warn');
      return [];
    }

    return [];
  }

  /**
   * Fallback heuristic-based tool mapping when AI analysis fails
   */
  private fallbackToolMapping(prompt: PromptMetadata): string[] {
    const promptTools = new Set<string>();

    // Strategy 1: Extract from "Available Functions:" section
    if (prompt.content.includes('Available Functions')) {
      const availableFunctionsTools = this.extractAvailableFunctions(prompt.content);
      if (availableFunctionsTools.length > 0) {
        return availableFunctionsTools;
      }
    }

    // Strategy 2: Tools explicitly referenced by exact name
    const referencedTools = this.detectToolReferences(prompt.content);
    referencedTools.forEach(t => promptTools.add(t));

    // Strategy 3: Tools in same file (co-located)
    const toolsInSameFile = this.tools.filter(t => t.path === prompt.path);
    toolsInSameFile.forEach(t => promptTools.add(t.name));

    return Array.from(promptTools);
  }

  private extractAvailableFunctions(content: string): string[] {
    const tools = new Set<string>();

    // Find the "Available Functions" section
    const functionsMatch = content.match(/##?\s*Available Functions[:\s]*\n([\s\S]*?)(?:\n##|$)/i);
    if (!functionsMatch) return Array.from(tools);

    const functionsSection = functionsMatch[1];

    // Extract tool names from markdown list items
    // Matches patterns like: - **consumeExternalWine**: or - consumeExternalWine -
    const toolMatches = functionsSection.matchAll(/[-*]\s+\*?\*?(\w+)\*?\*?[:\s-]/g);

    for (const match of toolMatches) {
      const toolName = match[1];
      // Verify this is actually a known tool
      if (this.tools.some(t => t.name === toolName)) {
        tools.add(toolName);
      }
    }

    return Array.from(tools);
  }

  /**
   * Find tools defined in the same module/directory as a prompt
   */
  private findToolsInSameModule(promptPath: string): string[] {
    const promptDir = path.dirname(promptPath);
    const toolsInSameDir = this.tools.filter(t => {
      const toolDir = path.dirname(t.path);
      return toolDir === promptDir;
    });

    return toolsInSameDir.map(t => t.name);
  }

  /**
   * Generate a unique ID for a prompt
   */
  private generatePromptId(prompt: PromptMetadata): string {
    const fileName = path.basename(prompt.path, path.extname(prompt.path));
    const exportName = prompt.contextHints?.exportName || prompt.contextHints?.variableName;

    if (exportName) {
      return `${fileName}__${exportName}`;
    }

    // Generate ID from content preview
    const preview = prompt.content
      .substring(0, 50)
      .replace(/[^a-zA-Z0-9]/g, '_')
      .replace(/_+/g, '_')
      .toLowerCase();

    return `${fileName}__${preview}`;
  }

  /**
   * Phase 2: Generate fixtures using LLM
   */
  private async generateFixtures(): Promise<Record<string, any>> {
    this.log('🤖 Generating realistic fixtures...', 'step');

    // For now, use domain-based fixture generation
    // In the future, this could use Claude to generate fixtures based on context builders
    const fixtures: Record<string, any> = {};

    // Detect domain from tools
    const domain = this.detectDomain();

    switch (domain) {
      case 'wine':
        this.log('  Detected wine domain, generating wine fixtures...', 'detail');
        fixtures['cellar'] = this.generateWineCellar();
        fixtures['user'] = this.generateWineUser();
        fixtures['consumptions'] = this.generateWineConsumptions();
        fixtures['acquisitions'] = this.generateWineAcquisitions();
        break;
      default:
        this.log('  Generating generic fixtures...', 'detail');
        fixtures['generic'] = { message: 'Generic fixtures for testing' };
    }

    // Save fixtures to disk
    // Save both formats: fixtures.json (for backwards compat) AND fixtures/ directory (for wizard)
    const fixturesJsonPath = path.join(this.outputDir, 'fixtures.json');
    const fixturesDir = path.join(this.outputDir, 'fixtures');

    await fs.mkdir(this.outputDir, { recursive: true });
    await fs.mkdir(fixturesDir, { recursive: true });

    // Save consolidated fixtures.json
    await fs.writeFile(fixturesJsonPath, JSON.stringify(fixtures, null, 2));

    // Save individual fixture files in fixtures/ directory for wizard
    for (const [name, data] of Object.entries(fixtures)) {
      const fixturePath = path.join(fixturesDir, `${name}.json`);
      await fs.writeFile(fixturePath, JSON.stringify(data, null, 2));
    }

    this.log(`  Saved fixtures to fixtures.json and fixtures/ directory`, 'detail');

    this.log(`✓ Generated ${Object.keys(fixtures).length} fixture collection(s)`, 'success');
    return fixtures;
  }

  /**
   * Detect the domain/type of application from tool names
   */
  private detectDomain(): string {
    const toolNames = this.tools.map(t => t.name.toLowerCase()).join(' ');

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
        },
        {
          id: 3,
          producer: "Château d'Esclans",
          wine_name: 'Whispering Angel',
          vintage: 2022,
          type: 'Rosé',
          region: 'Provence',
          country: 'France',
          quantity: 4,
          price: 25,
          msrp: 28,
        },
      ],
      summary: {
        total_wines: 3,
        total_bottles: 9,
        total_value: 1275,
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
      },
      taste_profile: {
        sweetness: 2,
        acidity: 7,
        tannin: 8,
        body: 7,
      },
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
          consumed_date: '2024-12-25',
          rating: 5,
          tasting_notes: 'Exceptional. Rich, velvety, with notes of blackcurrant and cedar.',
        },
        {
          id: 'c002',
          wine_id: 2,
          wine_name: '2020 Caymus Cabernet Sauvignon',
          quantity: 1,
          consumed_date: '2025-01-15',
          rating: 4.5,
          tasting_notes: 'Bold and fruit-forward. Dark cherry, vanilla, smooth finish.',
        },
      ],
      stats: {
        total_consumed: 42,
        avg_rating: 4.3,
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
          purchase_date: '2024-11-20',
          source: 'Total Wine & More',
        },
      ],
    };
  }

  /**
   * Phase 3: Generate scenarios for each prompt-tool combination
   */
  private async generateScenarios(fixtures: Record<string, any>): Promise<number> {
    this.log('📝 Generating seed scenarios...', 'step');

    const allScenarios: any[] = [];
    const fixturesPath = path.join(this.outputDir, 'fixtures.json');

    // Check if we have an API key
    if (!this.client.apiKey) {
      this.log('  ⚠ No ANTHROPIC_API_KEY found - skipping LLM-based scenario generation', 'warn');
      this.log('  💡 Set ANTHROPIC_API_KEY environment variable to generate scenarios', 'info');
      await this.saveScenarios(allScenarios);
      return 0;
    }

    this.log(`  ✓ API key found`, 'success');
    this.log(`  Found ${this.promptToolMappings.length} prompt-tool mapping(s)`, 'info');
    const expectedScenarios = this.promptToolMappings.reduce((sum, m) => sum + m.tools.length * 2, 0);
    this.log(`  Expected to generate: ~${expectedScenarios} scenarios`, 'info');

    // Generate 2 scenarios for EVERY (prompt, tool) combination
    let totalScenarios = 0;
    let failedScenarios = 0;

    for (const mapping of this.promptToolMappings) {
      const prompt = this.prompts.find(p => this.generatePromptId(p) === mapping.promptId);
      if (!prompt) {
        this.log(`  ⚠ Could not find prompt for mapping: ${mapping.promptId}`, 'warn');
        continue;
      }

      this.log(`\n  Generating scenarios for prompt: ${mapping.promptId}`, 'detail');
      this.log(`    Tools to process: ${mapping.tools.length}`, 'detail');

      for (const toolName of mapping.tools) {
        const tool = this.tools.find(t => t.name === toolName);
        if (!tool) {
          this.log(`    ⚠ Tool not found: ${toolName}`, 'warn');
          continue;
        }

        this.log(`    Tool: ${toolName}...`, 'detail');

        // Check if prompt has content
        if (!prompt.content) {
          this.log(`      ⚠ Prompt has no content, skipping scenario generation`, 'warn');
          failedScenarios += 2;
          continue;
        }

        try {
          // Generate 2 scenarios using Claude: 1 basic + 1 edge case
          const scenarios = await this.generateScenariosWithClaude(
            prompt,
            tool,
            fixtures,
            fixturesPath,
            mapping.promptId
          );

          if (scenarios && scenarios.length > 0) {
            allScenarios.push(...scenarios);
            totalScenarios += scenarios.length;
            this.log(`      ✓ Generated ${scenarios.length} scenario(s)`, 'success');
          } else {
            failedScenarios++;
            this.log(`      ⚠ No scenarios generated`, 'warn');
          }
        } catch (error: any) {
          failedScenarios++;
          this.log(`      ⚠ Failed to generate scenarios: ${error.message || error}`, 'warn');
          if (error.status === 401) {
            this.log(`      🔑 API key authentication failed - check ANTHROPIC_API_KEY`, 'error');
          } else if (error.status === 429) {
            this.log(`      ⏱ Rate limit exceeded - waiting 5s before continuing...`, 'warn');
            await new Promise(resolve => setTimeout(resolve, 5000));
          }
        }
      }
    }

    // Save all scenarios to disk
    this.log(`\n  Saving ${allScenarios.length} scenarios to disk...`, 'info');
    await this.saveScenarios(allScenarios);

    this.log(`\n✓ Generated ${totalScenarios} total scenarios`, 'success');
    if (failedScenarios > 0) {
      this.log(`  ⚠ Failed to generate ${failedScenarios} scenario(s)`, 'warn');
    }

    return totalScenarios;
  }

  /**
   * Generate 2 scenarios using Claude: 1 basic, 1 edge case
   */
  private async generateScenariosWithClaude(
    prompt: PromptMetadata,
    tool: ToolMetadata,
    fixtures: Record<string, any>,
    fixturesPath: string,
    promptId: string
  ): Promise<any[]> {
    const systemPrompt = `You are an expert at creating realistic test scenarios for AI assistants.

Your task is to generate 2 diverse scenarios for testing an AI assistant that uses tools.

CRITICAL REQUIREMENTS:
1. Generate EXACTLY 2 scenarios
2. First scenario: BASIC use case (easy, straightforward)
3. Second scenario: EDGE CASE (complex, realistic, tests boundaries)
4. Make the user feel their product is PERFECTLY understood
5. User messages must be natural and realistic
6. Expectations must be specific and testable

SCENARIO VARIETY EXAMPLES:
- Basic: "Add 2015 Chateau Margaux to my cellar"
- Edge: "Add the 2015 Chateau Margaux Bordeaux to my cellar" (excessive info, should still work)

Output ONLY valid JSON with this EXACT structure:
{
  "scenarios": [
    {
      "description": "Brief description",
      "user_message": "Natural user request",
      "expected_arguments": { /* tool arguments */ },
      "expectation": "What assistant should do after calling tool"
    }
  ]
}`;

    const promptContext = prompt.content
      ? `${prompt.content.substring(0, 500)}${prompt.content.length > 500 ? '...' : ''}`
      : 'No prompt context available';

    const userPrompt = `Generate 2 test scenarios for this tool:

**Tool**: ${tool.name}
${tool.description ? `**Description**: ${tool.description}` : ''}
**Parameters**: ${JSON.stringify(tool.parameters || tool.schema, null, 2)}

**Prompt Context**:
${promptContext}

**Available Fixtures**:
${JSON.stringify(fixtures, null, 2).substring(0, 1000)}

Generate 2 diverse scenarios (1 basic, 1 edge case) that would use this tool.`;

    const response = await this.client.messages.create({
      model: 'claude-sonnet-4-5-20250929',
      max_tokens: 4000,
      temperature: 0.7,
      system: systemPrompt,
      messages: [
        {
          role: 'user',
          content: userPrompt,
        },
      ],
    });

    // Parse Claude's response
    const content = response.content[0];
    if (content.type !== 'text') {
      throw new Error('Unexpected response type from Claude');
    }

    const jsonMatch = content.text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('No JSON found in Claude response');
    }

    const parsed = JSON.parse(jsonMatch[0]);
    const generatedScenarios = parsed.scenarios || [];

    // Transform Claude's output into EvalDeck scenario format
    const scenarios = generatedScenarios.map((scenario: any, index: number) => {
      const scenarioType = index === 0 ? 'basic' : 'edge';
      const scenarioId = this.generateScenarioId(tool.name, scenarioType, index);

      // Calculate relative path from datasets directory to fixtures.json
      const datasetsDir = path.join(this.outputDir, 'datasets');
      const relativeFixturesPath = path.relative(datasetsDir, fixturesPath);

      return {
        id: scenarioId,
        suite: this.inferSuiteName(tool.name),
        description: scenario.description || `Test ${tool.name} - ${scenarioType} case`,
        metadata: {
          tags: this.generateTags(tool.name, scenarioType),
          fixturesPath: relativeFixturesPath, // Relative from scenarios/ directory
          promptId: promptId, // Pre-assigned prompt ID
          testModel: 'gpt-4o', // Default test model
          source_files: [tool.path, prompt.path],
        },
        turns: [
          {
            role: 'user',
            content: scenario.user_message,
          },
          {
            role: 'assistant_expected',
            actions: [
              {
                type: 'tool_call',
                tool: tool.name,
                arguments: scenario.expected_arguments || {},
              },
              {
                type: 'expectation',
                expectation: scenario.expectation || `Successfully use ${tool.name} and provide appropriate feedback`,
              },
            ],
          },
        ],
      };
    });

    return scenarios;
  }

  /**
   * Generate a unique scenario ID
   */
  private generateScenarioId(toolName: string, type: string, index: number): string {
    const toolSlug = toolName
      .replace(/([A-Z])/g, '_$1')
      .toLowerCase()
      .replace(/^_/, '');

    return `${toolSlug}_${type}_${String(index + 1).padStart(3, '0')}`;
  }

  /**
   * Infer suite name from tool name
   */
  private inferSuiteName(toolName: string): string {
    const name = toolName.toLowerCase();

    if (name.includes('wine') || name.includes('cellar') || name.includes('bottle')) {
      return 'wine-management';
    }
    if (name.includes('consume') || name.includes('drink') || name.includes('taste')) {
      return 'consumption';
    }
    if (name.includes('search') || name.includes('query') || name.includes('get') || name.includes('fetch')) {
      return 'query';
    }
    if (name.includes('add') || name.includes('create')) {
      return 'create';
    }
    if (name.includes('update') || name.includes('edit')) {
      return 'update';
    }

    return 'auto-generated';
  }

  /**
   * Generate tags for a scenario
   */
  private generateTags(toolName: string, scenarioType: string): string[] {
    const tags: string[] = [scenarioType, 'auto-generated'];

    const name = toolName.toLowerCase();

    if (name.includes('wine')) tags.push('wine');
    if (name.includes('cellar')) tags.push('cellar');
    if (name.includes('consume')) tags.push('consumption');
    if (name.includes('add') || name.includes('create')) tags.push('create');
    if (name.includes('update') || name.includes('edit')) tags.push('update');
    if (name.includes('search') || name.includes('query')) tags.push('query');

    return tags;
  }

  /**
   * Save scenarios to disk
   */
  private async saveScenarios(scenarios: any[]): Promise<void> {
    const datasetsDir = path.join(this.outputDir, 'datasets');
    await fs.mkdir(datasetsDir, { recursive: true });
    const fixturesJsonPath = path.join(this.outputDir, 'fixtures.json');

    // Group scenarios by suite
    const bySuite = new Map<string, any[]>();
    for (const scenario of scenarios) {
      const suite = scenario.suite || 'default';
      if (!bySuite.has(suite)) {
        bySuite.set(suite, []);
      }
      bySuite.get(suite)!.push(scenario);
    }

    // Save each scenario as individual file in suite subdirectory
    for (const [suite, suiteScenarios] of bySuite) {
      const suiteDir = path.join(datasetsDir, suite);
      await fs.mkdir(suiteDir, { recursive: true });

      for (const scenario of suiteScenarios) {
        if (scenario.metadata) {
          scenario.metadata.fixturesPath = path.relative(suiteDir, fixturesJsonPath);
        }
        const scenarioPath = path.join(suiteDir, `${scenario.id}.json`);
        await fs.writeFile(
          scenarioPath,
          JSON.stringify(scenario, null, 2)
        );
      }

      this.log(`  Saved ${suiteScenarios.length} scenarios to ${suite}/`, 'detail');
    }
  }

  /**
   * Phase 4: Validate setup
   * CRITICAL: Validates EVERYTHING during the scan
   */
  private async validateSetup(fixtures: Record<string, any>): Promise<void> {
    this.log('🧪 Validating setup...', 'step');

    const validationResults: Array<{ category: string; test: string; passed: boolean; error?: string; fix?: string }> = [];
    let criticalFailure = false;

    // ========================================================================
    // 1. FIXTURE VALIDATION
    // ========================================================================
    this.log('\n  1️⃣  FIXTURE VALIDATION', 'detail');

    try {
      // Test: Fixtures were generated
      this.log('    → Testing fixture generation...', 'detail');
      const fixtureKeys = Object.keys(fixtures);

      if (fixtureKeys.length === 0) {
        validationResults.push({
          category: 'Fixtures',
          test: 'Generate fixtures',
          passed: false,
          error: 'No fixtures generated',
          fix: `Check fixture generation logic in generateFixtures() method`
        });
        // Note: Not a critical failure - validation can continue
      } else {
        this.log(`      ✓ Generated ${fixtureKeys.length} fixture collection(s)`, 'success');
        validationResults.push({
          category: 'Fixtures',
          test: 'Generate fixtures',
          passed: true,
        });

        // Test: Fixtures match expected schemas
        this.log('    → Validating fixture schemas...', 'detail');
        for (const [name, data] of Object.entries(fixtures)) {
          const schemaValidation = this.validateFixtureSchema(name, data);

          if (!schemaValidation.valid) {
            validationResults.push({
              category: 'Fixtures',
              test: `Schema validation for '${name}'`,
              passed: false,
              error: schemaValidation.error,
              fix: schemaValidation.fix,
            });
          } else {
            this.log(`      ✓ '${name}' fixture has valid schema`, 'success');
            validationResults.push({
              category: 'Fixtures',
              test: `Schema validation for '${name}'`,
              passed: true,
            });
          }
        }

        // Test: All required fields present
        this.log('    → Checking required fields...', 'detail');
        for (const [name, data] of Object.entries(fixtures)) {
          const fieldsValidation = this.validateRequiredFields(name, data);

          if (!fieldsValidation.valid) {
            validationResults.push({
              category: 'Fixtures',
              test: `Required fields for '${name}'`,
              passed: false,
              error: fieldsValidation.error,
              fix: fieldsValidation.fix,
            });
          } else {
            this.log(`      ✓ '${name}' has all required fields`, 'success');
            validationResults.push({
              category: 'Fixtures',
              test: `Required fields for '${name}'`,
              passed: true,
            });
          }
        }
      }
    } catch (error) {
      validationResults.push({
        category: 'Fixtures',
        test: 'Fixture loading',
        passed: false,
        error: `Failed to load fixtures: ${error}`,
        fix: 'Check that fixture files exist and contain valid JSON',
      });
      criticalFailure = true;
    }

    // ========================================================================
    // 2. CONTEXT BUILDER VALIDATION
    // ========================================================================
    this.log('\n  2️⃣  CONTEXT BUILDER VALIDATION', 'detail');

    try {
      // Test: Context builders can be instantiated
      this.log('    → Testing context builder instantiation...', 'detail');
      const { FixtureContextBuilder } = await import('./fixture-context-builder.js');

      try {
        const builder = new FixtureContextBuilder(fixtures);
        this.log('      ✓ Context builder instantiated successfully', 'success');
        validationResults.push({
          category: 'Context Builder',
          test: 'Instantiation',
          passed: true,
        });

        // Test: buildFullContext() works with fixtures
        this.log('    → Testing buildFullContext()...', 'detail');
        try {
          const context = builder.buildFullContext();

          if (!context || typeof context !== 'object') {
            throw new Error('buildFullContext() returned invalid output');
          }

          this.log('      ✓ buildFullContext() executed successfully', 'success');
          validationResults.push({
            category: 'Context Builder',
            test: 'buildFullContext() execution',
            passed: true,
          });

          // Test: Output structure matches expectations
          this.log('    → Validating output structure...', 'detail');
          const structureValidation = this.validateContextStructure(context);

          if (!structureValidation.valid) {
            validationResults.push({
              category: 'Context Builder',
              test: 'Output structure',
              passed: false,
              error: structureValidation.error,
              fix: structureValidation.fix,
            });
          } else {
            this.log(`      ✓ Output has expected structure: narrative, structured, raw`, 'success');
            validationResults.push({
              category: 'Context Builder',
              test: 'Output structure',
              passed: true,
            });
          }

          // Test: buildCacheOptimizedPrompt() works
          this.log('    → Testing buildCacheOptimizedPrompt()...', 'detail');
          try {
            const systemPrompt = 'You are a wine expert assistant.';
            const optimizedPrompt = builder.buildCacheOptimizedPrompt(systemPrompt, context);

            if (!optimizedPrompt || typeof optimizedPrompt !== 'string') {
              throw new Error('buildCacheOptimizedPrompt() returned invalid output');
            }

            if (!optimizedPrompt.includes(systemPrompt)) {
              throw new Error('System prompt not included in optimized output');
            }

            this.log('      ✓ buildCacheOptimizedPrompt() works correctly', 'success');
            validationResults.push({
              category: 'Context Builder',
              test: 'buildCacheOptimizedPrompt()',
              passed: true,
            });
          } catch (error) {
            validationResults.push({
              category: 'Context Builder',
              test: 'buildCacheOptimizedPrompt()',
              passed: false,
              error: `${error}`,
              fix: 'Fix the buildCacheOptimizedPrompt() method in FixtureContextBuilder',
            });
          }

        } catch (error) {
          validationResults.push({
            category: 'Context Builder',
            test: 'buildFullContext() execution',
            passed: false,
            error: `${error}`,
            fix: 'Fix the buildFullContext() method to work with the provided fixtures',
          });
        }

      } catch (error) {
        validationResults.push({
          category: 'Context Builder',
          test: 'Instantiation',
          passed: false,
          error: `Failed to instantiate: ${error}`,
          fix: 'Check FixtureContextBuilder constructor accepts fixtures object',
        });
        criticalFailure = true;
      }

    } catch (error) {
      validationResults.push({
        category: 'Context Builder',
        test: 'Import',
        passed: false,
        error: `Failed to import FixtureContextBuilder: ${error}`,
        fix: 'Ensure fixture-context-builder.ts exists and exports FixtureContextBuilder class',
      });
      criticalFailure = true;
    }

    // ========================================================================
    // 3. PROMPT-TOOL WIRING VALIDATION
    // ========================================================================
    this.log('\n  3️⃣  PROMPT-TOOL WIRING VALIDATION', 'detail');

    // Test: Prompts reference correct tools
    this.log('    → Validating prompt-tool references...', 'detail');
    let wiringIssues = 0;

    for (const prompt of this.prompts) {
      if (prompt.contextHints?.detectedTools && prompt.contextHints.detectedTools.length > 0) {
        for (const toolName of prompt.contextHints.detectedTools) {
          const tool = this.tools.find(t => t.name === toolName);

          if (!tool) {
            wiringIssues++;
            validationResults.push({
              category: 'Wiring',
              test: `Prompt references tool '${toolName}'`,
              passed: false,
              error: `Tool '${toolName}' referenced in prompt but not found in tools list`,
              fix: `Add tool definition for '${toolName}' or remove reference from prompt`,
            });
          }
        }
      }
    }

    if (wiringIssues === 0) {
      this.log('      ✓ All prompt-tool references are valid', 'success');
      validationResults.push({
        category: 'Wiring',
        test: 'Prompt-tool references',
        passed: true,
      });
    }

    // Test: Tools have valid schemas
    this.log('    → Validating tool schemas...', 'detail');
    for (const tool of this.tools) {
      if (!tool.schema && !tool.parameters) {
        validationResults.push({
          category: 'Wiring',
          test: `Tool '${tool.name}' schema`,
          passed: false,
          error: 'Tool missing schema or parameters definition',
          fix: `Add schema or parameters to tool '${tool.name}'`,
        });
      } else {
        this.log(`      ✓ Tool '${tool.name}' has valid schema`, 'success');
        validationResults.push({
          category: 'Wiring',
          test: `Tool '${tool.name}' schema`,
          passed: true,
        });
      }
    }

    // Test: Mappings are complete
    this.log('    → Checking mapping completeness...', 'detail');
    if (this.prompts.length > 0 && this.promptToolMappings.length === 0) {
      validationResults.push({
        category: 'Wiring',
        test: 'Mapping completeness',
        passed: false,
        error: 'No prompt-tool mappings generated despite prompts being found',
        fix: 'Implement mapPromptToolConnections() to generate mappings',
      });
    } else if (this.promptToolMappings.length > 0) {
      this.log(`      ✓ Generated ${this.promptToolMappings.length} prompt-tool mappings`, 'success');
      validationResults.push({
        category: 'Wiring',
        test: 'Mapping completeness',
        passed: true,
      });
    }

    // ========================================================================
    // 4. END-TO-END TEST
    // ========================================================================
    this.log('\n  4️⃣  END-TO-END TEST', 'detail');

    if (!criticalFailure && Object.keys(fixtures).length > 0 && this.prompts.length > 0) {
      this.log('    → Running end-to-end scenario test...', 'detail');

      try {
        const e2eResult = await this.runEndToEndTest(fixtures);

        if (e2eResult.success) {
          this.log('      ✓ End-to-end test passed', 'success');
          this.log(`        Scenario: ${e2eResult.scenario}`, 'detail');
          this.log(`        Context built: ${e2eResult.contextLength} chars`, 'detail');
          this.log(`        Prompt assembled: ${e2eResult.promptLength} chars`, 'detail');

          validationResults.push({
            category: 'End-to-End',
            test: 'Full scenario execution',
            passed: true,
          });
        } else {
          validationResults.push({
            category: 'End-to-End',
            test: 'Full scenario execution',
            passed: false,
            error: e2eResult.error,
            fix: 'Fix the integration between fixtures, context builder, and prompts',
          });
        }
      } catch (error) {
        validationResults.push({
          category: 'End-to-End',
          test: 'Full scenario execution',
          passed: false,
          error: `End-to-end test failed: ${error}`,
          fix: 'Debug the full integration flow',
        });
      }
    } else {
      this.log('      ⚠ Skipping end-to-end test due to critical failures', 'warn');
      validationResults.push({
        category: 'End-to-End',
        test: 'Full scenario execution',
        passed: false,
        error: 'Skipped due to critical failures in previous validations',
        fix: 'Fix critical failures first',
      });
    }

    // ========================================================================
    // VALIDATION SUMMARY
    // ========================================================================
    this.log('\n  📊 VALIDATION SUMMARY', 'detail');
    this.log('  ' + '='.repeat(70), 'detail');

    const passed = validationResults.filter(r => r.passed).length;
    const failed = validationResults.filter(r => !r.passed).length;
    const total = validationResults.length;

    this.log(`  Total tests: ${total}`, 'info');
    this.log(`  ✓ Passed: ${passed}`, 'success');
    if (failed > 0) {
      this.log(`  ✗ Failed: ${failed}`, 'error');
    }
    this.log('  ' + '='.repeat(70), 'detail');

    // Group results by category
    const byCategory = new Map<string, typeof validationResults>();
    for (const result of validationResults) {
      if (!byCategory.has(result.category)) {
        byCategory.set(result.category, []);
      }
      byCategory.get(result.category)!.push(result);
    }

    // Print detailed results
    for (const [category, results] of byCategory.entries()) {
      const categoryPassed = results.filter(r => r.passed).length;
      const categoryFailed = results.filter(r => !r.passed).length;

      this.log(`\n  ${category}: ${categoryPassed}/${results.length} passed`, categoryFailed === 0 ? 'success' : 'warn');

      for (const result of results) {
        if (result.passed) {
          this.log(`    ✓ ${result.test}`, 'success');
        } else {
          this.log(`    ✗ ${result.test}`, 'error');
          this.log(`      ERROR: ${result.error}`, 'error');
          if (result.fix) {
            this.log(`      FIX: ${result.fix}`, 'warn');
          }
        }
      }
    }

    // Save validation report
    const reportPath = path.join(this.outputDir, 'validation-report.json');
    await fs.mkdir(this.outputDir, { recursive: true });
    await fs.writeFile(reportPath, JSON.stringify({
      timestamp: new Date().toISOString(),
      summary: {
        total,
        passed,
        failed,
        criticalFailure,
      },
      results: validationResults,
    }, null, 2));

    this.log(`\n  📄 Full validation report saved to: ${reportPath}`, 'info');

    // Fail fast if critical
    if (criticalFailure) {
      this.log('\n  ❌ CRITICAL VALIDATION FAILURE - STOPPING', 'error');
      throw new Error('Critical validation failures detected. See report above.');
    }

    if (failed > 0) {
      this.log('\n  ⚠ VALIDATION COMPLETED WITH FAILURES', 'warn');
    } else {
      this.log('\n  ✅ ALL VALIDATIONS PASSED', 'success');
    }
  }

  /**
   * Helper: Load fixture files from disk
   */
  private async loadFixtureFiles(): Promise<string[]> {
    const fixturesDir = path.join(this.rootDir, 'evaldeck/fixtures');
    try {
      const files = await fs.readdir(fixturesDir);
      return files.filter(f => f.endsWith('.json'));
    } catch {
      return [];
    }
  }

  /**
   * Helper: Validate fixture schema
   */
  private validateFixtureSchema(name: string, data: any): { valid: boolean; error?: string; fix?: string } {
    if (!data || typeof data !== 'object') {
      return {
        valid: false,
        error: `Fixture '${name}' is not a valid object`,
        fix: `Ensure ${name}.json contains a valid JSON object`
      };
    }

    // Check for wine domain fixtures
    if (name === 'cellar') {
      if (!data.wines || !Array.isArray(data.wines)) {
        return {
          valid: false,
          error: 'Cellar fixture missing wines array',
          fix: 'Add a "wines" array to cellar.json with wine objects'
        };
      }
    }

    if (name === 'user') {
      if (!data.id && !data.name) {
        return {
          valid: false,
          error: 'User fixture missing id or name field',
          fix: 'Add at least an "id" or "name" field to user.json'
        };
      }
    }

    return { valid: true };
  }

  /**
   * Helper: Validate required fields in fixtures
   */
  private validateRequiredFields(name: string, data: any): { valid: boolean; error?: string; fix?: string } {
    if (name === 'cellar' && data.wines) {
      for (const wine of data.wines) {
        if (!wine.producer && !wine.wine_name) {
          return {
            valid: false,
            error: 'Wine missing required fields (producer or wine_name)',
            fix: 'Ensure each wine in cellar has at least producer or wine_name'
          };
        }
      }
    }

    return { valid: true };
  }

  /**
   * Helper: Validate context structure
   */
  private validateContextStructure(context: any): { valid: boolean; error?: string; fix?: string } {
    if (!context.narrative) {
      return {
        valid: false,
        error: 'Context missing narrative field',
        fix: 'Ensure buildFullContext() returns an object with narrative, structured, and raw fields'
      };
    }

    if (!context.structured) {
      return {
        valid: false,
        error: 'Context missing structured field',
        fix: 'Ensure buildFullContext() returns an object with narrative, structured, and raw fields'
      };
    }

    if (!context.raw) {
      return {
        valid: false,
        error: 'Context missing raw field',
        fix: 'Ensure buildFullContext() returns an object with narrative, structured, and raw fields'
      };
    }

    return { valid: true };
  }

  /**
   * Helper: Run end-to-end test
   */
  private async runEndToEndTest(fixtures: Record<string, any>): Promise<{
    success: boolean;
    scenario?: string;
    contextLength?: number;
    promptLength?: number;
    error?: string;
  }> {
    try {
      // Import context builder
      const { FixtureContextBuilder } = await import('./fixture-context-builder.js');

      // Build context
      const builder = new FixtureContextBuilder(fixtures);
      const context = builder.buildFullContext();

      if (!context || !context.narrative) {
        throw new Error('Context builder did not return valid context');
      }

      // Create a simple prompt
      const systemPrompt = 'You are a helpful wine assistant.';
      const fullPrompt = builder.buildCacheOptimizedPrompt(systemPrompt, context);

      if (!fullPrompt || typeof fullPrompt !== 'string') {
        throw new Error('buildCacheOptimizedPrompt did not return valid prompt');
      }

      return {
        success: true,
        scenario: 'Simple context building + prompt assembly',
        contextLength: context.narrative.length,
        promptLength: fullPrompt.length,
      };
    } catch (error) {
      return {
        success: false,
        error: `${error}`,
      };
    }
  }

  /**
   * Find all source files
   */
  private async findSourceFiles(): Promise<string[]> {
    const files: string[] = [];
    const excludeDirs = new Set(['node_modules', '.git', 'dist', 'build', 'coverage']);

    async function walk(dir: string) {
      const entries = await fs.readdir(dir, { withFileTypes: true });

      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);

        if (entry.isDirectory()) {
          if (!excludeDirs.has(entry.name)) {
            await walk(fullPath);
          }
        } else if (entry.isFile()) {
          const ext = path.extname(entry.name);
          if (['.ts', '.tsx', '.js', '.jsx'].includes(ext)) {
            files.push(fullPath);
          }
        }
      }
    }

    await walk(this.rootDir);
    return files;
  }

  /**
   * Save scan results
   */
  private async saveResults(result: ScanResult): Promise<void> {
    await fs.mkdir(this.outputDir, { recursive: true });

    // Debug: Check result object before JSON.stringify
    this.log('\n🔍 DEBUG saveResults - Before stringify:', 'info');
    for (const prompt of result.prompts) {
      const exportName = prompt.contextHints?.exportName || 'unknown';
      this.log(`  ${exportName}: requiredTools in object = ${prompt.requiredTools?.length || 0}`, 'detail');
    }

    const jsonString = JSON.stringify(result, null, 2);

    // Debug: Check JSON string after stringify
    this.log('\n🔍 DEBUG saveResults - After stringify (sample):', 'info');
    const parsed = JSON.parse(jsonString);
    for (const prompt of parsed.prompts) {
      const exportName = prompt.contextHints?.exportName || 'unknown';
      this.log(`  ${exportName}: requiredTools in JSON = ${prompt.requiredTools?.length || 0}`, 'detail');
    }

    await fs.writeFile(
      path.join(this.outputDir, 'scan-results.json'),
      jsonString
    );

    await this.writeToolRegistry(result);
  }

  private async writeToolRegistry(result: ScanResult): Promise<void> {
    if (!result.tools || result.tools.length === 0) {
      this.log('  ⚠ Tool registry not updated (no tools detected)', 'warn');
      return;
    }

    const registryDir = path.join(this.outputDir, 'tools');
    await fs.mkdir(registryDir, { recursive: true });

    const dedupedTools: ToolMetadata[] = [];
    const seen = new Set<string>();
    for (const tool of result.tools) {
      if (!tool?.name || seen.has(tool.name)) continue;
      seen.add(tool.name);
      dedupedTools.push(tool);
    }

    const helperLines = [
      "import fs from 'fs';",
      "import path from 'path';",
      "import { fileURLToPath } from 'url';",
      '',
      'const __filename = fileURLToPath(import.meta.url);',
      'const __dirname = path.dirname(__filename);',
      'const projectRoot = path.resolve(__dirname, "..");',
      'const fixturesFile = path.join(projectRoot, "fixtures.json");',
      '',
      'function loadFixtures() {',
      '  try {',
      '    const raw = fs.readFileSync(fixturesFile, "utf-8");',
      '    return JSON.parse(raw);',
      '  } catch (error) {',
      "    console.warn('[tools] Unable to read fixtures at ' + fixturesFile + ': ' + error);",
      '    return {};',
      '  }',
      '}',
      '',
      'const fixtures = loadFixtures();',
      '',
      'function deepClone(value) {',
      '  return JSON.parse(JSON.stringify(value ?? null));',
      '}',
      '',
      'function getCellar() {',
      '  fixtures.cellar = fixtures.cellar || { wines: [], summary: { total_wines: 0, total_bottles: 0, total_value: 0 } };',
      '  fixtures.cellar.wines = fixtures.cellar.wines || [];',
      '  fixtures.cellar.summary = fixtures.cellar.summary || { total_wines: fixtures.cellar.wines.length, total_bottles: 0, total_value: 0 };',
      '  return fixtures.cellar;',
      '}',
      '',
      'function getAcquisitionList() {',
      '  fixtures.acquisitions = fixtures.acquisitions || { acquisitions: [] };',
      '  fixtures.acquisitions.acquisitions = fixtures.acquisitions.acquisitions || [];',
      '  return fixtures.acquisitions.acquisitions;',
      '}',
      '',
      'function getConsumptionList() {',
      '  fixtures.consumptions = fixtures.consumptions || { consumptions: [], stats: { total_consumed: 0, avg_rating: null } };',
      '  fixtures.consumptions.consumptions = fixtures.consumptions.consumptions || [];',
      '  return fixtures.consumptions.consumptions;',
      '}',
      '',
      'function randomId(prefix) {',
      '  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;',
      '}',
      '',
      'function nextWineId() {',
      '  const wines = getCellar().wines;',
      '  const numericIds = wines',
      '    .map((wine) => Number(wine?.id))',
      '    .filter((value) => Number.isFinite(value));',
      '  const maxId = numericIds.length ? Math.max(...numericIds) : 0;',
      '  return maxId + 1;',
      '}',
      '',
      'function buildWineLabel(wine) {',
      '  const vintage = wine.vintage === null || wine.vintage === undefined ? "NV" : wine.vintage;',
      '  return `${vintage} ${wine.producer || ""} ${wine.wine_name || ""}`.replace(/\\s+/g, " ").trim();',
      '}',
      '',
      'function updateCellarSummary() {',
      '  const cellar = getCellar();',
      '  const wines = cellar.wines || [];',
      '  const totalBottles = wines.reduce((sum, wine) => sum + Number(wine.quantity ?? 0), 0);',
      '  const totalValue = wines.reduce((sum, wine) => {',
      '    const price = Number(wine.price ?? wine.msrp ?? 0);',
      '    const quantity = Number(wine.quantity ?? 0);',
      '    return sum + price * quantity;',
      '  }, 0);',
      '',
      '  cellar.summary = {',
      '    total_wines: wines.length,',
      '    total_bottles: totalBottles,',
      '    total_value: Number(totalValue.toFixed(2)),',
      '  };',
      '}',
      '',
      'function normalizeQuantity(value, fallback = 1) {',
      '  const numeric = Number(value);',
      '  return Number.isFinite(numeric) && numeric > 0 ? numeric : fallback;',
      '}',
      '',
      'function normalizePrice(value, fallback = 0) {',
      '  const numeric = Number(value);',
      '  return Number.isFinite(numeric) && numeric >= 0 ? Number(numeric.toFixed(2)) : fallback;',
      '}',
      '',
      'async function defaultToolResponse(name, args) {',
      '  return { ok: true, tool: name, received: deepClone(args) };',
      '}',
      '',
      'async function handleGetAllAcquisitions() {',
      '  return deepClone(getAcquisitionList());',
      '}',
      '',
      'async function handleGetAllCellarWines() {',
      '  return deepClone(getCellar().wines);',
      '}',
      '',
      'async function handleGetAllConsumptions() {',
      '  return deepClone(getConsumptionList());',
      '}',
      '',
      'async function handleGetCellarSummary() {',
      '  updateCellarSummary();',
      '  return deepClone(getCellar().summary);',
      '}',
      '',
      'async function handleAddWineToCellar(input = {}) {',
      '  const cellar = getCellar();',
      '  const newId = nextWineId();',
      '  const quantity = normalizeQuantity(input.quantity, 1);',
      '  const price = normalizePrice(input.price ?? input.msrp, 0);',
      '  const wine = {',
      '    id: newId,',
      '    producer: input.producer ?? "Unknown Producer",',
      '    wine_name: input.wine_name ?? input.name ?? "Unnamed Wine",',
      '    vintage: input.vintage ?? null,',
      '    type: input.type ?? "Red",',
      '    region: input.region ?? "Unknown Region",',
      '    country: input.country ?? "Unknown Country",',
      '    quantity,',
      '    price,',
      '    msrp: normalizePrice(input.msrp ?? price, price),',
      '  };',
      '  cellar.wines.push(wine);',
      '  updateCellarSummary();',
      '',
      '  const acquisitionId = randomId("acq");',
      '  const acquisition = {',
      '    id: acquisitionId,',
      '    wine_id: newId,',
      '    wine_name: buildWineLabel(wine),',
      '    quantity,',
      '    price,',
      '    total: Number((price * quantity).toFixed(2)),',
      '    purchase_date: input.date_purchased ?? input.purchase_date ?? new Date().toISOString().slice(0, 10),',
      '    source: input.source ?? "Unknown Source",',
      '  };',
      '  getAcquisitionList().push(acquisition);',
      '',
      '  return deepClone({',
      '    wine_id: newId,',
      '    acquisition_id: acquisitionId,',
      '    wine,',
      '    acquisition,',
      '  });',
      '}',
      '',
      'async function handleAddMultipleWinesToCellar(input = {}) {',
      '  const wines = Array.isArray(input.wines) ? input.wines : [];',
      '  const results = [];',
      '  for (const entry of wines) {',
      '    results.push(await handleAddWineToCellar(entry));',
      '  }',
      '  return results;',
      '}',
      '',
      'async function handleAcquireWine(input = {}) {',
      '  const wineId = Number(input.wine_id ?? input.id);',
      '  if (!Number.isFinite(wineId)) {',
      '    throw new Error("acquireWine requires a numeric wine_id");',
      '  }',
      '  const cellar = getCellar();',
      '  const wine = cellar.wines.find((entry) => Number(entry.id) === wineId);',
      '  if (!wine) {',
      '    throw new Error(`Wine ${wineId} not found in cellar`);',
      '  }',
      '  const quantity = normalizeQuantity(input.quantity, 1);',
      '  const price = normalizePrice(input.price ?? wine.price ?? wine.msrp, wine.price ?? wine.msrp ?? 0);',
      '  wine.quantity = normalizeQuantity(wine.quantity, 0) + quantity;',
      '  updateCellarSummary();',
      '',
      '  const acquisitionId = randomId("acq");',
      '  const acquisition = {',
      '    id: acquisitionId,',
      '    wine_id: wineId,',
      '    wine_name: buildWineLabel(wine),',
      '    quantity,',
      '    price,',
      '    total: Number((price * quantity).toFixed(2)),',
      '    purchase_date: input.purchase_date ?? new Date().toISOString().slice(0, 10),',
      '    source: input.source ?? "Unknown Source",',
      '  };',
      '  getAcquisitionList().push(acquisition);',
      '',
      '  return deepClone({ acquisition, wine });',
      '}',
      '',
      'async function handleConsumeWine(input = {}) {',
      '  const wineId = Number(input.wine_id ?? input.id);',
      '  if (!Number.isFinite(wineId)) {',
      '    throw new Error("consumeWine requires a numeric wine_id");',
      '  }',
      '  const cellar = getCellar();',
      '  const wine = cellar.wines.find((entry) => Number(entry.id) === wineId);',
      '  if (!wine) {',
      '    throw new Error(`Wine ${wineId} not found in cellar`);',
      '  }',
      '  const quantity = normalizeQuantity(input.quantity, 1);',
      '  wine.quantity = Math.max(0, normalizeQuantity(wine.quantity, 0) - quantity);',
      '  updateCellarSummary();',
      '',
      '  const consumptionId = randomId("cons");',
      '  const record = {',
      '    id: consumptionId,',
      '    wine_id: wineId,',
      '    wine_name: buildWineLabel(wine),',
      '    quantity,',
      '    consumed_date: input.date_of_consumption ?? input.consumed_date ?? new Date().toISOString().slice(0, 10),',
      '    rating: input.rating ?? null,',
      '    tasting_notes: input.tasting_notes ?? null,',
      '    additional_notes: input.additional_notes ?? null,',
      '  };',
      '  getConsumptionList().push(record);',
      '',
      '  return deepClone({ consumed_wine_id: consumptionId, record, wine });',
      '}',
      '',
      'async function handleConsumeExternalWine(input = {}) {',
      '  const consumptionId = randomId("cons");',
      '  const record = {',
      '    id: consumptionId,',
      '    wine_id: input.wine_id ?? null,',
      '    wine_name: input.wine_name ?? "External Wine",',
      '    quantity: normalizeQuantity(input.quantity, 1),',
      '    consumed_date: input.date_of_consumption ?? new Date().toISOString().slice(0, 10),',
      '    rating: input.rating ?? null,',
      '    tasting_notes: input.tasting_notes ?? null,',
      '    additional_notes: input.additional_notes ?? null,',
      '    source: input.source ?? "external",',
      '  };',
      '  getConsumptionList().push(record);',
      '  return deepClone({ consumed_wine_id: consumptionId, record });',
      '}',
      '',
      'async function handleUpdateWine(input = {}) {',
      '  const wineId = Number(input.wine_id ?? input.id);',
      '  if (!Number.isFinite(wineId)) {',
      '    throw new Error("updateWine requires wine_id");',
      '  }',
      '  const wine = getCellar().wines.find((entry) => Number(entry.id) === wineId);',
      '  if (!wine) {',
      '    throw new Error(`Wine ${wineId} not found`);',
      '  }',
      '  const updates = { ...input };',
      '  delete updates.wine_id;',
      '  delete updates.id;',
      '  Object.assign(wine, updates);',
      '  updateCellarSummary();',
      '  return deepClone(wine);',
      '}',
      '',
      'async function handleUpdateAcquisition(input = {}) {',
      '  const acquisitionId = input.id ?? input.acquisition_id ?? input.wine_received_id;',
      '  if (!acquisitionId) {',
      '    throw new Error("updateAcquisition requires an id");',
      '  }',
      '  const acquisition = getAcquisitionList().find((entry) =>',
      '    entry.id === acquisitionId || entry.wine_received_id === acquisitionId',
      '  );',
      '  if (!acquisition) {',
      '    throw new Error(`Acquisition ${acquisitionId} not found`);',
      '  }',
      '  const updates = { ...input };',
      '  delete updates.id;',
      '  delete updates.acquisition_id;',
      '  delete updates.wine_received_id;',
      '  Object.assign(acquisition, updates);',
      '  return deepClone(acquisition);',
      '}',
      '',
      'async function handleUpdateConsumption(input = {}) {',
      '  const consumptionId = input.id ?? input.consumed_wine_id;',
      '  if (!consumptionId) {',
      '    throw new Error("updateConsumption requires consumed_wine_id");',
      '  }',
      '  const record = getConsumptionList().find((entry) =>',
      '    entry.id === consumptionId || entry.consumed_wine_id === consumptionId',
      '  );',
      '  if (!record) {',
      '    throw new Error(`Consumption ${consumptionId} not found`);',
      '  }',
      '  const updates = { ...input };',
      '  delete updates.id;',
      '  delete updates.consumed_wine_id;',
      '  Object.assign(record, updates);',
      '  return deepClone(record);',
      '}',
      '',
      'const toolImplementations = {',
      '  getAllAcquisitions: handleGetAllAcquisitions,',
      '  getAllCellarWines: handleGetAllCellarWines,',
      '  getAllConsumptions: handleGetAllConsumptions,',
      '  getCellarSummary: handleGetCellarSummary,',
      '  addWineToCellar: handleAddWineToCellar,',
      '  addMultipleWinesToCellar: handleAddMultipleWinesToCellar,',
      '  acquireWine: handleAcquireWine,',
      '  consumeWine: handleConsumeWine,',
      '  consumeExternalWine: handleConsumeExternalWine,',
      '  updateWine: handleUpdateWine,',
      '  updateAcquisition: handleUpdateAcquisition,',
      '  updateConsumption: handleUpdateConsumption,',
      '};',
      '',
    ];

    const helperBlock = helperLines.join('\n');

    const serializeSchema = (tool: ToolMetadata): AgentTool => {
      const parameters = tool.schema ?? tool.parameters ?? {
        type: 'object',
        properties: {},
        additionalProperties: true,
      };

      return {
        type: 'function',
        function: {
          name: tool.name,
          description: tool.description ?? `Tool ${tool.name}`,
          parameters,
        },
      };
    };

    const toolSchemas: AgentTool[] = dedupedTools.map(serializeSchema);
    const toolsEntries = dedupedTools
      .map((tool) => `  ${tool.name}: toolImplementations['${tool.name}'] || (async (input) => defaultToolResponse('${tool.name}', input))`)
      .join(',\n');

    const toolsObject = `export const tools = {\n${toolsEntries}\n};\n\n`;
    const schemaObject = `export const toolSchemas = ${JSON.stringify(toolSchemas, null, 2)};\n`;

    await fs.writeFile(
      path.join(registryDir, 'index.js'),
      `${helperBlock}\n${toolsObject}${schemaObject}`,
      'utf-8'
    );
    this.log(`  ✓ Wrote tool registry with ${dedupedTools.length} tool(s)`, 'success');
  }

  /**
   * Logging with different levels
   */
  private log(message: string, level: 'title' | 'step' | 'detail' | 'success' | 'warn' | 'error' | 'info' = 'info'): void {
    if (!this.verbose && level === 'detail') return;

    const colors = {
      title: '\x1b[1m\x1b[36m',    // Bold Cyan
      step: '\x1b[1m\x1b[35m',     // Bold Magenta
      detail: '\x1b[90m',          // Gray
      success: '\x1b[32m',         // Green
      warn: '\x1b[33m',            // Yellow
      error: '\x1b[31m',           // Red
      info: '\x1b[0m',             // Reset
    };

    const reset = '\x1b[0m';
    console.log(`${colors[level]}${message}${reset}`);
  }
}
