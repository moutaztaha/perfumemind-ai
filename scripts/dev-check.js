#!/usr/bin/env node
/**
 * PerfumeMind AI - Development Environment Validator
 * Run before starting services: node scripts/dev-check.js
 */
const { execSync } = require('child');
const fs = require('fs');
const path = require('path');

const RED = '\x1b[31m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const RESET = '\x1b[0m';

let errors = 0;
let warnings = 0;

function check(label, fn, critical = true) {
  try {
    fn();
    console.log(`${GREEN}✓${RESET} ${label}`);
  } catch (e) {
    const color = critical ? RED : YELLOW;
    const prefix = critical ? '✗' : '⚠';
    console.log(`${color}${prefix}${RESET} ${label}: ${e.message}`);
    if (critical) errors++; else warnings++;
  }
}

function assertDir(dir) {
  if (!fs.existsSync(dir)) throw new Error(`Directory not found: ${dir}`);
}

function assertFile(file, minSize = 0) {
  if (!fs.existsSync(file)) throw new Error(`File not found: ${file}`);
  const stats = fs.statSync(file);
  if (stats.size < minSize) throw new Error(`File too small: ${file}`);
}

console.log('PerfumeMind AI - Development Environment Check');
console.log('=============================================\n');

check('Root .env file exists', () => assertFile('.env'));
check('Git repository initialized', () => assertDir('.git'));
check('Node.js >= 20.0.0', () => {
  const v = process.version;
  const major = parseInt(v.split('.')[0].slice(1));
  if (major < 20) throw new Error(`Found ${v}, need >= 20`);
});
check('Frontend directory', () => assertDir('frontend'));
check('API Server directory', () => assertDir('api-server'));
check('AI Analysis Service directory', () => assertDir('ai-analysis-service'));
check('Search Service directory', () => assertDir('search-service'));
check('Image Service directory', () => assertDir('image-service'));
check('Crawler Service directory', () => assertDir('crawler-service'));

check('Frontend package.json', () => assertFile('frontend/package.json'));
check('API Server package.json', () => assertFile('api-server/package.json'));

// Check for dependency conflicts
check('No major dependency conflicts (manual check required)', () => {
  // Elasticsearch version mismatch is a known issue
  if (fs.existsSync('ai-analysis-service/package.json') &&
      fs.existsSync('search-service/package.json')) {
    const aiDeps = JSON.parse(fs.readFileSync('ai-analysis-service/package.json'));
    const searchDeps = JSON.parse(fs.readFileSync('search-service/package.json'));
    const aiElastic = aiDeps.dependencies['@elastic/elasticsearch'];
    const searchElastic = searchDeps.dependencies['@elastic/elasticsearch'];
    if (aiElastic !== searchElastic) {
      throw new Error(`ES version mismatch: ai-service=${aiElastic}, search=${searchElastic}`);
    }
  }
}, false);

check('Redis connection (if running)', () => {
  try {
    execSync('redis-cli ping', { stdio: 'ignore' });
  } catch {
    throw new Error('Redis not running (docker compose not started?)');
  }
}, false);

console.log('\n=============================================');
if (errors > 0) {
  console.log(`${RED}FAILED: ${errors} error(s), ${warnings} warning(s)${RESET}`);
  process.exit(1);
} else {
  console.log(`${GREEN}PASSED: ${warnings} warning(s)${RESET}`);
  process.exit(0);
}
