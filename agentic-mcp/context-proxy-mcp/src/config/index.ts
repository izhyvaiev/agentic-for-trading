import fs from 'node:fs';

import { parseArgsStringToArgv } from 'string-argv';
import { hideBin } from 'yargs/helpers';
import yargs from 'yargs/yargs';
import { z } from 'zod';

const LogLevelSchema = z.enum(['debug', 'info', 'warn', 'error']);

const JsonConfigSchema = z
  .object({
    command: z.string().min(1).optional(),
    contexts: z.array(z.string().min(1)).optional(),
    port: z.number().int().min(1).max(65535).optional(),
    healthPort: z.number().int().min(1).max(65535).optional(),
    logLevel: LogLevelSchema.optional(),
    toolCallTimeoutMs: z.number().int().min(1).optional(),
  })
  .strict();

const ResolvedConfigSchema = z
  .object({
    command: z.string().min(1),
    contexts: z.array(z.string().min(1)).min(1),
    port: z.number().int().min(1).max(65535).default(8787),
    healthPort: z.number().int().min(1).max(65535).optional(),
    logLevel: LogLevelSchema.default('info'),
    toolCallTimeoutMs: z.number().int().min(1).default(30_000),
  })
  .strict();

export type ProxyConfig = z.infer<typeof ResolvedConfigSchema>;

type CliArguments = {
  command: string | undefined;
  contexts: string[] | undefined;
  config: string | undefined;
  port: number | undefined;
  healthPort: number | undefined;
  logLevel: z.infer<typeof LogLevelSchema> | undefined;
  toolCallTimeoutMs: number | undefined;
};

const normalizeContexts = (value: unknown): string[] | undefined => {
  if (value === undefined || value === null) {
    return undefined;
  }

  const entries = Array.isArray(value) ? value : [value];
  const contexts = entries
    .flatMap((entry) => String(entry).split(','))
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);

  return contexts.length > 0 ? contexts : undefined;
};

const parseCli = (argv: string[]): CliArguments => {
  const parsed = yargs(hideBin(argv))
    .strictOptions()
    .option('command', {
      type: 'string',
      demandOption: false,
      description: 'Base command used to start each upstream MCP process',
    })
    .option('contexts', {
      type: 'string',
      array: true,
      demandOption: false,
      coerce: normalizeContexts,
      description: 'Comma-separated or repeated context names',
    })
    .option('config', {
      type: 'string',
      demandOption: false,
      description: 'Path to JSON configuration file',
    })
    .option('port', {
      type: 'number',
      demandOption: false,
      description: 'Streamable HTTP port',
    })
    .option('health-port', {
      type: 'number',
      demandOption: false,
      description: 'Optional dedicated health endpoint port',
    })
    .option('log-level', {
      choices: ['debug', 'info', 'warn', 'error'] as const,
      demandOption: false,
      description: 'Log verbosity level',
    })
    .option('tool-call-timeout-ms', {
      type: 'number',
      demandOption: false,
      description: 'Timeout for forwarded upstream tool calls in milliseconds',
    })
    .help(false)
    .version(false)
    .parseSync();

  return {
    command: parsed.command,
    contexts: parsed.contexts,
    config: parsed.config,
    port: parsed.port,
    healthPort: parsed.healthPort,
    logLevel: parsed.logLevel,
    toolCallTimeoutMs: parsed.toolCallTimeoutMs,
  };
};

const pickDefined = <T extends Record<string, unknown>>(value: T): Partial<T> => {
  return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined)) as Partial<T>;
};

const parseJsonConfig = (configPath: string): z.infer<typeof JsonConfigSchema> => {
  const contents = fs.readFileSync(configPath, 'utf8');
  const raw = JSON.parse(contents) as Record<string, unknown>;

  const normalized = {
    command: raw.command,
    contexts: normalizeContexts(raw.contexts),
    port: raw.port,
    healthPort: raw.healthPort ?? raw['health-port'],
    logLevel: raw.logLevel ?? raw['log-level'],
    toolCallTimeoutMs: raw.toolCallTimeoutMs ?? raw['tool-call-timeout-ms'],
  };

  return JsonConfigSchema.parse(normalized);
};

export const parseConfig = (argv: string[] = process.argv): ProxyConfig => {
  const cli = parseCli(argv);

  const configFromFile = cli.config ? parseJsonConfig(cli.config) : {};
  const configFromCli = pickDefined({
    command: cli.command,
    contexts: cli.contexts,
    port: cli.port,
    healthPort: cli.healthPort,
    logLevel: cli.logLevel,
    toolCallTimeoutMs: cli.toolCallTimeoutMs,
  });

  const merged = {
    ...configFromFile,
    ...configFromCli,
  };

  return ResolvedConfigSchema.parse(merged);
};

export const splitCommand = (command: string): { executable: string; args: string[] } => {
  const argv = parseArgsStringToArgv(command);

  if (argv.length === 0) {
    throw new Error('Command cannot be empty.');
  }

  const executable = argv[0];
  const args = argv.slice(1);

  if (!executable) {
    throw new Error('Command executable is missing.');
  }

  return {
    executable,
    args,
  };
};

export const splitAndAppendContextArg = (
  command: string,
  contextName: string,
): { executable: string; args: string[] } => {
  const split = splitCommand(command);

  return {
    executable: split.executable,
    args: [...split.args, contextName],
  };
};
