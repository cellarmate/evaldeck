#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import dotenv from 'dotenv';
import { initCommand } from './commands/init.js';
import { scanCommand } from './commands/scan.js';
import { runCommand } from './commands/run.js';
import { wizardCommand } from './commands/wizard.js';
import { watchCommand } from './commands/watch.js';

// Load environment variables
dotenv.config();

const program = new Command();

program
  .name('evaldeck')
  .description('🎴 EvalDeck - Evaluation workbench for AI SaaS teams')
  .version('0.5.0');

program
  .command('init')
  .description('Initialize EvalDeck in your repository')
  .option('--no-scan', 'Skip initial repo scan')
  .option('--no-generate', 'Skip scenario generation')
  .action(initCommand);

program
  .command('scan')
  .description('Scan repository for prompts and tools')
  .option('-o, --output <path>', 'Output path for scan results', 'evaldeck/scan-results.json')
  .option('-s, --semantic', 'Enable LLM-powered semantic analysis (slower but more accurate)')
  .option('-l, --llm', 'Generate scenarios using LLM (better quality, slower)')
  .option('-i, --interactive', 'Interactively select which prompts to include')
  .action(scanCommand);

program
  .command('run')
  .description('Run evaluation scenarios')
  .argument('[suite]', 'Scenario suite to run', 'all')
  .option('-m, --model <model>', 'Model to test', 'gpt-4o')
  .option('--no-judge', 'Skip LLM judge evaluation')
  .option('-o, --output <path>', 'Output directory for results', 'evaldeck/results')
  .option('--ci', 'CI mode: plain output, no spinners, exit code 0/1')
  .option('--quiet', 'Minimal output (only final summary)')
  .option('--fail-fast', 'Stop execution on first failure')
  .option('--json', 'Output results as JSON to stdout')
  .action(runCommand);

program
  .command('watch')
  .description('Watch scenarios and re-run on changes')
  .argument('[suite]', 'Scenario suite to run', 'all')
  .option('-m, --model <model>', 'Model to test', 'gpt-4o')
  .option('--no-judge', 'Skip LLM judge evaluation')
  .option('-o, --output <path>', 'Output directory for results', 'evaldeck/results')
  .action((suite, options) => {
    watchCommand(suite, options).catch((error) => {
      console.error(chalk.red('Watcher failed:'), error);
      process.exit(1);
    });
  });

program
  .command('wizard')
  .description('Launch the browser-based wizard')
  .option('-p, --port <port>', 'Port to run wizard on', '3456')
  .action(wizardCommand);

program.parse();
