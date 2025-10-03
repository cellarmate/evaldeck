import fs from 'fs';
import path from 'path';
import chalk from 'chalk';
import { runCommand } from './run.js';

interface WatchOptions {
  model: string;
  judge: boolean;
  output: string;
}

function createDebounce(delay: number, fn: () => void) {
  let timer: NodeJS.Timeout | null = null;
  return () => {
    if (timer) {
      clearTimeout(timer);
    }
    timer = setTimeout(() => {
      timer = null;
      fn();
    }, delay);
  };
}

export async function watchCommand(
  suite: string,
  options: WatchOptions
): Promise<void> {
  const cwd = process.cwd();
  const datasetsDir = path.join(cwd, 'evaldeck', 'datasets');

  console.log(chalk.cyan(`📡 Watching ${datasetsDir} for changes...`));
  await runCommand(suite, options);

  const rerun = createDebounce(500, () => {
    console.log(chalk.cyan('\n🔁 Change detected. Re-running scenarios...'));
    runCommand(suite, options).catch((error) => {
      console.error(chalk.red('Watch run failed:'), error);
    });
  });

  try {
    fs.watch(datasetsDir, { recursive: true }, () => rerun());
  } catch (error) {
    console.error(chalk.red('Failed to start watcher:'), error);
  }
}
