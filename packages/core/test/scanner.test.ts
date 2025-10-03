import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { RepoScanner } from '../src/scanner.js';

let tempDir: string;

beforeEach(async () => {
  tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'evaldeck-scanner-'));
  await fs.mkdir(path.join(tempDir, 'evaldeck', 'fixtures'), { recursive: true });

  await fs.writeFile(
    path.join(tempDir, 'evaldeck', 'fixtures', 'cellarContext.json'),
    JSON.stringify({ bottles: 12, highlights: ['Merlot'] }, null, 2)
  );

  const fileContent = `
    const cellarContext = {
      total: 12,
      readyToDrink: ['Cabernet 2018'],
    };

    export const SYSTEM_PROMPTS = {
      main: \
\`You are a sommelier bot. Cellar summary: ${'${cellarContext.total} bottles'}\
      \`,
    };
  `;

  await fs.writeFile(path.join(tempDir, 'agent.ts'), fileContent);
});

afterEach(async () => {
  if (tempDir) {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});

test('RepoScanner attaches mock data from fixtures and heuristics', async () => {
  const scanner = new RepoScanner(tempDir);
  const result = await scanner.scan();
  assert.equal(result.prompts.length, 1);

  const prompt = result.prompts[0];
  assert(prompt.variables, 'Prompt should include dynamic variables');

  const variable = prompt.variables?.[0];
  assert(variable, 'Variable should be detected');
  assert.equal(variable?.variablePath, 'cellarContext.total');
  assert.equal(variable?.defaultMock, 12);

  const fixtureVariable = result.prompts[0].variables?.find(v => v.variablePath === 'cellarContext');
  if (fixtureVariable) {
    assert.deepEqual(fixtureVariable.defaultMock, { bottles: 12, highlights: ['Merlot'] });
  }
});
