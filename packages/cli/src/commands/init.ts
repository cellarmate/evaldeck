import fs from 'fs/promises';
import path from 'path';
import chalk from 'chalk';
import ora from 'ora';
import prompts from 'prompts';
import { ConfigManager, RepoScanner, ScenarioGenerator } from '@evaldeck/core';
import type { ScanResult } from '@evaldeck/core';
import { writeToolRegistry } from '../utils/tool-registry-writer.js';

export async function initCommand(options: { scan: boolean; generate: boolean }) {
  console.log(chalk.bold.cyan('\n🎴 EvalDeck Initialization\n'));

  const cwd = process.cwd();

  // Check if already initialized
  const evaldeckDir = path.join(cwd, 'evaldeck');
  const exists = await fs.access(evaldeckDir).then(() => true).catch(() => false);

  if (exists) {
    const { confirm } = await prompts({
      type: 'confirm',
      name: 'confirm',
      message: 'EvalDeck already initialized. Reinitialize?',
      initial: false,
    });

    if (!confirm) {
      console.log(chalk.yellow('Cancelled.'));
      return;
    }
  }

  // Create directory structure
  const spinner = ora('Creating directory structure...').start();

  await fs.mkdir(path.join(evaldeckDir, 'datasets', 'auto-generated'), { recursive: true });
  await fs.mkdir(path.join(evaldeckDir, 'results'), { recursive: true });
  await fs.mkdir(path.join(evaldeckDir, 'fixtures'), { recursive: true });

  spinner.succeed('Directory structure created');

  // Initialize config
  spinner.start('Initializing config...');
  const configManager = new ConfigManager(cwd);
  await configManager.initialize();
  spinner.succeed('Config initialized');

  // Scan repo
  if (options.scan) {
    spinner.start('Scanning repository...');
    const scanner = new RepoScanner(cwd);
    const scanResults: ScanResult = await scanner.scan();

    await fs.writeFile(
      path.join(evaldeckDir, 'scan-results.json'),
      JSON.stringify(scanResults, null, 2)
    );

    await writeToolRegistry(cwd, scanResults).catch((error) => {
      console.warn(
        chalk.yellow(`⚠️  Unable to generate tool registry: ${error instanceof Error ? error.message : error}`)
      );
    });

    spinner.succeed(`Scan complete: ${scanResults.tools.length} tools, ${scanResults.prompts.length} prompts`);

    // Generate scenarios
    if (options.generate && scanResults.tools.length > 0) {
      spinner.start('Generating scenarios...');
      const generator = new ScenarioGenerator(scanResults);
      const scenarios = generator.generateScenarios();

      // Save scenarios
      for (const scenario of scenarios) {
        const scenarioPath = path.join(
          evaldeckDir,
          'datasets',
          'auto-generated',
          `${scenario.id}.json`
        );
        await fs.writeFile(scenarioPath, JSON.stringify(scenario, null, 2));
      }

      spinner.succeed(`Generated ${scenarios.length} scenarios`);
    }
  }

  console.log(chalk.bold.green('\n✅ EvalDeck initialized!\n'));
  console.log(chalk.dim('Next steps:'));
  console.log(chalk.dim('  • Review scenarios: evaldeck/datasets/auto-generated/'));
  console.log(chalk.dim('  • Launch wizard: npx evaldeck wizard'));
  console.log(chalk.dim('  • Run evals: npx evaldeck run\n'));
}
