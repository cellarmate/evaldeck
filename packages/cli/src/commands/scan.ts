import fs from 'fs/promises';
import path from 'path';
import chalk from 'chalk';
import ora from 'ora';
import { RepoScannerV2, ScenarioGenerator, LLMScenarioGenerator, FixtureGenerator } from '@evaldeck/core';
import { writeToolRegistry } from '../utils/tool-registry-writer.js';

export async function scanCommand(options: { output: string; semantic?: boolean; llm?: boolean }) {
  console.log(chalk.bold.cyan('\n🔍 Scanning Repository\n'));

  const spinner = ora('Scanning...').start();
  const cwd = process.cwd();

  const scanner = new RepoScannerV2(cwd, undefined, undefined, options.semantic);
  const results = await scanner.scan();

  spinner.succeed('Scan complete');

  // Save results
  const outputPath = path.join(cwd, options.output);
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await fs.writeFile(outputPath, JSON.stringify(results, null, 2));

  await writeToolRegistry(cwd, results).catch((error) => {
    console.warn(
      chalk.yellow(`⚠️  Unable to refresh tool registry: ${error instanceof Error ? error.message : error}`)
    );
  });

  console.log(chalk.bold('\nResults:'));
  console.log(`  Prompts: ${chalk.cyan(results.prompts.length)}`);
  console.log(`  Tools: ${chalk.cyan(results.tools.length)}`);
  console.log(`  Fixtures: ${chalk.cyan(results.fixtures.length)}`);
  console.log(`\nSaved to: ${chalk.dim(outputPath)}`);

  // Generate test scenarios
  spinner.text = options.llm ? 'Generating test scenarios with LLM...' : 'Generating test scenarios...';
  spinner.start();

  let scenarios;
  if (options.llm) {
    // Use LLM-powered generation
    const llmGenerator = new LLMScenarioGenerator(results);
    scenarios = await llmGenerator.generateScenarios();
  } else {
    // Use template-based generation
    const generator = new ScenarioGenerator(results);
    scenarios = generator.generateScenarios();
  }

  // Save scenarios to datasets directory
  const datasetsPath = path.join(cwd, 'evaldeck', 'datasets');

  let savedCount = 0;
  for (const scenario of scenarios) {
    const suitePath = path.join(datasetsPath, scenario.suite);
    await fs.mkdir(suitePath, { recursive: true });

    const scenarioFile = path.join(suitePath, `${scenario.id}.json`);
    await fs.writeFile(scenarioFile, JSON.stringify(scenario, null, 2));
    savedCount++;
  }

  spinner.succeed(`Generated ${savedCount} test scenarios`);

  console.log(chalk.bold('\nScenarios by suite:'));
  const bySuite = scenarios.reduce((acc, s) => {
    acc[s.suite] = (acc[s.suite] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  for (const [suite, count] of Object.entries(bySuite)) {
    console.log(`  ${suite}: ${chalk.cyan(count)}`);
  }

  // Generate fixtures
  spinner.text = 'Generating mock data fixtures...';
  spinner.start();

  const fixtureGenerator = new FixtureGenerator(results);
  const fixtures = fixtureGenerator.generateFixtures();

  const fixturesPath = path.join(cwd, 'evaldeck', 'fixtures');
  await fs.mkdir(fixturesPath, { recursive: true });

  let fixtureCount = 0;
  for (const [name, data] of Object.entries(fixtures)) {
    const fixturePath = path.join(fixturesPath, `${name}.json`);
    await fs.writeFile(fixturePath, JSON.stringify(data, null, 2));
    fixtureCount++;
  }

  spinner.succeed(`Generated ${fixtureCount} mock data fixtures`);

  console.log(chalk.bold('\nFixtures:'));
  for (const name of Object.keys(fixtures)) {
    console.log(`  ${name}: ${chalk.cyan('evaldeck/fixtures/' + name + '.json')}`);
  }
  console.log();
}
