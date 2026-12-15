import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { database } from './db.mjs';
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
  if (!stdin.isTTY) throw Error('Jalankan perintah melalui terminal VS Code.');
  stdout.write(question);
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding('utf8');
  let value = '';

  return new Promise((resolve, reject) => {
    const finish = error => {
      stdin.off('data', read);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write('\n');
      if (error) reject(error);
      else resolve(value);
    };
    const read = chunk => {
      for (const character of chunk) {
        if (character === '\u0003') return finish(Error('Dibatalkan.'));
        if (character === '\r' || character === '\n') return finish();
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
  const mode = process.argv[2];
  const modes = {
    '--admin': { username: 'admin', role: 'admin', accessGroup: 'all' },
    '--ppc': { username: 'ppc001', role: 'user', accessGroup: 'all' },
    '--finishing': { username: 'fin001', role: 'user', accessGroup: 'finishing' },
    '--printing': { username: 'print001', role: 'user', accessGroup: 'printing' },
    '--resep': { username: 'resep001', role: 'user', accessGroup: 'resep' },
  };
  const config = modes[mode];
  if (!config || process.argv.length !== 3) {
    throw Error('Pilih jenis akun: --admin, --ppc, --finishing, --printing, atau --resep.');
  }

  const prompt = createInterface({ input: stdin, output: stdout });
  const fullName = (await prompt.question('Nama lengkap: ')).trim();
  const username = normalizeUsername(await prompt.question(`Username (${config.username}): `) || config.username);
  prompt.close();

  if (!fullName || fullName.length > 120) throw Error('Nama lengkap wajib diisi (maksimal 120 karakter).');
  if (username !== config.username || !validUsername(username)) {
    throw Error(`Username untuk pilihan ini harus ${config.username}.`);
  }

  const password = await secret('Password baru (minimal 5 karakter): ');
  if (password.length < 5) throw Error('Password minimal 5 karakter.');
  const confirm = await secret('Ulangi password: ');
  if (password !== confirm) throw Error('Password tidak sama.');

  const db = database();
  try {
    await db.query(
      `insert into public.ppc_users
        (full_name,username,password_hash,role,access_group,access_role,process_stage,is_active)
       values ($1,$2,$3,$4,$5,$5,null,true)`,
      [fullName, username, await hashPassword(password), config.role, config.accessGroup],
    );
  } finally {
    await db.end();
  }
  console.log(`Akun ${username} berhasil dibuat.`);
} catch (error) {
  if (error.code === '23505') console.error('Username sudah digunakan.');
  else console.error(error.message || 'Gagal membuat akun.');
  process.exitCode = 1;
}
