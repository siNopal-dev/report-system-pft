
export const finishingMachines = {
  'Bakar Bulu': ['Mesin 1', 'Mesin 2'],
  'Washing': ['Xian Lian', 'Panon', 'Haspel'],
  'Stenter': ['Yamuna', 'Mikwang I', 'Mikwang II'],
  'Calendar': ['Sando', 'Wakayama', 'Ramish'],
} as const;

export type FinishingSection = keyof typeof finishingMachines;

export const finishingSections = Object.keys(
  finishingMachines
) as FinishingSection[];

export const finishingShifts = [
  'Shift 1',
  'Shift 2',
  'Shift 3',
];

export const finishingUnits = [
  'Meter',
  'Kodi',
  'Potong',
];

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
};

export type ProductionQuantity = {
  quantity: number;
  unit: string;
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
  production_quantities?: ProductionQuantity[];
  machine_speed: number;
  issue: string;
  issues: FinishingIssue[];
  notes: string;
  created_at: string;
};

export function finishingAllowed(user: {
  access_role: string;
  process_stage?: string | null;
}) {
  return (
    user.access_role === 'all' ||
    user.access_role === 'finishing' ||
    (
      user.access_role === 'process' &&
      [
        'Bakar Bulu',
        'Stenter',
        'Desizing / Washing',
        'Calender',
      ].includes(user.process_stage || '')
    )
  );
}

export function allowedSections(user: {
  access_role: string;
  process_stage?: string | null;
}): FinishingSection[] {
  if (user.access_role !== 'process') {
    return finishingSections;
  }

  const stage =
    user.process_stage === 'Desizing / Washing'
      ? 'Desizing/Washing'
      : user.process_stage === 'Calender'
        ? 'Calendar'
        : user.process_stage;

  return finishingSections.filter(
    section => section === stage
  );
}

export function validDate(value: unknown): value is string {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return false;
  }

  const date = new Date(value + 'T00:00:00Z');

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

export function validateFinishing(raw: unknown) {
  if (
    !raw ||
    typeof raw !== 'object' ||
    Array.isArray(raw)
  ) {
    return null;
  }

  const data = raw as Record<string, unknown>;
  const section = data.section as FinishingSection;
  const speed = Number(data.machine_speed);

  let quantities: ProductionQuantity[] = [];

  if (Array.isArray(data.production_quantities)) {
    if (
      data.production_quantities.length < 1 ||
      data.production_quantities.length > 100
    ) {
      return null;
    }

    for (const item of data.production_quantities) {
      if (
        !item ||
        typeof item !== 'object' ||
        Array.isArray(item)
      ) {
        return null;
      }

      const row = item as Record<string, unknown>;
      const value = Number(row.quantity);
      const unit = String(row.unit ?? '');
      const description = String(row.description ?? '').trim();

      if (
        !Number.isFinite(value) ||
        value < 0 ||
        value > 1e9 ||
        !finishingUnits.includes(unit) ||
        description.length > 100
      ) {
        return null;
      }

      quantities.push({
        quantity: value,
        unit,
        description,
      });
    }
  } else {
    const oldValues = [
      {
        quantity: data.production_quantity,
        unit: data.unit,
      },
      {
        quantity: data.production_quantity_2,
        unit: data.unit_2,
      },
      {
        quantity: data.production_quantity_3,
        unit: data.unit_3,
      },
    ];

    for (const item of oldValues) {
      const value =
        item.quantity === '' || item.quantity == null
          ? 0
          : Number(item.quantity);

      const unit = String(item.unit ?? 'Meter');

      if (
        !Number.isFinite(value) ||
        value < 0 ||
        value > 1e9 ||
        !finishingUnits.includes(unit)
      ) {
        return null;
      }

      quantities.push({
        quantity: value,
        unit,
        description: '',
      });
    }
  }

  if (
    !Array.isArray(data.issues) ||
    data.issues.length < 1 ||
    data.issues.length > 30
  ) {
    return null;
  }

  const issues: FinishingIssue[] = [];

  for (const item of data.issues) {
    if (
      !item ||
      typeof item !== 'object' ||
      Array.isArray(item)
    ) {
      return null;
    }

    const row = item as Record<string, unknown>;

    if (!finishingIssues.includes(String(row.issue))) {
      return null;
    }

    const minutes =
      row.lost_minutes === '' ||
      row.lost_minutes === null ||
      row.lost_minutes == null
        ? null
        : Number(row.lost_minutes);

    if (
      minutes !== null &&
      (
        !Number.isInteger(minutes) ||
        minutes < 0 ||
        minutes > 1440
      )
    ) {
      return null;
    }

    issues.push({
      issue: String(row.issue),
      lost_minutes: minutes,
    });
  }

  if (
    issues.reduce(
      (sum, row) => sum + (row.lost_minutes ?? 0),
      0
    ) > 1440
  ) {
    return null;
  }

  if (
    !validDate(data.production_date) ||
    !finishingSections.includes(section) ||
    !finishingMachines[section].includes(data.machine as never) ||
    !finishingShifts.includes(String(data.shift)) ||
    data.machine_speed === '' ||
    data.machine_speed == null ||
    !Number.isFinite(speed) ||
    speed < 0 ||
    speed > 1e9 ||
    typeof data.notes !== 'string' ||
    data.notes.length > 1000
  ) {
    return null;
  }

  return {
    production_date: data.production_date,
    section,
    machine: String(data.machine),
    shift: String(data.shift),
    production_quantity: quantities[0]?.quantity ?? 0,
    unit: quantities[0]?.unit ?? 'Meter',
    production_quantity_2: quantities[1]?.quantity ?? 0,
    unit_2: quantities[1]?.unit ?? 'Meter',
    production_quantity_3: quantities[2]?.quantity ?? 0,
    unit_3: quantities[2]?.unit ?? 'Meter',
    production_quantities: quantities,
    machine_speed: speed,
    issue: issues[0].issue,
    issues,
    notes: data.notes.trim(),
  };
}
