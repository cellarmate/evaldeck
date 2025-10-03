import chalk from 'chalk';
import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export async function wizardCommand(options: { port: string }) {
  console.log(chalk.bold.cyan('\n🧙 Launching EvalDeck Wizard...\n'));

  // Find the wizard-backend server
  // When installed via npm link, we need to find the server relative to the CLI
  const serverPath = path.join(__dirname, '../../../wizard-backend/dist/server.js');

  console.log(chalk.dim(`Starting server on port ${options.port}...`));
  console.log(chalk.green(`\n🚀 Dashboard running at http://localhost:${options.port}`));
  console.log(chalk.dim('\nPress Ctrl+C to stop\n'));

  // Set environment variables
  const env = {
    ...process.env,
    PORT: options.port,
  };

  // Start the server
  const server = spawn('node', [serverPath], {
    env,
    stdio: 'inherit',
    cwd: process.cwd(),
  });

  server.on('error', (error) => {
    console.error(chalk.red('\n❌ Failed to start wizard server:'), error);
    process.exit(1);
  });

  server.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.error(chalk.red(`\n❌ Wizard server exited with code ${code}`));
      process.exit(code);
    }
  });

  // Handle Ctrl+C gracefully
  process.on('SIGINT', () => {
    console.log(chalk.yellow('\n\n👋 Shutting down wizard...\n'));
    server.kill();
    process.exit(0);
  });
}
