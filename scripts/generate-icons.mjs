// Membuat ikon PWA dari app/icon.png.
// Jalankan: npm run icons
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';

const SOURCE = 'app/icon.png';
const OUT_DIR = 'public/icons';
const BACKGROUND = '#ffffff';

async function main() {
  await mkdir(OUT_DIR, { recursive: true });

  const source = sharp(SOURCE).flatten({ background: BACKGROUND });

  // Ikon standar (any).
  await source
    .clone()
    .resize(192, 192, { fit: 'cover' })
    .png({ compressionLevel: 9 })
    .toFile(`${OUT_DIR}/icon-192.png`);

  await source
    .clone()
    .resize(512, 512, { fit: 'cover' })
    .png({ compressionLevel: 9 })
    .toFile(`${OUT_DIR}/icon-512.png`);

  // Ikon maskable: logo diberi ruang aman ±20% di semua sisi.
  const size = 512;
  const inner = Math.round(size * 0.68);
  const logo = await source
    .clone()
    .resize(inner, inner, { fit: 'contain', background: BACKGROUND })
    .png()
    .toBuffer();

  await sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: BACKGROUND,
    },
  })
    .composite([
      {
        input: logo,
        left: Math.round((size - inner) / 2),
        top: Math.round((size - inner) / 2),
      },
    ])
    .png({ compressionLevel: 9 })
    .toFile(`${OUT_DIR}/maskable-512.png`);

  // Ikon iOS (Next.js memakai app/apple-icon.png).
  await source
    .clone()
    .resize(180, 180, { fit: 'cover' })
    .png({ compressionLevel: 9 })
    .toFile('app/apple-icon.png');

  console.log('Ikon PWA dibuat di', OUT_DIR, 'dan app/apple-icon.png');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
