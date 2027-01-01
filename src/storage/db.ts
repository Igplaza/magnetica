import type { AcquiredSeries, PatientRecord, ProtocolTemplate } from '../types/mri';

const DB_NAME = 'magnetica_workstation_db';
const DB_VERSION = 1;
const STORE_KV = 'kv_store';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readwrite');
      tx.objectStore(STORE_KV).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Graceful no-op in restricted/headless environments
  }
}

export async function savePatientToDb(patient: PatientRecord): Promise<void> {
  await idbSet('active_patient', patient);
}

export async function loadPatientFromDb(): Promise<PatientRecord | null> {
  return await idbGet<PatientRecord>('active_patient');
}

export async function saveCustomProtocolsToDb(protocols: ProtocolTemplate[]): Promise<void> {
  await idbSet('custom_protocols', protocols);
}

export async function loadCustomProtocolsFromDb(): Promise<ProtocolTemplate[] | null> {
  return await idbGet<ProtocolTemplate[]>('custom_protocols');
}

export async function saveAcquiredSeriesListToDb(series: AcquiredSeries[]): Promise<void> {
  // Persist metadata + slices (IndexedDB supports structured cloning of Float32Array natively!)
  await idbSet('acquired_series', series);
}

export async function loadAcquiredSeriesListFromDb(): Promise<AcquiredSeries[] | null> {
  return await idbGet<AcquiredSeries[]>('acquired_series');
}

export async function clearAllWorkstationDb(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readwrite');
      tx.objectStore(STORE_KV).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Graceful no-op in restricted environments
  }
}
