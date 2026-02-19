import { access, mkdir, readdir, readFile, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';

type IncludedFile = {
  anchor: string;
  relativePath: string;
  content: string;
  infoString: string;
  isMarkdown: boolean;
  children: string[];
  processed: boolean;
  processing: boolean;
  emitted: boolean;
};

type InlineState = {
  rootRealPath: string;
  targetDir: string;
  sourceDir: string;
  includedByCanonicalPath: Map<string, IncludedFile>;
  usedAnchors: Set<string>;
};

const SOURCE_ROOT_DIRNAME = '.ai-instructions';
const AGENTS_FILENAME = 'AGENTS.md';
const CLAUDE_FILENAME = 'CLAUDE.md';

const MARKDOWN_LINK_OR_IMAGE_REGEX = /(!?\[[^\]]*\]\()([^)]+)(\))/g;
const SCHEME_REGEX = /^[a-zA-Z][a-zA-Z\d+.-]*:/;
const TEXT_INLINE_EXTENSIONS = new Set([
  '.md',
  '.txt',
  '.json',
  '.yaml',
  '.yml',
  '.js',
  '.cjs',
  '.mjs',
  '.ts',
  '.tsx',
  '.jsx',
  '.css',
  '.scss',
  '.html',
]);

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

function toPosixPath(filePath: string): string {
  return filePath.split(path.sep).join('/');
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

function extensionToInfoString(filePath: string): string {
  const extension = path.extname(filePath).toLowerCase();

  switch (extension) {
    case '.md':
      return 'md';
    case '.ts':
      return 'ts';
    case '.tsx':
      return 'tsx';
    case '.js':
      return 'js';
    case '.jsx':
      return 'jsx';
    case '.json':
      return 'json';
    case '.yml':
    case '.yaml':
      return 'yaml';
    case '.sh':
      return 'bash';
    case '.txt':
      return 'txt';
    default:
      return 'txt';
  }
}

function makeFence(content: string): string {
  const matches = content.match(/`+/g);
  const maxRun = matches?.reduce((longest, run) => Math.max(longest, run.length), 0) ?? 0;
  const fenceLength = Math.max(3, maxRun + 1);
  return '`'.repeat(fenceLength);
}

function ensureUniqueAnchor(baseAnchor: string, usedAnchors: Set<string>): string {
  if (!usedAnchors.has(baseAnchor)) {
    usedAnchors.add(baseAnchor);
    return baseAnchor;
  }

  let index = 2;
  while (usedAnchors.has(`${baseAnchor}-${index}`)) {
    index += 1;
  }

  const uniqueAnchor = `${baseAnchor}-${index}`;
  usedAnchors.add(uniqueAnchor);
  return uniqueAnchor;
}

function parseDestinationAndSuffix(rawUrlPart: string): { destination: string; suffix: string } {
  const trimmedStart = rawUrlPart.trimStart();
  const leadingWhitespaceLength = rawUrlPart.length - trimmedStart.length;

  if (trimmedStart.startsWith('<')) {
    const closingIndex = trimmedStart.indexOf('>');
    if (closingIndex > 0) {
      const destination = trimmedStart.slice(1, closingIndex).trim();
      const suffix = `${rawUrlPart.slice(0, leadingWhitespaceLength)}${trimmedStart.slice(closingIndex + 1)}`;
      return { destination, suffix };
    }
  }

  const destinationMatch = trimmedStart.match(/^([^\s]+)/);
  const destination = destinationMatch?.[1] ?? '';
  const consumed = destination.length;
  const suffix = `${rawUrlPart.slice(0, leadingWhitespaceLength)}${trimmedStart.slice(consumed)}`;

  return { destination, suffix };
}

function splitPathAndFragment(destination: string): { filePart: string; fragment: string } {
  const hashIndex = destination.indexOf('#');
  if (hashIndex < 0) {
    return { filePart: destination, fragment: '' };
  }

  return {
    filePart: destination.slice(0, hashIndex),
    fragment: destination.slice(hashIndex),
  };
}

function isLocalFileReference(destination: string): boolean {
  if (!destination || destination.startsWith('#')) {
    return false;
  }
  if (destination.startsWith('//')) {
    return false;
  }
  return !SCHEME_REGEX.test(destination);
}

async function resolveLocalReference(
  relativePath: string,
  targetDir: string,
  sourceDir: string,
  currentFileDir?: string,
): Promise<string | null> {
  if (currentFileDir) {
    const candidateFromCurrentFile = path.resolve(currentFileDir, relativePath);
    if (await fileExists(candidateFromCurrentFile)) {
      return candidateFromCurrentFile;
    }
  }

  const candidateFromTarget = path.resolve(targetDir, relativePath);
  if (await fileExists(candidateFromTarget)) {
    return candidateFromTarget;
  }

  const candidateFromSource = path.resolve(sourceDir, relativePath);
  if (await fileExists(candidateFromSource)) {
    return candidateFromSource;
  }

  return null;
}

function isInsideRepo(rootRealPath: string, targetRealPath: string): boolean {
  if (targetRealPath === rootRealPath) {
    return true;
  }
  return targetRealPath.startsWith(`${rootRealPath}${path.sep}`);
}

async function replaceMarkdownLinksAsync(
  content: string,
  replacer: (args: {
    fullMatch: string;
    prefix: string;
    rawUrlPart: string;
    suffix: string;
  }) => Promise<string>,
): Promise<string> {
  let output = '';
  let lastIndex = 0;

  for (const match of content.matchAll(MARKDOWN_LINK_OR_IMAGE_REGEX)) {
    const matchStart = match.index ?? 0;
    const matchEnd = matchStart + match[0].length;

    output += content.slice(lastIndex, matchStart);
    output += await replacer({
      fullMatch: match[0],
      prefix: match[1],
      rawUrlPart: match[2],
      suffix: match[3],
    });

    lastIndex = matchEnd;
  }

  output += content.slice(lastIndex);
  return output;
}

function detectFenceOpening(line: string): { marker: '`' | '~'; length: number } | null {
  const match = line.match(/^\s*(`{3,}|~{3,})/);
  if (!match) {
    return null;
  }

  const rawFence = match[1];
  return {
    marker: rawFence[0] as '`' | '~',
    length: rawFence.length,
  };
}

function isFenceClosing(line: string, marker: '`' | '~', minLength: number): boolean {
  const trimmedLine = line.trim();
  if (!trimmedLine || trimmedLine[0] !== marker) {
    return false;
  }

  const runLength = trimmedLine.match(new RegExp(`^\\${marker}+`))?.[0].length ?? 0;
  if (runLength < minLength) {
    return false;
  }

  return trimmedLine.slice(runLength).trim().length === 0;
}

async function replaceMarkdownLinksOutsideFencesAsync(
  content: string,
  replacer: (args: {
    fullMatch: string;
    prefix: string;
    rawUrlPart: string;
    suffix: string;
  }) => Promise<string>,
): Promise<string> {
  let output = '';
  let textBuffer = '';
  let index = 0;
  let activeFence: { marker: '`' | '~'; length: number } | null = null;

  while (index < content.length) {
    const nextNewlineIndex = content.indexOf('\n', index);
    const lineEnd = nextNewlineIndex >= 0 ? nextNewlineIndex + 1 : content.length;
    const line = content.slice(index, lineEnd);

    if (activeFence) {
      output += line;
      if (isFenceClosing(line, activeFence.marker, activeFence.length)) {
        activeFence = null;
      }
      index = lineEnd;
      continue;
    }

    const openingFence = detectFenceOpening(line);
    if (openingFence) {
      if (textBuffer) {
        output += await replaceMarkdownLinksAsync(textBuffer, replacer);
        textBuffer = '';
      }

      output += line;
      activeFence = openingFence;
      index = lineEnd;
      continue;
    }

    textBuffer += line;
    index = lineEnd;
  }

  if (textBuffer) {
    output += await replaceMarkdownLinksAsync(textBuffer, replacer);
  }

  return output;
}

type RewriteResult = {
  content: string;
  discoveredIncludes: string[];
};

async function rewriteReferencesAndCollectIncludes(
  content: string,
  state: InlineState,
  currentFileDir?: string,
): Promise<RewriteResult> {
  const discoveredIncludes: string[] = [];

  const rewrittenContent = await replaceMarkdownLinksOutsideFencesAsync(content, async ({
    fullMatch,
    prefix,
    rawUrlPart,
    suffix,
  }) => {
    const isImageLink = prefix.startsWith('![');
    if (isImageLink) {
      return fullMatch;
    }

    const { destination, suffix: parsedSuffix } = parseDestinationAndSuffix(rawUrlPart);
    if (!isLocalFileReference(destination)) {
      return fullMatch;
    }

    const { filePart, fragment } = splitPathAndFragment(destination);
    if (!filePart) {
      return fullMatch;
    }

    const resolvedPath = await resolveLocalReference(filePart, state.targetDir, state.sourceDir, currentFileDir);
    if (!resolvedPath) {
      return fullMatch;
    }

    const extension = path.extname(resolvedPath).toLowerCase();
    if (!TEXT_INLINE_EXTENSIONS.has(extension)) {
      return fullMatch;
    }

    const canonicalPath = await realpath(resolvedPath);
    if (!isInsideRepo(state.rootRealPath, canonicalPath)) {
      return fullMatch;
    }

    let included = state.includedByCanonicalPath.get(canonicalPath);
    if (!included) {
      const relativePath = toPosixPath(path.relative(state.rootRealPath, canonicalPath));
      const baseAnchor = `included-file-${slugify(relativePath) || 'root'}`;
      const anchor = ensureUniqueAnchor(baseAnchor, state.usedAnchors);

      included = {
        anchor,
        relativePath,
        content: '',
        infoString: extensionToInfoString(canonicalPath),
        isMarkdown: extension === '.md',
        children: [],
        processed: false,
        processing: false,
        emitted: false,
      };

      state.includedByCanonicalPath.set(canonicalPath, included);
      discoveredIncludes.push(canonicalPath);
    }

    const rewrittenUrlPart = included.isMarkdown && fragment ? `${fragment}${parsedSuffix}` : `#${included.anchor}${parsedSuffix}`;
    return `${prefix}${rewrittenUrlPart}${suffix}`;
  });

  return {
    content: rewrittenContent,
    discoveredIncludes,
  };
}

async function processIncludedFile(canonicalPath: string, state: InlineState): Promise<void> {
  const included = state.includedByCanonicalPath.get(canonicalPath);
  if (!included || included.processed || included.processing) {
    return;
  }

  included.processing = true;

  const fileContent = await readFile(canonicalPath, 'utf8');
  const rewritten = await rewriteReferencesAndCollectIncludes(fileContent, state, path.dirname(canonicalPath));

  included.content = rewritten.content;
  included.children = rewritten.discoveredIncludes;
  included.processed = true;
  included.processing = false;

  for (const childCanonicalPath of rewritten.discoveredIncludes) {
    await processIncludedFile(childCanonicalPath, state);
  }
}

function buildIncludedSections(state: InlineState, rootIncludes: string[]): string {
  if (rootIncludes.length === 0) {
    return '';
  }

  const sections: string[] = [];

  function emitIncludedSection(canonicalPath: string): void {
    const included = state.includedByCanonicalPath.get(canonicalPath);
    if (!included || included.emitted || !included.processed) {
      return;
    }

    included.emitted = true;

    if (included.isMarkdown) {
      sections.push(`\n---\n<a id="${included.anchor}"></a>\n## Included file: ${included.relativePath}\n\n${included.content}\n`);
    } else {
      const fence = makeFence(included.content);
      sections.push(
        `\n---\n<a id="${included.anchor}"></a>\n## Included file: ${included.relativePath}\n\n${fence}${included.infoString}\n${included.content}\n${fence}\n`,
      );
    }

    for (const childCanonicalPath of included.children) {
      emitIncludedSection(childCanonicalPath);
    }
  }

  for (const canonicalPath of rootIncludes) {
    emitIncludedSection(canonicalPath);
  }

  return sections.join('');
}

async function getAgentsFilesUnderSource(sourceRoot: string): Promise<string[]> {
  const found: string[] = [];

  async function walk(dirPath: string, depth: number): Promise<void> {
    const entries = await readdir(dirPath, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      const entryPath = path.join(dirPath, entry.name);

      if (entry.isDirectory()) {
        await walk(entryPath, depth + 1);
      } else if (entry.isFile() && entry.name === AGENTS_FILENAME && depth >= 1) {
        found.push(entryPath);
      }
    }
  }

  if (await fileExists(sourceRoot)) {
    await walk(sourceRoot, 0);
  }

  return found;
}

async function processAgentsFile(sourceAgentsPath: string, rootPath: string, rootRealPath: string): Promise<void> {
  const sourceRootPath = path.join(rootPath, SOURCE_ROOT_DIRNAME);
  const sourceRelativePath = path.relative(sourceRootPath, sourceAgentsPath);
  const targetAgentsPath = path.join(rootPath, sourceRelativePath);
  const targetRelativeToSourceRoot = path.relative(sourceRootPath, targetAgentsPath);
  if (!targetRelativeToSourceRoot || !targetRelativeToSourceRoot.startsWith('..')) {
    throw new Error(`[fill-instrtuctions] refusing to write inside ${SOURCE_ROOT_DIRNAME}: ${targetAgentsPath}`);
  }

  const targetDir = path.dirname(targetAgentsPath);
  const sourceDir = path.dirname(sourceAgentsPath);

  await mkdir(targetDir, { recursive: true });

  const sourceContent = await readFile(sourceAgentsPath, 'utf8');

  const state: InlineState = {
    rootRealPath,
    targetDir,
    sourceDir,
    includedByCanonicalPath: new Map<string, IncludedFile>(),
    usedAnchors: new Set<string>(),
  };

  const rewritten = await rewriteReferencesAndCollectIncludes(sourceContent, state);

  for (const canonicalPath of rewritten.discoveredIncludes) {
    await processIncludedFile(canonicalPath, state);
  }

  const includedSections = buildIncludedSections(state, rewritten.discoveredIncludes);
  const finalContent = `${rewritten.content}${includedSections}`;

  await writeFile(targetAgentsPath, finalContent, 'utf8');

  const targetClaudePath = path.join(targetDir, CLAUDE_FILENAME);
  await writeFile(targetClaudePath, finalContent, 'utf8');

  const targetAgentsRelativePath = toPosixPath(path.relative(rootPath, targetAgentsPath));
  const targetClaudeRelativePath = toPosixPath(path.relative(rootPath, targetClaudePath));

  console.log(
    `[fill-instrtuctions] wrote ${targetAgentsRelativePath} (inclusions: ${state.includedByCanonicalPath.size})`,
  );
  console.log(`[fill-instrtuctions] wrote ${targetClaudeRelativePath}`);
}

async function main(): Promise<void> {
  const rootPath = process.cwd();
  const rootRealPath = await realpath(rootPath);
  const sourceRootPath = path.join(rootPath, SOURCE_ROOT_DIRNAME);

  const sourceAgentsFiles = await getAgentsFilesUnderSource(sourceRootPath);
  sourceAgentsFiles.sort((a, b) => a.localeCompare(b));

  for (const sourceAgentsPath of sourceAgentsFiles) {
    await processAgentsFile(sourceAgentsPath, rootPath, rootRealPath);
  }

  if (sourceAgentsFiles.length === 0) {
    console.log('[fill-instrtuctions] no source AGENTS.md files found under .ai-instructions');
  }
}

main().catch((error: unknown) => {
  console.error('[fill-instrtuctions] failed');
  console.error(error);
  process.exitCode = 1;
});
