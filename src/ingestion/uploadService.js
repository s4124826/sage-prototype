// Ingestion layer (UC-01): permission check, format check, storage with "Pending validation".
import { store, nextId } from '../data/dataStore.js';
import { UploadedFile, FileStatus } from '../data/models.js';
import { ACCEPTED_EXTENSIONS, typeByKey } from './datasetTypes.js';
import { hasUploadPermission } from '../iam/accessControl.js';
import { CURRENT_WEEK } from '../data/seed.js';

export class UploadError extends Error {
  constructor(code, problem, action) {
    super(problem);
    Object.assign(this, { code, problem, action });
  }
}

export function extensionOf(name) {
  const i = name.lastIndexOf('.');
  return i >= 0 ? name.slice(i).toLowerCase() : '';
}

/** Minimal CSV parser (quoted values supported) so real template files can be validated in the prototype. */
export function parseCsv(text) {
  const lines = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); lines.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); lines.push(row); }
  const nonEmpty = lines.filter((r) => r.some((c) => c.trim() !== ''));
  if (!nonEmpty.length) return { headers: [], rows: [] };
  const headers = nonEmpty[0].map((h) => h.trim());
  const rows = nonEmpty.slice(1).map((r) => Object.fromEntries(headers.map((h, k) => [h, (r[k] ?? '').trim()])));
  return { headers, rows };
}

/**
 * Upload a file to the designated library. Returns the stored UploadedFile.
 * @param {{ name: string, sizeKb: number, rows?: object[], headers?: string[] }} file
 */
export async function uploadFile({ file, courseId, datasetType, user, onProgress }) {
  // Step 2: SharePoint verifies permission, then format.
  if (!hasUploadPermission(user)) {
    store.log('Upload rejected', file.name, 'Access denied — no upload permission', user?.name);
    store.emit();
    throw new UploadError('access', 'You do not have permission to upload to the SAGE data library.', 'Ask an authorised IT / Data Administrator to upload this file, or request upload access. No file was stored.');
  }
  const ext = extensionOf(file.name);
  if (!ACCEPTED_EXTENSIONS.includes(ext)) {
    throw new UploadError('format', `"${file.name}" is a ${ext || 'file without an extension'} file, which SAGE cannot read.`, `Export the ${typeByKey[datasetType].label} dataset as CSV (.csv) or Excel (.xlsx) using the agreed template, then select it again.`);
  }
  // Transfer with progress; optionally simulate a dropped connection (AF-01.3).
  for (let p = 0; p <= 100; p += 10) {
    await new Promise((r) => setTimeout(r, 70));
    if (store.state.demo.uploadDrop && p === 60) {
      store.log('Upload failed', file.name, 'Connection dropped at 60% — partial file discarded', user.name);
      store.emit();
      throw new UploadError('transfer', 'The connection dropped while uploading, so the file did not finish transferring.', 'The partial file was discarded and the previous valid dataset is unchanged. Check your connection and select Retry upload.');
    }
    onProgress?.(p);
  }
  const previous = store.latestFile(courseId, CURRENT_WEEK, datasetType);
  const stored = new UploadedFile({
    id: nextId('f'), courseId, datasetType, week: CURRENT_WEEK, filename: file.name, uploadedBy: user.name,
    uploadedAt: Date.now(), status: FileStatus.PENDING, rows: file.rows, rowCount: file.rows?.length ?? 0,
    sizeKb: file.sizeKb, version: previous ? (previous.version || 1) + 1 : 1,
  });
  stored.headers = file.headers;
  stored.simulatedContent = file.simulatedContent || false;
  store.update((s) => { s.files.push(stored); });
  store.log('Upload', `${courseId} · ${stored.filename}`, `Stored as Pending validation (version ${stored.version})`);
  store.emit();
  return stored;
}
