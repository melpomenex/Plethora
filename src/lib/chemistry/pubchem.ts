const BASE = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound';
const PNG_LIMIT = 768 * 1024;
const JSON_LIMIT = 96 * 1024;
const MAX_MATCHES = 8;

export type Compound = { cid: number; title: string; formula: string };
export type CompoundResult = { choices: Compound[] } | { refine: true };

export function normalizeMoleculeName(value: unknown): string | undefined {
  if (typeof value !== 'string' || /[\p{Cc}\p{Cf}]/u.test(value)) return;
  const name = value.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (!name || name.length > 120 || !/[\p{L}]/u.test(name)) return;
  if (!/^[\p{L}\p{N}\p{M} ,.'’()+\[\]·\-−–]+$/u.test(name)) return;
  return name;
}

const isCid = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;

let previous: Promise<unknown> = Promise.resolve();
let lastRequest = 0;
function request<T>(relativePath: string, decode: (response: Response) => Promise<T>): Promise<T> {
  const work = previous.then(async () => {
    const delay = Math.max(0, 275 - (Date.now() - lastRequest));
    if (delay) await new Promise<void>(resolve => setTimeout(resolve, delay));
    lastRequest = Date.now();
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 12_000);
    try {
      const response = await fetch(BASE + relativePath, {
        credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', signal: abort.signal,
      });
      return await decode(response);
    } finally {
      clearTimeout(timer);
    }
  });
  previous = work.catch(() => undefined);
  return work;
}

async function readBounded(response: Response, limit: number): Promise<Uint8Array> {
  if (Number(response.headers.get('content-length')) > limit || !response.body) {
    throw new Error('Compound response exceeded its allowed size or had no body.');
  }
  const reader = response.body.getReader();
  const bytes = new Uint8Array(limit);
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return bytes.slice(0, length);
      if (length + value.length > limit) {
        void reader.cancel().catch(() => undefined);
        throw new Error('Compound response exceeded its allowed size.');
      }
      bytes.set(value, length);
      length += value.length;
    }
  } finally {
    reader.releaseLock();
  }
}

async function json(response: Response): Promise<unknown> {
  if (!response.ok || !/^application\/json\b/i.test(response.headers.get('content-type') ?? '')) {
    throw new Error('Compound lookup is unavailable.');
  }
  return JSON.parse(new TextDecoder().decode(await readBounded(response, JSON_LIMIT)));
}

export async function findCompounds(value: string): Promise<CompoundResult> {
  const name = normalizeMoleculeName(value);
  if (!name) throw new Error('Invalid compound name.');
  const ids = await request('/name/' + encodeURIComponent(name) + '/cids/JSON?name_type=complete', async response => {
    if (response.status === 404) return [];
    const body = await json(response) as { IdentifierList?: { CID?: unknown } } | null;
    const candidates = body?.IdentifierList?.CID;
    if (!Array.isArray(candidates) || !candidates.every(isCid)) throw new Error('Invalid compound matches.');
    return [...new Set<number>(candidates)];
  });
  if (ids.length === 0) return { choices: [] };
  if (ids.length > MAX_MATCHES) return { refine: true };
  return request('/cid/' + ids.join(',') + '/property/Title,MolecularFormula/JSON', async response => {
    const body = await json(response) as { PropertyTable?: { Properties?: unknown } } | null;
    const rows = body?.PropertyTable?.Properties;
    if (!Array.isArray(rows) || rows.length !== ids.length) throw new Error('Incomplete compound records.');
    const matched = new Map<number, Compound>();
    for (const row of rows) {
      if (!isCid(row?.CID) || !ids.includes(row.CID) || matched.has(row.CID)
        || typeof row.Title !== 'string' || !row.Title.trim() || row.Title.length > 240
        || typeof row.MolecularFormula !== 'string' || !row.MolecularFormula.trim() || row.MolecularFormula.length > 128) {
        throw new Error('Invalid compound record.');
      }
      matched.set(row.CID, { cid: row.CID, title: row.Title, formula: row.MolecularFormula });
    }
    return { choices: ids.map(cid => matched.get(cid)!) };
  });
}

export async function readCompoundSmiles(cid: number): Promise<string> {
  if (!isCid(cid)) throw new Error('Invalid compound ID.');
  return request('/cid/' + cid + '/property/SMILES/JSON', async response => {
    const body = await json(response) as { PropertyTable?: { Properties?: unknown } } | null;
    const rows = body?.PropertyTable?.Properties;
    if (!Array.isArray(rows) || rows.length !== 1 || rows[0]?.CID !== cid ||
        typeof rows[0]?.SMILES !== 'string' || !rows[0].SMILES) throw new Error('No verified SMILES for compound.');
    return rows[0].SMILES;
  });
}

export async function readCompoundDiagram(cid: number): Promise<string> {
  if (!isCid(cid)) throw new Error('Invalid compound ID.');
  return request('/cid/' + cid + '/PNG?image_size=large', async response => {
    if (!response.ok || !/^image\/png\b/i.test(response.headers.get('content-type') ?? '')) {
      throw new Error('A structure image is not available.');
    }
    const bytes = await readBounded(response, PNG_LIMIT);
    if (bytes.length < 33 || ![137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82].every((n, i) => bytes[i] === n)) {
      throw new Error('Not a supported PNG.');
    }
    const header = new DataView(bytes.buffer);
    const width = header.getUint32(16), height = header.getUint32(20);
    if (!width || !height || width > 2048 || height > 2048) throw new Error('Unsupported PNG dimensions.');
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return 'data:image/png;base64,' + btoa(binary);
  });
}

export const compoundSourceUrl = (cid: number): string | undefined =>
  isCid(cid) ? 'https://pubchem.ncbi.nlm.nih.gov/compound/' + cid : undefined;
