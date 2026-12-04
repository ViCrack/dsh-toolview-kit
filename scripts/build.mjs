#!/usr/bin/env node
/**
 * Builds lib/client.js from src/client-template.js + config/tools.json.
 *
 * DSH loads a browser plugin as one self-contained CJS handoff, so the tool
 * map is inlined at build time. Adding a tool therefore only means editing
 * config/tools.json and running `npm run build`.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const KINDS = new Set(['shell', 'mcp-shell', 'mcp-receipt', 'mcp-data', 'file-read', 'file-write', 'mcp']);
const PLACEHOLDER = '__TOOL_MAP_JSON__';
const REQUIRED_KEYS = {
  shell: ['commandKeys'],
  'mcp-shell': ['commandKeys'],
  'mcp-receipt': ['jobKeys'],
  'mcp-data': [],
  'file-read': [],
  'file-write': [],
  mcp: []
};

function fail(message) {
  console.error('[dsh-toolview-kit] build failed: ' + message);
  process.exit(1);
}

function loadTools() {
  const raw = readFileSync(join(root, 'config/tools.json'), 'utf8');
  let config;
  try {
    config = JSON.parse(raw);
  } catch (error) {
    fail('config/tools.json is not valid JSON: ' + error.message);
  }
  if (!config || typeof config !== 'object' || typeof config.tools !== 'object') {
    fail('config/tools.json must contain a "tools" object');
  }
  const tools = config.tools;
  const names = Object.keys(tools);
  if (names.length === 0) fail('config/tools.json lists no tools');
  for (const name of names) {
    const entry = tools[name];
    if (!entry || typeof entry !== 'object') fail('entry for ' + name + ' must be an object');
    if (!KINDS.has(entry.kind)) fail('entry ' + name + ' has unknown kind "' + entry.kind + '"');
    if (!/^[A-Za-z0-9_.:-]+$/.test(name)) fail('tool name "' + name + '" contains unsupported characters');
    for (const key of ['commandKeys', 'scriptKeys', 'pathKeys', 'queryKeys', 'targetKeys', 'jobKeys']) {
      if (entry[key] === undefined) continue;
      if (!Array.isArray(entry[key]) || entry[key].some((item) => typeof item !== 'string' || item === '')) {
        fail('entry ' + name + ' has invalid "' + key + '" (expected an array of non-empty strings)');
      }
    }
    for (const key of REQUIRED_KEYS[entry.kind]) {
      if (!Array.isArray(entry[key]) || entry[key].length === 0) {
        fail('entry ' + name + ' requires a non-empty "' + key + '"');
      }
    }
    if (entry.label !== undefined && typeof entry.label !== 'string') {
      fail('entry ' + name + ' has a non-string label');
    }
  }
  return tools;
}

function inlineMap(template, tools) {
  if (!template.includes(PLACEHOLDER)) fail('template is missing ' + PLACEHOLDER);
  const serialized = JSON.stringify(tools, null, 2).replace(/\n/g, '\n        ');
  const output = template.replace(PLACEHOLDER, () => serialized);
  if (output.includes(PLACEHOLDER)) fail('template still contains the placeholder after substitution');
  return output;
}

const tools = loadTools();
const template = readFileSync(join(root, 'src/client-template.js'), 'utf8');
const output = inlineMap(template, tools);
const target = join(root, 'lib/client.js');
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, output, 'utf8');
execFileSync(process.execPath, ['--check', target], { stdio: 'inherit' });
console.log('[dsh-toolview-kit] built ' + target + ' with ' + Object.keys(tools).length + ' tool view(s)');
