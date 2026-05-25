import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const envPath = path.resolve('.env');
const examplePath = path.resolve('.env.example');
const defaultModel = 'gemini-3-flash-preview';

function redact(value) {
  if (!value) return '<empty>';
  if (value.length <= 8) return '<redacted>';
  return `${value.slice(0, 4)}…${value.slice(-4)}`;
}

function setEnvValue(text, key, value) {
  const escaped = value.replace(/\r?\n/g, '');
  const line = `${key}=${escaped}`;
  const lines = text.split(/\r?\n/);
  let updated = false;
  const nextLines = lines.map((current) => {
    if (!updated && current.startsWith(`${key}=`)) {
      updated = true;
      return line;
    }
    return current;
  });
  if (!updated) nextLines.push(line);
  return `${nextLines.filter((current, index) => index < nextLines.length - 1 || current !== '').join('\n')}\n`;
}

async function promptHidden(question) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error('Interactive TTY is required so the API key is not echoed into shell history or logs.');
  }

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  rl.stdoutMuted = true;
  const originalWrite = rl._writeToOutput;
  rl._writeToOutput = function writeToOutput(stringToWrite) {
    if (rl.stdoutMuted) {
      if (stringToWrite.includes('\n') || stringToWrite.includes('\r')) {
        rl.output.write(stringToWrite);
      } else {
        rl.output.write('*');
      }
    } else {
      originalWrite.call(rl, stringToWrite);
    }
  };

  try {
    return await new Promise((resolve) => {
      rl.question(question, (answer) => {
        rl.close();
        process.stdout.write('\n');
        resolve(answer.trim());
      });
    });
  } finally {
    rl.stdoutMuted = false;
  }
}

function ensureSafeKey(key) {
  if (!key) throw new Error('GEMINI_API_KEY is empty.');
  if (/replace-with|your-|example|placeholder/i.test(key)) {
    throw new Error('GEMINI_API_KEY still looks like a placeholder.');
  }
  if (!/^AIza[0-9A-Za-z_-]{20,}$/.test(key)) {
    console.warn('warn: key does not match the usual Gemini API key prefix/pattern; writing it anyway for verification.');
  }
}

const key = await promptHidden('Paste rotated GEMINI_API_KEY (hidden, not printed): ');
ensureSafeKey(key);

let envText = '';
if (fs.existsSync(envPath)) {
  envText = fs.readFileSync(envPath, 'utf8');
} else if (fs.existsSync(examplePath)) {
  envText = fs.readFileSync(examplePath, 'utf8');
} else {
  envText = `PORT=8200\nGEMINI_MODEL=${defaultModel}\n`;
}

envText = setEnvValue(envText, 'GEMINI_API_KEY', key);
envText = setEnvValue(envText, 'GEMINI_MODEL', defaultModel);
fs.writeFileSync(envPath, envText, { encoding: 'utf8', mode: 0o600 });
try { fs.chmodSync(envPath, 0o600); } catch (_) {}

console.log(`ok: wrote .env with GEMINI_API_KEY=${redact(key)} and GEMINI_MODEL=${defaultModel}`);
console.log('next: npm run check:gemini');
