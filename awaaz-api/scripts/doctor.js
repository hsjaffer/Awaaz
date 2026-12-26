// scripts/doctor.js - Toolchain checker (Lab 1)
const { execSync } = require('node:child_process');
const net = require('node:net');

const run = (cmd) => {
  try {
    return execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return null;
  }
};

const open = (port) =>
  new Promise((resolve) => {
    const s = net.connect({ port, host: '127.0.0.1', timeout: 800 });
    s.on('connect', () => {
      s.destroy();
      resolve(true);
    });
    s.on('error', () => resolve(false));
    s.on('timeout', () => {
      s.destroy();
      resolve(false);
    });
  });

(async () => {
  const major = Number(process.versions.node.split('.')[0]);
  const rows = [
    ['Node.js 20+', major >= 20, process.version, true],
    ['npm', Boolean(run('npm -v')), run('npm -v'), true],
    ['git', Boolean(run('git --version')), run('git --version'), true],
    ['docker (optional)', Boolean(run('docker --version')), run('docker --version') || '', false],
    ['MongoDB :27017', await open(27017), '', false],
    ['Redis :6379 (optional fallback)', await open(6379), '', false],
    ['Kafka :9092 (optional fallback)', await open(9092), '', false],
  ];
  for (const [name, ok, info, required] of rows) {
    console.log(`${ok ? 'PASS' : required ? 'FAIL' : 'SKIP'}  ${name} ${info || ''}`);
  }
  process.exitCode = rows.some((r) => r[3] && !r[1]) ? 1 : 0;
})();
