// Spielstand im localStorage. Fehler (Privatmodus, gesperrter Speicher) werden ignoriert –
// das Spiel funktioniert dann ohne gespeicherten Fortschritt.

import { newSave, sanitizeSave, type SaveData } from '../core/party';

const KEY = 'fantasysoccer.save.v2';
/** Alter Schlüssel (nur Kampagnen-Fortschritt) – wird beim ersten Laden übernommen. */
const LEGACY_KEY = 'fantasysoccer.progress.v1';

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY) ?? localStorage.getItem(LEGACY_KEY);
    return raw ? sanitizeSave(JSON.parse(raw)) : newSave();
  } catch {
    return newSave();
  }
}

export function storeSave(save: SaveData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // ignorieren
  }
}
