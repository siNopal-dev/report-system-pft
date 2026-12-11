
import { database, reportError } from './db.mjs';

try {
  process.loadEnvFile('.env.local');
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const db = database();

try {
  await db.connect();

  await db.query(`
    ALTER TABLE public.finishing_production
      ADD COLUMN IF NOT EXISTS production_quantity_2 NUMERIC NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS unit_2 TEXT NOT NULL DEFAULT 'Meter',
      ADD COLUMN IF NOT EXISTS production_quantity_3 NUMERIC NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS unit_3 TEXT NOT NULL DEFAULT 'Meter',
      ADD COLUMN IF NOT EXISTS production_quantities JSONB;
  `);

  await db.query(`
    UPDATE public.finishing_production
    SET production_quantities = jsonb_build_array(
      jsonb_build_object(
        'quantity', production_quantity,
        'unit', unit
      ),
      jsonb_build_object(
        'quantity', production_quantity_2,
        'unit', unit_2
      ),
      jsonb_build_object(
        'quantity', production_quantity_3,
        'unit', unit_3
      )
    )
    WHERE production_quantities IS NULL;
  `);

  console.log('BERHASIL: Database siap untuk jumlah produksi tambahan.');
} catch (error) {
  reportError(error);
} finally {
  await db.end();
}
