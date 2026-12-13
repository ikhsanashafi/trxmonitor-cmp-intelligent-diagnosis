// scripts/generate-key.js
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function usage() {
  console.log(`
Usage:
  node generate-key.js [--print] [--write] [--force] [--env PATH]

Options:
  --print        : (default) just print the generated key to stdout
  --write        : write "ENCRYPTION_KEY=..." into a .env file (see --env)
  --force        : when used with --write, overwrite existing .env
  --env PATH     : path to env file to write (default: .env in project root)
Examples:
  node generate-key.js            (prints key)
  node generate-key.js --print
  node generate-key.js --write    (creates .env, refuses if exists)
  node generate-key.js --write --force
  node generate-key.js --write --env .env.local
`);
}

function genKey(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex'); // 32 bytes -> 64 hex chars (good)
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    usage();
    process.exit(0);
  }

  const doPrint = args.length === 0 || args.includes('--print');
  const doWrite = args.includes('--write');
  const force = args.includes('--force');
  const envPathArgIndex = args.indexOf('--env');
  const envFile = envPathArgIndex !== -1 ? args[envPathArgIndex + 1] : '.env';
  const absEnvPath = path.resolve(process.cwd(), envFile);

  const key = genKey(32); // 32 bytes = 256 bit

  if (doPrint && !doWrite) {
    console.log(key);
    console.log('\n(Use --write to automatically save to .env)');
    process.exit(0);
  }

  if (doWrite) {
    // prepare content: preserve existing .env lines except ENCRYPTION_KEY if force/overwrite
    let existing = null;
    try { existing = fs.readFileSync(absEnvPath, 'utf8'); } catch (e) { existing = null; }

    if (existing && !force) {
      console.error(`ERROR: env file already exists at ${absEnvPath}. Use --force to overwrite or choose --env <path>.`);
      process.exit(2);
    }

    // If existing and force, remove any existing ENCRYPTION_KEY line
    let newContent = '';
    if (existing && force) {
      const filtered = existing
        .split(/\r?\n/)
        .filter(line => !/^ENCRYPTION_KEY\s*=/.test(line))
        .join('\n')
        .trim();
      newContent = filtered.length ? filtered + '\n' : '';
    }

    newContent += `ENCRYPTION_KEY=${key}\n`;
    fs.writeFileSync(absEnvPath, newContent, { mode: 0o600 }); // owner read/write
    console.log(`OK: Written ENCRYPTION_KEY to ${absEnvPath}`);
    console.log(`Key: ${key}`);
    process.exit(0);
  }

  // fallback: print
  console.log(key);
  process.exit(0);
}

main().catch(err => {
  console.error('Unexpected error:', err);
  process.exit(1);
});
