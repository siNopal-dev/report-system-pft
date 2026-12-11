
import { database } from './db.mjs';

try {
  process.loadEnvFile('.env.local');

  const db = database();

  await db.connect();

  const result = await db.query('SELECT NOW() AS waktu');

  console.log('KONEKSI DATABASE BERHASIL!');
  console.log('Waktu database:', result.rows[0].waktu);

  await db.end();
} catch (error) {
  console.error('KONEKSI DATABASE GAGAL!');
  console.error('Penyebab:', error.message);
  process.exitCode = 1;
}
