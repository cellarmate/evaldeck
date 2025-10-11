import fs from 'fs/promises';
import path from 'path';
import chalk from 'chalk';
import ora from 'ora';
import { ScenarioRunner, type Scenario, type RunSummary, type AgentTool, type ScanResult } from '@evaldeck/core';
import { loadToolRegistry } from '../utils/tool-loader.js';

export async function runCommand(
  suite: string,
  options: {
    model: string;
    judge: boolean;
    output: string;
    ci?: boolean;
    quiet?: boolean;
    failFast?: boolean;
    json?: boolean;
  }
) {
  const isCIMode = options.ci || process.env.CI === 'true';
  const isQuiet = options.quiet;

  // CI mode uses plain output, no spinners or colors
  if (!isCIMode && !isQuiet) {
    console.log(chalk.bold.cyan('\n▶️  Running Scenarios\n'));
  }

  const cwd = process.cwd();
  const primaryDatasets = path.join(cwd, 'evaldeck', 'datasets');
  const fallbackDatasets = path.join(cwd, 'demo', 'evaldeck', 'datasets');

  // Load scenarios
  let spinner: any = null;
  if (!isCIMode && !isQuiet) {
    spinner = ora('Loading scenarios...').start();
  } else if (isCIMode && !isQuiet) {
    console.log('Loading scenarios...');
  }

  const scenarios = await loadScenarios([primaryDatasets, fallbackDatasets], suite);

  if (scenarios.length === 0) {
    if (spinner) spinner.fail('No scenarios found');
    else if (!isQuiet) console.log('❌ No scenarios found');

    if (!isQuiet) {
      console.log(isCIMode
        ? 'Run "npx evaldeck init" to generate scenarios.'
        : chalk.yellow('\nRun "npx evaldeck init" to generate scenarios.\n')
      );
    }

    process.exit(1);
  }

  if (spinner) {
    spinner.succeed(`Loaded ${scenarios.length} scenarios`);
  } else if (isCIMode && !isQuiet) {
    console.log(`✓ Loaded ${scenarios.length} scenarios`);
  }

  const scanResults = await loadScanResults(cwd).catch(() => undefined);
  const { tools, toolSchemas } = await loadToolRegistry(cwd, scanResults);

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

  // Create runner
  const runner = new ScenarioRunner({
    model: options.model,
    tools,
    toolSchemas,
    systemPrompt: 'You are a helpful AI assistant.',
    useJudge: options.judge,
  });

  // Run scenarios
  if (!isQuiet) {
    if (isCIMode) {
      console.log(`Running ${scenarios.length} scenarios with ${options.model}...`);
    } else {
      console.log(chalk.bold(`\nRunning ${scenarios.length} scenarios with ${options.model}...\n`));
    }
  }

  const results: RunSummary = {
    timestamp: new Date().toISOString(),
    model: options.model,
    totalScenarios: scenarios.length,
    passed: 0,
    failed: 0,
    duration: 0,
    results: [],
  };

  const startTime = Date.now();

  for (const scenario of scenarios) {
    // Get system prompt from scenario or use default
    let systemPrompt = 'You are a helpful AI assistant.';
    if (scenario.metadata?.promptId && promptRegistry.has(scenario.metadata.promptId)) {
      systemPrompt = promptRegistry.get(scenario.metadata.promptId)!;
    }

    // Update runner system prompt for this scenario
    const scenarioRunner = new ScenarioRunner({
      model: options.model,
      tools,
      toolSchemas,
      systemPrompt,
      useJudge: options.judge,
    });

    const result = await scenarioRunner.run(scenario, scenario.fixtures);
    results.results.push(result);

    if (result.passed) {
      results.passed++;
      if (!isQuiet && isCIMode) {
        console.log(`✓ ${scenario.id} - PASSED`);
      }
    } else {
      results.failed++;
      if (!isQuiet) {
        if (isCIMode) {
          console.log(`✗ ${scenario.id} - FAILED`);
        } else {
          console.log(chalk.red(`  ✗ ${scenario.id} - FAILED`));
        }
      }

      // Fail-fast: exit on first failure
      if (options.failFast) {
        results.duration = Date.now() - startTime;

        if (!isQuiet) {
          const msg = `Stopping on first failure (--fail-fast enabled)`;
          console.log(isCIMode ? `\n${msg}` : chalk.yellow(`\n⚠️  ${msg}\n`));
        }

        await saveResults(cwd, options.output, results);

        if (options.json) {
          console.log(JSON.stringify(results, null, 2));
        }

        process.exit(1);
      }
    }
  }

  results.duration = Date.now() - startTime;

  // Save results
  await saveResults(cwd, options.output, results);

  // Output results
  if (options.json) {
    console.log(JSON.stringify(results, null, 2));
  } else if (!isQuiet) {
    printSummary(results, isCIMode, options.output);
  } else {
    // Quiet mode: only print pass/fail counts
    console.log(`${results.passed}/${results.totalScenarios} passed`);
  }

  // Exit with error if any failed
  if (results.failed > 0) {
    process.exit(1);
  }
}

async function saveResults(cwd: string, outputPath: string, results: RunSummary) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outputDir = path.join(cwd, outputPath, `run-${timestamp}`);
  await fs.mkdir(outputDir, { recursive: true });

  await fs.writeFile(
    path.join(outputDir, 'summary.json'),
    JSON.stringify(results, null, 2)
  );

  for (const result of results.results) {
    await fs.writeFile(
      path.join(outputDir, `${result.scenarioId}.json`),
      JSON.stringify(result, null, 2)
    );
  }
}

function printSummary(results: RunSummary, isCIMode: boolean, outputPath: string) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outputDir = path.join(process.cwd(), outputPath, `run-${timestamp}`);

  if (isCIMode) {
    console.log('\n=== SUMMARY ===');
    console.log(`Total: ${results.totalScenarios}`);
    console.log(`Passed: ${results.passed}`);
    console.log(`Failed: ${results.failed}`);
    console.log(`Duration: ${(results.duration / 1000).toFixed(2)}s`);
    console.log(`Results: ${outputDir}`);
  } else {
    console.log(chalk.bold('\n📊 Summary\n'));
    console.log(`  Total: ${results.totalScenarios}`);
    console.log(`  ${chalk.green('Passed:')} ${results.passed}`);
    console.log(`  ${chalk.red('Failed:')} ${results.failed}`);
    console.log(`  Duration: ${(results.duration / 1000).toFixed(2)}s`);
    console.log(`\nResults saved to: ${chalk.dim(outputDir)}\n`);
  }
}

async function loadScenarios(datasetRoots: string[], suite: string): Promise<Scenario[]> {
  const scenarios: Scenario[] = [];

  for (const root of datasetRoots) {
    try {
      const suites = suite === 'all'
        ? await fs.readdir(root)
        : [suite];

      for (const suiteName of suites) {
        const suitePath = path.join(root, suiteName);
        let stat;

        try {
          stat = await fs.stat(suitePath);
        } catch {
          continue;
        }

        if (!stat.isDirectory()) continue;

        const files = await fs.readdir(suitePath);

        for (const file of files) {
          if (!file.endsWith('.json')) continue;
          const content = await fs.readFile(path.join(suitePath, file), 'utf-8');
          const scenario = JSON.parse(content);

          // Load fixtures if specified
          if (scenario.metadata?.fixturesPath) {
            const attemptedPaths: string[] = [];
            const addCandidate = (candidate: string | undefined) => {
              if (!candidate) return;
              if (!attemptedPaths.includes(candidate)) attemptedPaths.push(candidate);
            };

            if (path.isAbsolute(scenario.metadata.fixturesPath)) {
              addCandidate(scenario.metadata.fixturesPath);
            } else {
              const scenarioFilePath = path.join(suitePath, file);
              addCandidate(path.resolve(path.dirname(scenarioFilePath), scenario.metadata.fixturesPath));
              addCandidate(path.resolve(root, scenario.metadata.fixturesPath));
            }

            addCandidate(path.join(root, 'fixtures.json'));

            for (const candidate of attemptedPaths) {
              try {
                console.log(`[Loader] Loading fixtures from ${candidate}`);
                const fixturesContent = await fs.readFile(candidate, 'utf-8');
                scenario.fixtures = JSON.parse(fixturesContent);
                console.log(`[Loader] Successfully loaded fixtures with keys:`, Object.keys(scenario.fixtures));
                break;
              } catch (error) {
                console.warn(`Warning: Could not load fixtures from ${candidate}:`, error instanceof Error ? error.message : String(error));
              }
            }
          }

          scenarios.push(scenario);
        }
      }

      if (scenarios.length > 0) {
        break; // stop after first root with content
      }
    } catch {
      continue;
    }
  }

  return scenarios;
}

async function loadScanResults(root: string): Promise<ScanResult | undefined> {
  const scanPath = path.join(root, 'evaldeck', 'scan-results.json');

  try {
    const content = await fs.readFile(scanPath, 'utf-8');
    return JSON.parse(content) as ScanResult;
  } catch {
    return undefined;
  }
}
