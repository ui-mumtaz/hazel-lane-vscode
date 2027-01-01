// Sends a prompt file to the AI and shows every step: node ask.mjs prompts/01-home.md
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const [file, mode] = process.argv.slice(2);
const SESSION = '.ask-session';
const commands = ['npm run build', 'npm test', 'npm run test', 'npm run test:server', 'npx ng test', 'node --test', 'node --check', 'git diff', 'git status'];

const args = ['-p', '--model', 'sonnet', '--verbose', '--output-format', 'stream-json'];
args.push('--setting-sources', '', '--strict-mcp-config', '--permission-mode', 'acceptEdits');
args.push('--system-prompt', '"You are a careful Angular developer. You work in the current folder."');
args.push('--tools', 'Read,Write,Edit,Glob,Grep,Bash', '--allowedTools');
args.push(...commands.map((c) => `"Bash(${c}:*)"`));
if (mode !== 'new' && existsSync(SESSION)) args.push('--resume', readFileSync(SESSION, 'utf8'));

const color = (n, text) => `\x1b[${n}m${text}\x1b[0m`;
const short = (path = '') => path.replaceAll('\\', '/').split('/hazel-lane/').pop();
const begin = Date.now();
const steps = {};

/** breaks long lines between two words */
function wrap(text) {
  const width = (process.stdout.columns ?? 100) - 2;
  return text.split('\n').map((line) => {
    let used = 0;
    return line.split(' ').map((word) => {
      const next = used && used + word.length + 1 > width;
      used = next ? word.length : used + word.length + (used ? 1 : 0);
      return next ? '\n' + word : word;
    }).join(' ').replaceAll(' \n', '\n');
  }).join('\n');
}

const ai = spawn('claude', args.map((a) => (a === '' ? '""' : a)), { shell: true, env: { ...process.env, CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1' } });
ai.stdin.end(readFileSync(file, 'utf8'));
ai.stderr.pipe(process.stderr);
console.log(color(36, `Prompt: ${file}\n`));

let rest = '';
ai.stdout.on('data', (data) => {
  const lines = (rest + data).split('\n');
  rest = lines.pop();
  for (const line of lines.filter(Boolean)) show(JSON.parse(line));
});

function show(message) {
  if (message.type === 'assistant')
    for (const part of message.message.content) {
      if (part.type === 'text') console.log('\n' + wrap(part.text.trim()) + '\n');
      if (part.type === 'tool_use') {
        steps[part.id] = part.name;
        console.log(color(32, '● ' + part.name.padEnd(6)), step(part));
      }
    }
  if (message.type === 'user' && Array.isArray(message.message.content))
    for (const part of message.message.content)
      if (part.is_error) console.log(color(31, `  ✗ ${steps[part.tool_use_id]}: not allowed, or an error`));
  if (message.type === 'result') {
    writeFileSync(SESSION, message.session_id);
    console.log(color(36, `\nFinished after ${Math.round((Date.now() - begin) / 1000)} seconds`));
  }
}

function step({ name, input }) {
  if (name === 'Bash') return input.command.split('\n')[0].slice(0, (process.stdout.columns ?? 100) - 12);
  if (name === 'Write') return `${short(input.file_path)}  ${color(32, '+' + input.content.split('\n').length)}`;
  if (name === 'Edit') return `${short(input.file_path)}  ${color(32, '+' + input.new_string.split('\n').length)} ${color(31, '-' + input.old_string.split('\n').length)}`;
  return short(input.file_path ?? input.pattern ?? '');
}
