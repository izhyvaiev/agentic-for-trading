import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { parseConfig, splitAndAppendContextArg } from '../src/config/index.js';

const createConfigFile = (config: unknown): string => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'context-proxy-mcp-'));
  const filePath = path.join(directory, 'config.json');

  fs.writeFileSync(filePath, JSON.stringify(config), 'utf8');

  return filePath;
};

describe('parseConfig', () => {
  it('parses valid config from json file', () => {
    const configPath = createConfigFile({
      command: './mcps/start-postgres.sh --user=johnny',
      contexts: ['users', 'authorization'],
      port: 8787,
      healthPort: 8788,
      logLevel: 'info',
      toolCallTimeoutMs: 12_000,
    });

    const config = parseConfig(['node', 'cli', '--config', configPath]);

    expect(config.command).toBe('./mcps/start-postgres.sh --user=johnny');
    expect(config.contexts).toEqual(['users', 'authorization']);
    expect(config.port).toBe(8787);
    expect(config.healthPort).toBe(8788);
    expect(config.logLevel).toBe('info');
    expect(config.toolCallTimeoutMs).toBe(12_000);
  });

  it('parses kebab-case keys from json config', () => {
    const configPath = createConfigFile({
      command: './mcps/start-postgres.sh --user=johnny',
      contexts: ['users'],
      'health-port': 8788,
      'log-level': 'debug',
      'tool-call-timeout-ms': 15000,
    });

    const config = parseConfig(['node', 'cli', '--config', configPath]);

    expect(config.healthPort).toBe(8788);
    expect(config.logLevel).toBe('debug');
    expect(config.toolCallTimeoutMs).toBe(15_000);
  });

  it('throws for invalid config', () => {
    const configPath = createConfigFile({
      command: '',
      contexts: [],
      port: -1,
      logLevel: 'verbose',
    });

    expect(() => parseConfig(['node', 'cli', '--config', configPath])).toThrowError();
  });

  it('applies cli precedence over file values', () => {
    const configPath = createConfigFile({
      command: './from-file.sh --x=1',
      contexts: ['users', 'authorization'],
      port: 8787,
      logLevel: 'warn',
    });

    const config = parseConfig([
      'node',
      'cli',
      '--config',
      configPath,
      '--command',
      './from-cli.sh --x=2',
      '--contexts',
      'users,pax',
      '--port',
      '9999',
      '--tool-call-timeout-ms',
      '45000',
    ]);

    expect(config.command).toBe('./from-cli.sh --x=2');
    expect(config.contexts).toEqual(['users', 'pax']);
    expect(config.port).toBe(9999);
    expect(config.logLevel).toBe('warn');
    expect(config.toolCallTimeoutMs).toBe(45_000);
  });
});

describe('splitAndAppendContextArg', () => {
  it('splits command and appends context as last arg', () => {
    const split = splitAndAppendContextArg('./run-mcp.sh --user="john doe" --retry=3', 'authorization');

    expect(split.executable).toBe('./run-mcp.sh');
    expect(split.args).toEqual(['--user="john doe"', '--retry=3', 'authorization']);
  });
});
