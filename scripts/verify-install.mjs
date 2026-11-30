#!/usr/bin/env node
/**
 * Checks that this checkout is wired into a DSH desktop profile the way the
 * README describes: dependency entry, bundle entry, and a resolvable
 * node_modules path pointing at this repository.
 *
 * Usage: node scripts/verify-install.mjs [profile=desktop]
 */
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const profile = process.argv[2] || 'desktop';
const profileRoot = join(homedir(), '.dsh', 'profiles', profile);
const failures = [];

function check(label, condition, detail) {
  if (condition) {
    console.log('ok   ' + label);
  } else {
    console.log('FAIL ' + label + (detail ? ' — ' + detail : ''));
    failures.push(label);
  }
}

const profileJsonPath = join(profileRoot, 'package.json');
if (!existsSync(profileJsonPath)) {
  console.error('profile not found: ' + profileJsonPath);
  process.exit(1);
}
const profileJson = JSON.parse(readFileSync(profileJsonPath, 'utf8'));
const dependency = profileJson.dependencies && profileJson.dependencies['dsh-shell-terminal-card'];
const bundles = (profileJson.dsh && profileJson.dsh.profile && profileJson.dsh.profile.bundles) || [];

check('profile lists dsh-shell-terminal-card in dependencies', Boolean(dependency), String(dependency));
check('profile loads dsh-shell-terminal-card as a bundle', bundles.includes('dsh-shell-terminal-card'));

const entry = join(profileRoot, 'node_modules', 'dsh-shell-terminal-card');
check('node_modules entry exists', existsSync(entry), entry);
if (existsSync(entry)) {
  const resolved = realpathSync(entry);
  check('node_modules entry points at this checkout', resolve(resolved) === resolve(repoRoot), resolved);
  check('client bundle is present', existsSync(join(entry, 'lib', 'client.js')));
  check('bundle patch is present', existsSync(join(entry, 'cordis.patch.yml')));
}

const tools = JSON.parse(readFileSync(join(repoRoot, 'config/tools.json'), 'utf8')).tools;
check('tool map is not empty', Object.keys(tools).length > 0, Object.keys(tools).length + ' tools');

if (failures.length > 0) {
  console.error('\n' + failures.length + ' check(s) failed.');
  process.exit(1);
}
console.log('\ninstall looks correct for profile "' + profile + '".');
