import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

const server = spawn(npmCmd, ['--prefix', path.join(root, 'server'), 'run', 'dev'], {
  stdio: 'inherit',
  shell: isWin,
});

const client = spawn(npmCmd, ['--prefix', path.join(root, 'client'), 'run', 'dev'], {
  stdio: 'inherit',
  shell: isWin,
});

function shutdown() {
  server.kill();
  client.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
