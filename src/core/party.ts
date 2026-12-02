// Die Ritter des Spielers, ihr Inventar und der Kampagnen-Fortschritt als reines Datenobjekt.
// Alle Funktionen sind seiteneffektfrei und liefern einen neuen Spielstand – gespeichert wird
// im Client (src/client/save.ts).

import { HEROES, levelId, type Level } from './campaign';
import { RPG } from './config';
import { getItem, isItemId, ITEM_IDS, type Equipment, type ItemId, type ItemSlot } from './items';
import type { TeamSetup } from './types';

export const SAVE_VERSION = 2;
export const KNIGHT_NAME_MAX = 16;
const DEFAULT_KNIGHT_NAMES = ['Sir Aldric', 'Dame Brunhild', 'Sir Cedric'];

export interface Knight {
  name: string;
  equipment: Equipment;
}

export interface SaveData {
  version: typeof SAVE_VERSION;
  /** IDs gewonnener Level, z. B. „goblins-2“. */
  completed: string[];
  /** Besessene Exemplare je Gegenstand (angelegte mitgezählt). */
  inventory: Partial<Record<ItemId, number>>;
  /** Genau so viele Ritter wie Plätze in der Heim-Formation. */
  knights: Knight[];
}

export function newSave(): SaveData {
  return {
    version: SAVE_VERSION,
    completed: [],
    inventory: {},
    knights: HEROES.formation.map((_, i) => ({ name: DEFAULT_KNIGHT_NAMES[i] ?? `Ritter ${i + 1}`, equipment: {} })),
  };
}

export function cleanKnightName(name: unknown, fallback: string): string {
  const n = typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, KNIGHT_NAME_MAX) : '';
  return n || fallback;
}

/**
 * Prüft und repariert beliebige (z. B. manipulierte oder alte) Daten. Spielstände der
 * Version 1 ({ completed: ['goblins', …] }) werden übernommen: alte Level zählen als Stufe 1.
 */
export function sanitizeSave(raw: unknown): SaveData {
  let save = newSave();
  if (!raw || typeof raw !== 'object') return save;
  const r = raw as Record<string, unknown>;
  const v1 = r.version === undefined;

  if (Array.isArray(r.completed)) {
    const ids = r.completed.filter((x): x is string => typeof x === 'string').map(id => (v1 ? levelId(id, 1) : id));
    save.completed = [...new Set(ids)];
  }

  if (r.inventory && typeof r.inventory === 'object') {
    for (const [id, n] of Object.entries(r.inventory as Record<string, unknown>)) {
      if (isItemId(id) && typeof n === 'number' && Number.isFinite(n) && n >= 1) {
        save.inventory[id] = Math.min(RPG.MAX_ITEM_COPIES, Math.floor(n));
      }
    }
  }

  if (Array.isArray(r.knights)) {
    const rawKnights: unknown[] = r.knights;
    const field = (k: unknown, key: string) => (k && typeof k === 'object' ? (k as Record<string, unknown>)[key] : undefined);
    save.knights = save.knights.map((def, i) => ({ name: cleanKnightName(field(rawKnights[i], 'name'), def.name), equipment: {} }));
    // Ausrüstung nur übernehmen, soweit der Slot passt und genug Exemplare vorhanden sind.
    rawKnights.forEach((k, i) => {
      const eq = field(k, 'equipment');
      if (!eq || typeof eq !== 'object') return;
      for (const [slot, id] of Object.entries(eq)) {
        if (isItemId(id) && getItem(id).slot === slot) save = equip(save, i, getItem(id).slot, id);
      }
    });
  }
  return save;
}

export function ownedCount(save: SaveData, id: ItemId): number {
  return save.inventory[id] ?? 0;
}

/** Wie viele Exemplare noch frei sind (nicht von anderen Rittern als `except` angelegt). */
export function freeCount(save: SaveData, id: ItemId, except?: number): number {
  const slot = getItem(id).slot;
  const used = save.knights.filter((k, i) => i !== except && k.equipment[slot] === id).length;
  return ownedCount(save, id) - used;
}

/** Legt einen Gegenstand an (oder mit null ab). Ungültige Aktionen ändern nichts. */
export function equip(save: SaveData, knight: number, slot: ItemSlot, id: ItemId | null): SaveData {
  const k = save.knights[knight];
  if (!k) return save;
  if (id !== null && (getItem(id).slot !== slot || freeCount(save, id, knight) < 1)) return save;
  const knights = save.knights.map((x, i) => (i === knight ? { ...x, equipment: { ...x.equipment, [slot]: id } } : x));
  return { ...save, knights };
}

export function renameKnight(save: SaveData, knight: number, name: string): SaveData {
  const k = save.knights[knight];
  if (!k) return save;
  const knights = save.knights.map((x, i) => (i === knight ? { ...x, name: cleanKnightName(name, x.name) } : x));
  return { ...save, knights };
}

/** Gegenstände des gewählten Slots, von denen der Spieler mindestens eins besitzt. */
export function ownedItems(save: SaveData, slot: ItemSlot): ItemId[] {
  return ITEM_IDS.filter(id => getItem(id).slot === slot && ownedCount(save, id) > 0);
}

/** Heimteam mit den ausgerüsteten Rittern des Spielers. */
export function heroTeam(save: SaveData): TeamSetup {
  return {
    ...HEROES,
    formation: HEROES.formation.map((slot, i) => ({ ...slot, equipment: { ...save.knights[i]?.equipment } })),
  };
}

export interface VictoryResult {
  save: SaveData;
  /** Erbeuteter Gegenstand oder null, wenn davon schon genug im Besitz sind. */
  loot: ItemId | null;
  firstWin: boolean;
}

export function recordVictory(save: SaveData, level: Level): VictoryResult {
  const firstWin = !save.completed.includes(level.id);
  const completed = firstWin ? [...save.completed, level.id] : save.completed;
  const have = ownedCount(save, level.loot);
  if (have >= RPG.MAX_ITEM_COPIES) return { save: { ...save, completed }, loot: null, firstWin };
  return {
    save: { ...save, completed, inventory: { ...save.inventory, [level.loot]: have + 1 } },
    loot: level.loot,
    firstWin,
  };
}
