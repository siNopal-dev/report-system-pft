
import {
  finishingMachines,
  finishingSections,
  finishingShifts,
  finishingUnits,
  validDate,
  allowedSections,
} from './finishing';

export function finishingWhere(
  params: URLSearchParams,
  user: {
    access_role: string;
    process_stage?: string | null;
  }
) {
  const from = params.get('from') || '';
  const to = params.get('to') || '';
  const section = params.get('section') || '';
  const machine = params.get('machine') || '';
  const shift = params.get('shift') || '';
  const unit = params.get('unit') || '';
  const kodeProduksi = params.get('kode_produksi') || '';

  if (
    (from && !validDate(from)) ||
    (to && !validDate(to)) ||
    (from && to && from > to) ||
    (section && !finishingSections.includes(section as never)) ||
    (machine &&
      !Object.values(finishingMachines).some((list) =>
        (list as readonly string[]).includes(machine)
      )) ||
    (section &&
      machine &&
      !(
        finishingMachines[
          section as keyof typeof finishingMachines
        ] as readonly string[]
      ).includes(machine)) ||
    (shift && !finishingShifts.includes(shift)) ||
    (unit && !finishingUnits.includes(unit)) ||
    kodeProduksi.length > 100
  ) {
    return null;
  }

  const parts = ['p.section = any($1::text[])'];
  const values: unknown[] = [allowedSections(user)];

  const filters: [string, string, string][] = [
    [from, 'p.production_date >=', 'date'],
    [to, 'p.production_date <=', 'date'],
    [section, 'p.section =', 'text'],
    [machine, 'p.machine =', 'text'],
    [shift, 'p.shift =', 'text'],
  ];

  for (const [value, column, cast] of filters) {
    if (value) {
      values.push(value);
      parts.push(`${column} $${values.length}::${cast}`);
    }
  }

  // Filter satuan: periksa seluruh kelompok produksi.
  if (unit) {
    values.push(unit);
    const parameter = `$${values.length}`;

    parts.push(`
      (
        exists (
          select 1
          from jsonb_array_elements(
            coalesce(p.production_quantities, '[]'::jsonb)
          ) as pq(item)
          where pq.item ->> 'unit' = ${parameter}
        )
        or (
          coalesce(
            jsonb_array_length(
              coalesce(p.production_quantities, '[]'::jsonb)
            ),
            0
          ) = 0
          and (
            p.unit = ${parameter}
            or p.unit_2 = ${parameter}
            or p.unit_3 = ${parameter}
          )
        )
      )
    `);
  }

  // Filter kode produksi: periksa seluruh kelompok produksi.
  if (kodeProduksi) {
    values.push(`%${kodeProduksi}%`);
    const parameter = `$${values.length}`;

    parts.push(`
      (
        exists (
          select 1
          from jsonb_array_elements(
            coalesce(p.production_quantities, '[]'::jsonb)
          ) as pq(item)
          where pq.item ->> 'kode_produksi'
            ilike ${parameter}
        )
        or (
          coalesce(
            jsonb_array_length(
              coalesce(p.production_quantities, '[]'::jsonb)
            ),
            0
          ) = 0
          and p.kode_produksi ilike ${parameter}
        )
      )
    `);
  }

  return {
    sql: parts.join(' and '),
    values,
  };
}
