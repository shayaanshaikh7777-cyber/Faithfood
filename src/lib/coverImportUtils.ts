import { BuildingInfo, CoverPackageRecord } from '@/types/faithfood';

export type CoverDateStatus = 'Upcoming' | 'In Azizia' | 'Departed' | 'In Madinah / Ziyarat';

export function getCoverDateStatus(
  cover: CoverPackageRecord,
  todayStr: string = new Date().toISOString().slice(0, 10)
): CoverDateStatus {
  if (cover.awayMadinah) return 'In Madinah / Ziyarat';
  if (cover.arrivalDate && todayStr < cover.arrivalDate) return 'Upcoming';
  if (cover.departureDate && todayStr > cover.departureDate) return 'Departed';
  return 'In Azizia';
}

/**
 * Automatically recalculates `activeHajjis` for Building #01-#30 using `In Azizia` Cover IDs.
 * Buildings that have Cover IDs in `coverPackages` get the exact sum of `In Azizia` pax;
 * buildings without any Cover IDs keep their existing headcount (or 0 if `awayMadinah`).
 */
export function recomputeBuildingHeadcounts(
  buildings: BuildingInfo[],
  coverPackages: CoverPackageRecord[],
  todayStr: string = new Date().toISOString().slice(0, 10)
): BuildingInfo[] {
  return buildings.map((b) => {
    const bCovers = coverPackages.filter((c) => c.buildingNo === b.buildingNo);
    if (bCovers.length === 0) return b;
    const activeInAzizia = bCovers
      .filter((c) => getCoverDateStatus(c, todayStr) === 'In Azizia')
      .reduce((sum, c) => sum + Math.max(0, Number(c.groupSize || 0)), 0);
    return {
      ...b,
      activeHajjis: activeInAzizia,
    };
  });
}

function normalizeDateString(raw: unknown): string | undefined {
  if (raw === null || raw === undefined) return undefined;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    // Excel serial date number (days since 1899-12-30)
    const utcDays = Math.floor(raw - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  const s = String(raw).trim();
  if (!s) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (dmy) {
    const day = dmy[1].padStart(2, '0');
    const month = dmy[2].padStart(2, '0');
    const year = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    return `${year}-${month}-${day}`;
  }
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return undefined;
}

function extractBuildingNo(raw: unknown): number {
  const m = String(raw ?? '').match(/\d+/);
  const n = m ? Number(m[0]) : 1;
  return Math.min(30, Math.max(1, n));
}

function mapObjectRowToCover(
  row: Record<string, unknown>,
  idx: number
): CoverPackageRecord | null {
  const entries = Object.entries(row).map(([k, v]) => [
    k.toLowerCase().replace(/[^a-z0-9]/g, ''),
    v,
  ] as const);

  const pick = (...keys: string[]): unknown => {
    for (const k of keys) {
      const found = entries.find(([ek]) => ek === k || ek.includes(k));
      if (found && found[1] !== undefined && String(found[1]).trim() !== '') {
        return found[1];
      }
    }
    return undefined;
  };

  const coverRaw = pick('coverid', 'coverno', 'covernumber', 'cover', 'id');
  const nameRaw = pick('headpilgrim', 'pilgrimname', 'headname', 'name', 'leader');
  const paxRaw = pick('pax', 'people', 'groupsize', 'hajjis', 'count', 'members');
  const bldgRaw = pick('buildingno', 'building', 'bldg', 'bldgno');
  const arrRaw = pick('arrivaldate', 'arrival', 'checkin', 'arr');
  const depRaw = pick('departuredate', 'departure', 'checkout', 'dep');

  if (!coverRaw && !nameRaw) return null;

  const coverId = String(coverRaw || `COV-IMP-${idx + 1}`).trim().toUpperCase();
  const headName = String(nameRaw || 'Pilgrim Group').trim();
  const groupSize = Math.max(1, Number(String(paxRaw ?? '1').replace(/[^\d]/g, '')) || 1);
  const buildingNo = extractBuildingNo(bldgRaw ?? 1);
  const arrivalDate = normalizeDateString(arrRaw);
  const departureDate = normalizeDateString(depRaw);

  return {
    coverId,
    headName,
    buildingNo,
    groupSize,
    packageType: '₹42,000 India Booking',
    paymentStatus: 'Paid',
    tiffinStatus: 'Issued',
    arrivalDate,
    departureDate,
    awayMadinah: false,
  };
}

function parsePdfTextLines(text: string): CoverPackageRecord[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const results: CoverPackageRecord[] = [];
  const seen = new Set<string>();

  for (const line of lines) {
    // Match lines containing a Cover ID (e.g., COV-2601, IN-45821, MH-1029, or 4-8 digit cover code)
    const covMatch = line.match(/\b([A-Z]{2,5}[-/]?\d{3,6}|\d{5,8})\b/i);
    if (!covMatch) continue;
    if (/cover\s*id|pilgrim|arrival|departure|building/i.test(line)) continue;

    const coverId = covMatch[1].toUpperCase();
    if (seen.has(coverId)) continue;

    const dates = line.match(/\b(\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b/g) || [];
    const arrivalDate = dates[0] ? normalizeDateString(dates[0]) : undefined;
    const departureDate = dates[1] ? normalizeDateString(dates[1]) : undefined;

    // Strip coverId and dates to parse remaining name, pax, building
    let rest = line.replace(covMatch[0], ' ');
    for (const d of dates) rest = rest.replace(d, ' ');

    const nums = (rest.match(/\b\d{1,2}\b/g) || []).map(Number);
    const buildingNo = nums.length >= 2 ? Math.min(30, Math.max(1, nums[nums.length - 1])) : nums[0] ? Math.min(30, Math.max(1, nums[0])) : 1;
    const groupSize = nums.length >= 2 ? Math.max(1, nums[0]) : 4;

    const cleanName = rest
      .replace(/\b\d+\b/g, ' ')
      .replace(/[|,;]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    seen.add(coverId);
    results.push({
      coverId,
      headName: cleanName || `Pilgrim (${coverId})`,
      buildingNo,
      groupSize,
      packageType: '₹42,000 India Booking',
      paymentStatus: 'Paid',
      tiffinStatus: 'Issued',
      arrivalDate,
      departureDate,
      awayMadinah: false,
    });
  }

  return results;
}

export async function parseCoverIdFile(
  file: File
): Promise<{ records: CoverPackageRecord[]; warnings: string[] }> {
  if (typeof window === 'undefined') {
    return { records: [], warnings: ['File parsing is only supported in the browser.'] };
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const warnings: string[] = [];

  if (ext === 'pdf') {
    const pdfjsLib = await import('pdfjs-dist');
    pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;
    const buffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
    let fullText = '';
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      const pageText = content.items
        .map((item) => ('str' in item ? String(item.str) : ''))
        .join(' ');
      fullText += `${pageText}\n`;
    }
    const records = parsePdfTextLines(fullText);
    if (records.length === 0) {
      warnings.push('No Cover ID rows detected in PDF. Ensure each row includes Cover ID, Name, Pax, and Building #.');
    }
    return { records, warnings };
  }

  // Excel (.xlsx, .xls) or CSV (.csv)
  const XLSX = await import('xlsx');
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheet = workbook.SheetNames[0];
  if (!firstSheet) {
    return { records: [], warnings: ['No worksheet found in the uploaded file.'] };
  }
  const sheet = workbook.Sheets[firstSheet];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const records: CoverPackageRecord[] = [];
  rows.forEach((row, idx) => {
    const mapped = mapObjectRowToCover(row, idx);
    if (mapped) records.push(mapped);
  });

  if (records.length === 0) {
    warnings.push('Could not detect Cover ID columns. Try downloading the Sample CSV for exact column headers.');
  }

  return { records, warnings };
}

export function generateSampleCoverCsv(): string {
  const today = new Date().toISOString().slice(0, 10);
  const dep = new Date(Date.now() + 30 * 86400 * 1000).toISOString().slice(0, 10);
  const upcomingArr = new Date(Date.now() + 3 * 86400 * 1000).toISOString().slice(0, 10);
  const upcomingDep = new Date(Date.now() + 35 * 86400 * 1000).toISOString().slice(0, 10);
  return [
    'Cover ID,Head Pilgrim Name,Pax,Building #,Arrival Date,Departure Date',
    `COV-2601,Haji Abdul Rahman,5,${1},${today},${dep}`,
    `COV-2602,Haji Mohammed Yusuf,6,${2},${today},${dep}`,
    `COV-2603,Haji Farooq Shaikh,4,${4},${today},${dep}`,
    `COV-2604,Haji Imran Ansari,5,${12},${today},${dep}`,
    `COV-2605,Haji Zubair Patel,4,${15},${upcomingArr},${upcomingDep}`,
  ].join('\n');
}
