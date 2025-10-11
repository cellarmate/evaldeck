import path from 'path';
import chalk from 'chalk';
import ora from 'ora';
import prompts from 'prompts';
import { UltimateScanner } from '@evaldeck/core';
import { writeToolRegistry } from '../utils/tool-registry-writer.js';

export async function scanCommand(options: { output: string; semantic?: boolean; llm?: boolean; interactive?: boolean }) {
  console.log(chalk.bold.cyan('\n🔍 ULTIMATE SCANNER - Starting Comprehensive Scan\n'));

  const spinner = ora('Initializing Ultimate Scanner...').start();
  const cwd = process.cwd();

  // Ultimate Scanner handles everything: discovery, generation, validation
  const scanner = new UltimateScanner({
    rootDir: cwd,
    outputDir: path.join(cwd, path.dirname(options.output)),
    verbose: true,
    interactive: options.interactive,
  });

  spinner.text = 'Running comprehensive scan (prompts, tools, context builders)...';
  const results = await scanner.scan();

  spinner.succeed('Ultimate Scan complete! ✨');

  await writeToolRegistry(cwd, results).catch((error) => {
    console.warn(
      chalk.yellow(`⚠️  Unable to refresh tool registry: ${error instanceof Error ? error.message : error}`)
    );
  });

  console.log(chalk.bold.green('\n✅ SCAN COMPLETE\n'));
  console.log(chalk.bold('Discovery Results:'));
  console.log(`  ${chalk.cyan('Prompts:')} ${results.prompts.length}`);
  console.log(`  ${chalk.cyan('Tools:')} ${results.tools.length}`);
  console.log(`  ${chalk.cyan('Context Builders:')} ${results.contextBuilders.length}`);
  console.log(`\n${chalk.bold('Generated Assets:')}`);
  console.log(`  ${chalk.cyan('Fixtures:')} evaldeck/fixtures/`);
  console.log(`  ${chalk.cyan('Scenarios:')} evaldeck/datasets/`);
  console.log(`  ${chalk.cyan('Validation Report:')} evaldeck/validation-report.json`);
  console.log(`\n${chalk.dim('Full results saved to:')} ${options.output}`);
  console.log();
}
