import express from 'express';
import cors from 'cors';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import dotenv from 'dotenv';
import OpenAI from 'openai';
import { ScenarioRunner, ScenarioSchema, type JudgeProvider } from '@evaldeck/core';
import type { Scenario, ScenarioResult, RunSummary, AgentTool, ScanResult } from '@evaldeck/core';

// Load .env from project root (where evaldeck wizard is run)
dotenv.config({ path: path.join(process.cwd(), '.env') });

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3456;

app.use(cors());
app.use(express.json());

// Get project root (where evaldeck was initialized)
const projectRoot = process.cwd();
const evaldeckPath = path.join(projectRoot, 'evaldeck');

function parseScenarioPayload(payload: unknown): Scenario {
  const result = ScenarioSchema.safeParse(payload);
  if (!result.success) {
    throw new Error(result.error.message);
  }
  return result.data;
}

// API Routes

// GET /api/scenarios - List all scenarios
app.get('/api/scenarios', async (req, res) => {
  try {
    const scenarios: Scenario[] = [];
    const datasetsPath = path.join(evaldeckPath, 'datasets');

    // Check if datasets directory exists
    try {
      await fs.access(datasetsPath);
    } catch {
      // Directory doesn't exist yet, return empty array
      return res.json([]);
    }

    const suites = await fs.readdir(datasetsPath);

    for (const suite of suites) {
      const suitePath = path.join(datasetsPath, suite);

      try {
        const stat = await fs.stat(suitePath);

        if (stat.isDirectory()) {
          const files = await fs.readdir(suitePath);

          for (const file of files) {
            if (file.endsWith('.json')) {
              try {
                const content = await fs.readFile(path.join(suitePath, file), 'utf-8');
                const parsed = JSON.parse(content);
                const scenario = ScenarioSchema.safeParse(parsed);
                if (scenario.success) {
                  scenarios.push(scenario.data);
                } else {
                  console.warn(`Invalid scenario skipped: ${file} -> ${scenario.error.message}`);
                }
              } catch (error) {
                console.warn(`Failed to read scenario: ${file}`, error);
              }
            }
          }
        }
      } catch (error) {
        console.warn(`Failed to read suite: ${suite}`, error);
      }
    }

    res.json(scenarios);
  } catch (error) {
    console.error('Error loading scenarios:', error);
    res.json([]); // Return empty array instead of 500
  }
});

// GET /api/scenarios/:id - Get a single scenario
app.get('/api/scenarios/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const located = await findScenarioFile(evaldeckPath, id);

    if (!located) {
      return res.status(404).json({ error: 'Scenario not found' });
    }

    const content = await fs.readFile(located.filePath, 'utf-8');
    const parsed = ScenarioSchema.safeParse(JSON.parse(content));

    if (!parsed.success) {
      return res.status(500).json({ error: 'Scenario file invalid', details: parsed.error.message });
    }

    res.json(parsed.data);
  } catch (error) {
    res.status(500).json({ error: 'Failed to load scenario' });
  }
});

// PUT /api/scenarios/:id - Update a scenario
app.put('/api/scenarios/:id', async (req, res) => {
  try {
    const originalId = req.params.id;
    let scenario: Scenario;

    try {
      scenario = parseScenarioPayload(req.body);
    } catch (error) {
      return res.status(400).json({ error: 'Invalid scenario payload', details: String(error) });
    }

    const existing = await findScenarioFile(evaldeckPath, originalId);
    if (!existing) {
      return res.status(404).json({ error: 'Scenario not found' });
    }

    try {
      const existingContent = await fs.readFile(existing.filePath, 'utf-8');
      const historyDir = path.join(evaldeckPath, 'history', originalId);
      await fs.mkdir(historyDir, { recursive: true });
      await fs.writeFile(
        path.join(historyDir, `${new Date().toISOString().replace(/[:.]/g, '-')}.json`),
        existingContent
      );
    } catch (error) {
      console.warn('⚠️  Unable to snapshot scenario history:', error);
    }

    const targetPath = path.join(evaldeckPath, 'datasets', scenario.suite, `${scenario.id}.json`);

    if (existing.filePath !== targetPath) {
      try {
        await fs.access(targetPath);
        return res.status(409).json({ error: 'Scenario with that id already exists' });
      } catch {
        // ok
      }
    }

    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, JSON.stringify(scenario, null, 2));

    if (existing.filePath !== targetPath) {
      await fs.rm(existing.filePath).catch(() => undefined);
    }

    res.json({ success: true, scenario });
  } catch (error) {
    res.status(500).json({ error: 'Failed to save scenario' });
  }
});

// POST /api/scenarios - Create a new scenario
app.post('/api/scenarios', async (req, res) => {
  try {
    let scenario: Scenario;
    try {
      scenario = parseScenarioPayload(req.body);
    } catch (error) {
      return res.status(400).json({ error: 'Invalid scenario payload', details: String(error) });
    }

    const scenarioPath = path.join(
      evaldeckPath,
      'datasets',
      scenario.suite,
      `${scenario.id}.json`
    );

    try {
      await fs.access(scenarioPath);
      return res.status(409).json({ error: 'Scenario with that id already exists' });
    } catch {
      // fine
    }

    await fs.mkdir(path.dirname(scenarioPath), { recursive: true });
    await fs.writeFile(scenarioPath, JSON.stringify(scenario, null, 2));

    res.json({ success: true, scenario });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create scenario' });
  }
});

// GET /api/results - List recent results
app.get('/api/results', async (req, res) => {
  try {
    const resultsPath = path.join(evaldeckPath, 'results');

    // Check if results directory exists
    try {
      await fs.access(resultsPath);
    } catch {
      // Directory doesn't exist yet, return empty array
      return res.json([]);
    }

    const runs = await fs.readdir(resultsPath);
    const results = [];

    for (const run of runs.reverse().slice(0, 10)) {
      const summaryPath = path.join(resultsPath, run, 'summary.json');
      try {
        const content = await fs.readFile(summaryPath, 'utf-8');
        const summary = JSON.parse(content);
        results.push({
          run,
          timestamp: summary.timestamp || new Date().toISOString(),
          ...summary,
        });
      } catch (error) {
        console.warn(`Failed to read summary for run: ${run}`, error);
        continue;
      }
    }

    res.json(results);
  } catch (error) {
    console.error('Error loading results:', error);
    res.json([]); // Return empty array instead of 500
  }
});

// GET /api/results/:run/:scenarioId - Get a specific result
app.get('/api/results/:run/:scenarioId', async (req, res) => {
  try {
    const { run, scenarioId } = req.params;
    const resultPath = path.join(evaldeckPath, 'results', run, `${scenarioId}.json`);

    const content = await fs.readFile(resultPath, 'utf-8');
    res.json(JSON.parse(content));
  } catch (error) {
    res.status(404).json({ error: 'Result not found' });
  }
});

// POST /api/run - Run scenarios
app.post('/api/run', async (req, res) => {
  try {
    const { scenarioIds, model, judgeProvider, judgeModel } = req.body as {
      scenarioIds: string[];
      model?: string;
      judgeProvider?: JudgeProvider;
      judgeModel?: string;
    };

    if (!Array.isArray(scenarioIds) || scenarioIds.length === 0) {
      return res.status(400).json({ error: 'scenarioIds must be a non-empty array' });
    }

    console.log(`🚀 Running ${scenarioIds.length} scenarios...`);
    console.log(`  Model: ${model}`);
    console.log(`  Judge: ${judgeProvider}/${judgeModel}`);

    // Load scenarios
    const scenarios: Scenario[] = [];
    for (const scenarioId of scenarioIds) {
      const located = await findScenarioFile(evaldeckPath, scenarioId);
      if (!located) {
        console.warn(`Scenario ${scenarioId} not found`);
        continue;
      }

      try {
        const content = await fs.readFile(located.filePath, 'utf-8');
        const parsed = ScenarioSchema.safeParse(JSON.parse(content));
        if (parsed.success) {
          scenarios.push(parsed.data);
        } else {
          console.warn(`Scenario ${scenarioId} invalid: ${parsed.error.message}`);
        }
      } catch (error) {
        console.warn(`Failed to load scenario ${scenarioId}:`, error);
      }
    }

    if (scenarios.length === 0) {
      return res.status(404).json({ error: 'No scenarios found' });
    }

    const scanResults = await loadScanResults(evaldeckPath);
    const { tools, toolSchemas } = await loadToolRegistry(evaldeckPath, scanResults);

    if (Object.keys(tools).length === 0) {
      console.warn('⚠️  Running scenarios without tool implementations; results may be incomplete.');
    }

    // Build prompt registry from scan results
    const promptRegistry = new Map<string, string>();
    if (scanResults?.prompts) {
      for (const prompt of scanResults.prompts) {
        if (prompt.contextHints?.exportName) {
          promptRegistry.set(prompt.contextHints.exportName, prompt.content);
          // Also add with full path format
          if (prompt.path) {
            const fullId = `${prompt.path}::${prompt.contextHints.exportName}`;
            promptRegistry.set(fullId, prompt.content);
          }
        }
      }
    }

    // Run scenarios
    const results: ScenarioResult[] = [];
    for (const scenario of scenarios) {
      // Load fixtures if specified
      let scenarioFixtures: Record<string, any> | undefined;
      if (scenario.metadata?.fixturesPath) {
        try {
          console.log(`[Wizard] Loading fixtures from ${scenario.metadata.fixturesPath}`);
          const fixturesContent = await fs.readFile(scenario.metadata.fixturesPath, 'utf-8');
          scenarioFixtures = JSON.parse(fixturesContent);
          if (scenarioFixtures) {
            console.log(`[Wizard] Successfully loaded fixtures with keys:`, Object.keys(scenarioFixtures));
          }
        } catch (error) {
          console.warn(`Warning: Could not load fixtures from ${scenario.metadata.fixturesPath}:`, error instanceof Error ? error.message : String(error));
        }
      }

      // Get system prompt from scenario or use default
      let systemPrompt = 'You are a helpful AI assistant.';
      if (scenario.metadata?.promptId && promptRegistry.has(scenario.metadata.promptId)) {
        systemPrompt = promptRegistry.get(scenario.metadata.promptId)!;
      }

      // Create runner for this scenario with correct prompt
      const scenarioRunner = new ScenarioRunner({
        model: model || 'gpt-4o-mini',
        tools,
        toolSchemas,
        systemPrompt,
        judgeProvider: judgeProvider || 'openai',
        judgeModel: judgeModel || 'gpt-4o',
      });

      const result = await scenarioRunner.run(scenario, scenarioFixtures);
      results.push(result);
    }

    // Save results
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const runId = `run_${timestamp}`;
    const resultsDir = path.join(evaldeckPath, 'results', runId);

    await fs.mkdir(resultsDir, { recursive: true });

    // Save individual results
    for (const result of results) {
      await fs.writeFile(
        path.join(resultsDir, `${result.scenarioId}.json`),
        JSON.stringify(result, null, 2)
      );
    }

    // Save summary
    const passed = results.filter(r => r.passed).length;
    const total = results.length;
    const summary: RunSummary = {
      timestamp: new Date().toISOString(),
      model: model || 'gpt-4o-mini',
      judgeProvider: judgeProvider || 'openai',
      judgeModel: judgeModel || 'gpt-4o',
      totalScenarios: total,
      passed,
      failed: total - passed,
      duration: results.reduce((sum, r) => sum + r.duration, 0),
      results,
    };

    await fs.writeFile(
      path.join(resultsDir, 'summary.json'),
      JSON.stringify(summary, null, 2)
    );

    console.log(`✅ Run complete: ${passed}/${total} passed`);

    res.json({
      success: true,
      runId,
      summary,
    });
  } catch (error) {
    console.error('Failed to run scenarios:', error);
    res.status(500).json({ error: 'Failed to start run', details: String(error) });
  }
});

// ============================================================================
// Scan Results API
// ============================================================================

// GET /api/scan-results - Get full scan results with prompts and tools
app.get('/api/scan-results', async (req, res) => {
  try {
    const scanResultPath = path.join(evaldeckPath, 'scan-results.json');

    try {
      const content = await fs.readFile(scanResultPath, 'utf-8');
      const scanResults = JSON.parse(content);
      res.json(scanResults);
    } catch {
      // Scan results don't exist yet
      res.json({ prompts: [], tools: [], fixtures: [] });
    }
  } catch (error) {
    console.error('Error loading scan results:', error);
    res.status(500).json({ error: 'Failed to load scan results' });
  }
});

// ============================================================================
// Prompt Library API
// ============================================================================

// GET /api/prompts - List all prompts from scan results
app.get('/api/prompts', async (req, res) => {
  try {
    const scanResultPath = path.join(evaldeckPath, 'scan-results.json');

    try {
      const content = await fs.readFile(scanResultPath, 'utf-8');
      const scanResults = JSON.parse(content);
      res.json(scanResults.prompts || []);
    } catch {
      // Scan results don't exist yet
      res.json([]);
    }
  } catch (error) {
    console.error('Error loading prompts:', error);
    res.status(500).json({ error: 'Failed to load prompts' });
  }
});

// GET /api/prompts/:path - Get a specific prompt by path
app.get('/api/prompts/:encodedPath', async (req, res) => {
  try {
    const promptPath = decodeURIComponent(req.params.encodedPath);
    const scanResultPath = path.join(evaldeckPath, 'scan-results.json');

    const content = await fs.readFile(scanResultPath, 'utf-8');
    const scanResults = JSON.parse(content);

    const prompt = scanResults.prompts?.find((p: any) => p.path === promptPath);

    if (prompt) {
      res.json(prompt);
    } else {
      res.status(404).json({ error: 'Prompt not found' });
    }
  } catch (error) {
    console.error('Error loading prompt:', error);
    res.status(500).json({ error: 'Failed to load prompt' });
  }
});

// GET /api/tools - List all tools from scan results
app.get('/api/tools', async (req, res) => {
  try {
    const scanResultPath = path.join(evaldeckPath, 'scan-results.json');

    try {
      const content = await fs.readFile(scanResultPath, 'utf-8');
      const scanResults = JSON.parse(content);
      res.json(scanResults.tools || []);
    } catch {
      // Scan results don't exist yet
      res.json([]);
    }
  } catch (error) {
    console.error('Error loading tools:', error);
    res.status(500).json({ error: 'Failed to load tools' });
  }
});

// GET /api/tools/:name - Get all tools with a specific name
app.get('/api/tools/:name', async (req, res) => {
  try {
    const toolName = req.params.name;
    const scanResultPath = path.join(evaldeckPath, 'scan-results.json');

    const content = await fs.readFile(scanResultPath, 'utf-8');
    const scanResults = JSON.parse(content);

    const tools = scanResults.tools?.filter((t: any) => t.name === toolName) || [];

    res.json(tools);
  } catch (error) {
    console.error('Error loading tool:', error);
    res.status(500).json({ error: 'Failed to load tool' });
  }
});

// POST /api/prompts/test - Test a prompt with mock data
app.post('/api/prompts/test', async (req, res) => {
  try {
    const { prompt, mockData, model, tools } = req.body as {
      prompt: string;
      mockData?: Record<string, any>;
      model?: string;
      tools?: AgentTool[];
    };

    if (!prompt) {
      return res.status(400).json({ error: 'Prompt content is required' });
    }

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return res.status(400).json({ error: 'OPENAI_API_KEY must be configured to test prompts' });
    }

    const client = new OpenAI({ apiKey });
    const contextSummary = mockData
      ? `Mock data provided:\n${JSON.stringify(mockData, null, 2)}`
      : 'No mock data provided.';

    const response = await client.chat.completions.create({
      model: model || 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content:
            'You are evaluating an AI prompt in isolation. Use the provided mock data to ground your response when necessary.',
        },
        {
          role: 'user',
          content: `${contextSummary}\n\nPrompt:\n${prompt}`,
        },
      ],
      tools: tools && tools.length > 0 ? tools : undefined,
      temperature: 0.2,
    });

    const message = response.choices[0]?.message;

    res.json({
      success: true,
      response: {
        content: message?.content || '',
        toolCalls: message?.tool_calls ?? [],
      },
      usage: response.usage,
    });
  } catch (error) {
    console.error('Error testing prompt:', error);
    res.status(500).json({ error: 'Failed to test prompt' });
  }
});

// ============================================================================
// Fixtures API
// ============================================================================

// GET /api/fixtures - List all fixtures
app.get('/api/fixtures', async (req, res) => {
  try {
    const fixturesPath = path.join(evaldeckPath, 'fixtures');

    try {
      await fs.access(fixturesPath);
    } catch {
      // Fixtures directory doesn't exist yet
      return res.json([]);
    }

    const files = await fs.readdir(fixturesPath);
    const fixtures = [];

    for (const file of files) {
      if (file.endsWith('.json')) {
        try {
          const filePath = path.join(fixturesPath, file);
          const content = await fs.readFile(filePath, 'utf-8');
          const data = JSON.parse(content);

          fixtures.push({
            name: file.replace('.json', ''),
            path: filePath,
            data,
          });
        } catch (error) {
          console.warn(`Failed to read fixture: ${file}`, error);
        }
      }
    }

    res.json(fixtures);
  } catch (error) {
    console.error('Error loading fixtures:', error);
    res.status(500).json({ error: 'Failed to load fixtures' });
  }
});

// Serve static frontend (in production)
const frontendPath = path.join(__dirname, '../../wizard-frontend/dist');
app.use(express.static(frontendPath));
app.get('*', (req, res) => {
  res.sendFile(path.join(frontendPath, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`🧙 EvalDeck Wizard running at http://localhost:${PORT}`);
});

async function findScenarioFile(root: string, id: string): Promise<{ filePath: string; suite: string } | null> {
  const datasetsPath = path.join(root, 'datasets');
  let suites: string[] = [];

  try {
    suites = await fs.readdir(datasetsPath);
  } catch {
    return null;
  }

  for (const suite of suites) {
    const candidate = path.join(datasetsPath, suite, `${id}.json`);
    try {
      await fs.access(candidate);
      return { filePath: candidate, suite };
    } catch {
      continue;
    }
  }

  return null;
}

async function loadScanResults(root: string): Promise<ScanResult | undefined> {
  const scanPath = path.join(root, 'scan-results.json');
  try {
    const content = await fs.readFile(scanPath, 'utf-8');
    return JSON.parse(content) as ScanResult;
  } catch {
    return undefined;
  }
}

async function loadToolRegistry(root: string, scanResults?: ScanResult): Promise<{ tools: Record<string, (args: any) => Promise<any> | any>; toolSchemas: AgentTool[] }> {
  const registryPath = path.join(root, 'tools', 'index.js');

  try {
    await fs.access(registryPath);
    const mod = await import(pathToFileURL(registryPath).href);
    return {
      tools: mod.tools ?? {},
      toolSchemas: mod.toolSchemas ?? [],
    };
  } catch {
    // Load fixtures
    const fixtures = await loadFixtures(root);

    const tools: Record<string, (args: any) => Promise<any> | any> = {};
    const toolSchemas: AgentTool[] = [];

    for (const toolMeta of scanResults?.tools ?? []) {
      toolSchemas.push({
        type: 'function',
        function: {
          name: toolMeta.name,
          description: toolMeta.description ?? `Tool ${toolMeta.name}`,
          parameters: toolMeta.schema ?? toolMeta.parameters ?? {
            type: 'object',
            properties: {},
            additionalProperties: true,
          },
        },
      });

      // Create mock tool that returns fixture data
      tools[toolMeta.name] = async (args: any) => {
        return getFixtureDataForTool(toolMeta.name, args, fixtures);
      };
    }

    return { tools, toolSchemas };
  }
}

async function loadFixtures(root: string): Promise<Record<string, any>> {
  const fixturesPath = path.join(root, 'fixtures');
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
