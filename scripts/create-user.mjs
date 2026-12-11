
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { database, reportError } from './db.mjs';
import {
  hashPassword,
  normalizeUsername,
  validUsername,
} from '../lib/password.mjs';

try {
  process.loadEnvFile('.env.local');
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

function secret(question) {
  if (!stdin.isTTY) {
    throw Error('Jalankan perintah melalui terminal VS Code.');
  }

  stdout.write(question);
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding('utf8');

  let value = '';

  return new Promise((resolve, reject) => {
    const finish = (error) => {
      stdin.off('data', read);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write('\n');

      if (error) reject(error);
      else resolve(value);
    };

    const read = (chunk) => {
      for (const character of chunk) {
        if (character === '\u0003') {
          finish(Error('Dibatalkan.'));
          return;
        }

        if (character === '\r' || character === '\n') {
          finish();
          return;
        }

        if (character === '\u007f' || character === '\b') {
          if (value.length) {
            value = value.slice(0, -1);
            stdout.write('\b \b');
          }
        } else if (character >= ' ' && value.length < 256) {
          value += character;
          stdout.write('*');
        }
      }
    };

    stdin.on('data', read);
  });
}

try {
  const mode = process.argv.slice(2);

  if (mode.length !== 1 || !['--admin', '--ppc', '--finishing'].includes(mode[0])) {
    throw Error('Jenis akun belum ditentukan.');
  }

  const prompt = createInterface({ input: stdin, output: stdout });
  const username = normalizeUsername(await prompt.question('Username: '));
  prompt.close();

  const expectedUsername = {
    '--admin': 'admin',
    '--ppc': 'ppc001',
    '--finishing': 'fin001',
  }[mode[0]];

  if (username !== expectedUsername) {
    throw Error(`Username harus ${expectedUsername.toUpperCase()}.`);
  }

  if (!validUsername(username)) {
    throw Error('Format username tidak valid.');
  }

  const password = await secret('Password baru (minimal 5 karakter): ');
  if (password.length < 5) throw Error('Password minimal 5 karakter.');

  const confirm = await secret('Ulangi password: ');
  if (password !== confirm) throw Error('Password tidak sama.');

  const accessRole = mode[0] === '--finishing' ? 'finishing' : 'all';
  const isAdmin = mode[0] === '--admin';

  const db = database();

  try {
    await db.connect();

    await db.query(
      `INSERT INTO public.ppc_users
        (username, password_hash, access_role, process_stage, is_admin)
       VALUES ($1, $2, $3, NULL, $4)`,
      [username, await hashPassword(password), accessRole, isAdmin],
    );
  } finally {
    await db.end();
  }

  console.log(`Akun ${username.toUpperCase()} berhasil dibuat.`);
} catch (error) {
  if (error.code === '23505') {
    console.error('Username sudah digunakan.');
  } else if (error.code) {
    reportError(error);
  } else {
    console.error(error.message);
  }

  process.exitCode = 1;
}
