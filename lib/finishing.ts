export const finishingMachines = {
  'Bakar Bulu': ['Mesin 1', 'Mesin 2'],
  Stenter: ['Yamuna', 'Mikwang I', 'Mikwang II'],
  'Desizing/Washing': ['Xian Lian', 'Panon', 'Haspel'],
  Calendar: ['Sando', 'Wakayama', 'Ramish'],
} as const;

export type FinishingSection = keyof typeof finishingMachines;

export const finishingSections = Object.keys(
  finishingMachines
) as FinishingSection[];

export const finishingShifts = ['Shift 1', 'Shift 2', 'Shift 3'];
export const finishingUnits = ['Kodi', 'Meter', 'Potong'];

export const finishingIssues = [
  'Tidak Ada',
  'Kebersihan',
  'Sambung Kain',
  'Kerusakan Mesin',
  'Tunggu Air',
  'Tunggu Sangan',
  'Bikin Obat',
  'Istirahat',
  'Sholat',
  'Lain Lain',
];

export type FinishingIssue = {
  issue: string;
  lost_minutes: number | null;
  notes: string;
};

export type ProductionQuantity = {
  quantity: number;
  unit: string;
  kode_produksi: string;
  kode_global: string;
  konstruksi: string;
  notes: string;
  /** Retained when reading older rows that used description. */
  description?: string;
};

export type FinishingData = {
  id: string;
  production_date: string;
  section: FinishingSection;
  machine: string;
  shift: string;
  production_quantity: number;
  unit: string;
  production_quantity_2: number;
  unit_2: string;
  production_quantity_3: number;
  unit_3: string;
  kode_produksi: string;
  kode_global: string;
  production_quantities?: ProductionQuantity[];
  machine_speed: number;
  issue: string;
  issues: FinishingIssue[];
  notes: string;
  created_at: string;
};

type AccessUser = {
  access_role?: string | null;
  access_group?: string | null;
  process_stage?: string | null;
};

function accessGroup(user: AccessUser) {
  return user.access_group || user.access_role || '';
}

export function finishingAllowed(user: AccessUser) {
  const group = accessGroup(user);
  return (
    group === 'all' ||
    group === 'finishing' ||
    (group === 'process' &&
      [
        'Bakar Bulu',
        'Stenter',
        'Desizing / Washing',
        'Calender',
      ].includes(user.process_stage || ''))
  );
}

export function allowedSections(user: AccessUser): FinishingSection[] {
  if (accessGroup(user) !== 'process') return finishingSections;

  const stage =
    user.process_stage === 'Desizing / Washing'
      ? 'Desizing/Washing'
      : user.process_stage === 'Calender'
        ? 'Calendar'
        : user.process_stage;

  return finishingSections.filter((section) => section === stage);
}

export function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function asText(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.length <= maxLength;
}

export function validateFinishing(raw: unknown) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;

  const data = raw as Record<string, unknown>;
  const section = data.section as FinishingSection;
  const speed = Number(data.machine_speed);

  const rawQuantities = Array.isArray(data.production_quantities)
    ? data.production_quantities
    : [
        {
          quantity: data.production_quantity,
          unit: data.unit,
          kode_produksi: data.kode_produksi,
          kode_global: data.kode_global ?? '',
          konstruksi: data.konstruksi ?? '',
          notes: data.notes,
        },
        {
          quantity: data.production_quantity_2,
          unit: data.unit_2,
          kode_produksi: '',
          kode_global: '',
          konstruksi: '',
          notes: '',
        },
        {
          quantity: data.production_quantity_3,
          unit: data.unit_3,
          kode_produksi: '',
          kode_global: '',
          konstruksi: '',
          notes: '',
        },
      ];

  if (rawQuantities.length < 1 || rawQuantities.length > 500) return null;

  const production_quantities: ProductionQuantity[] = [];

  for (let index = 0; index < rawQuantities.length; index += 1) {
    const item = rawQuantities[index];
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;

    const row = item as Record<string, unknown>;
    const quantity = Number(row.quantity);
    const unit = String(row.unit ?? '');
    const kodeProduksi = row.kode_produksi ?? (index === 0 ? data.kode_produksi : '');
    const kodeGlobal = row.kode_global ?? (index === 0 ? data.kode_global ?? '' : '');
    const konstruksi = row.konstruksi ?? '';
    const notes = row.notes ?? row.description ?? '';

    if (
      !Number.isFinite(quantity) ||
      quantity < 0 ||
      quantity > 1e9 ||
      !finishingUnits.includes(unit) ||
      !asText(kodeProduksi, 100) ||
      !asText(kodeGlobal, 100) ||
      !asText(konstruksi, 500) ||
      !konstruksi.trim() ||
      !asText(notes, 1000)
    ) {
      return null;
    }

    production_quantities.push({
      quantity,
      unit,
      kode_produksi: kodeProduksi.trim(),
      kode_global: kodeGlobal.trim(),
      konstruksi: konstruksi.trim(),
      notes: notes.trim(),
    });
  }

  if (!Array.isArray(data.issues) || data.issues.length < 1 || data.issues.length > 30) {
    return null;
  }

  const issues: FinishingIssue[] = [];

  for (const item of data.issues) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    const row = item as Record<string, unknown>;

    if (!finishingIssues.includes(String(row.issue))) return null;

    const minutes =
      row.lost_minutes === '' || row.lost_minutes === null || row.lost_minutes === undefined
        ? null
        : Number(row.lost_minutes);
    const issueNotes = row.notes ?? '';

    if (
      (minutes !== null &&
        (!Number.isInteger(minutes) || minutes < 0 || minutes > 1440)) ||
      !asText(issueNotes, 1000)
    ) {
      return null;
    }

    issues.push({
      issue: String(row.issue),
      lost_minutes: minutes,
      notes: issueNotes.trim(),
    });
  }

  if (issues.reduce((sum, row) => sum + (row.lost_minutes ?? 0), 0) > 1440) {
    return null;
  }

  if (
    !validDate(data.production_date) ||
    !finishingSections.includes(section) ||
    !finishingMachines[section].includes(data.machine as never) ||
    !finishingShifts.includes(String(data.shift)) ||
    data.machine_speed === '' ||
    data.machine_speed === null ||
    !Number.isFinite(speed) ||
    speed < 0 ||
    speed > 1e9
  ) {
    return null;
  }

  const first = production_quantities[0];
  const second = production_quantities[1];
  const third = production_quantities[2];

  return {
    production_date: data.production_date,
    section,
    machine: String(data.machine),
    shift: String(data.shift),
    production_quantity: first.quantity,
    unit: first.unit,
    production_quantity_2: second?.quantity ?? 0,
    unit_2: second?.unit ?? first.unit,
    production_quantity_3: third?.quantity ?? 0,
    unit_3: third?.unit ?? first.unit,
    kode_produksi: first.kode_produksi,
    kode_global: first.kode_global,
    production_quantities,
    machine_speed: speed,
    issue: issues[0].issue,
    issues,
    notes: first.notes,
  };
}
