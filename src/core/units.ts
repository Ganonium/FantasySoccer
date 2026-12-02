import { REFERENCE_RADIUS, RPG } from './config';
import { getItem, type Equipment, type StatBonus } from './items';
import type { UnitKind } from './types';

export interface UnitType {
  name: string;
  radius: number;
  /** Dichte – Masse = density · (radius / REFERENCE_RADIUS)². */
  density: number;
  hp: number;
  atk: number;
  /** Faktor auf die maximale Schussgeschwindigkeit. */
  shotPower: number;
  /**
   * Zuschläge je Stufe, kumuliert nicht: Eintrag i gilt komplett für Stufe i + 2
   * (Stufe 1 = Grundwerte). Länge = RPG.MAX_TIER − 1.
   */
  tiers: StatBonus[];
}

export const UNIT_TYPES: Record<UnitKind, UnitType> = {
  knight: {
    name: 'Ritter', radius: 66, density: 1, hp: 3, atk: 1, shotPower: 1,
    tiers: [{ hp: 1 }, { hp: 2, atk: 1 }],
  },
  goblin: {
    name: 'Goblin', radius: 48, density: 1, hp: 2, atk: 1, shotPower: 1.1,
    tiers: [{ hp: 1, shotPower: 0.05 }, { hp: 2, atk: 1, shotPower: 0.1, radius: 4 }],
  },
  orc: {
    name: 'Ork', radius: 88, density: 1.15, hp: 5, atk: 2, shotPower: 0.85,
    tiers: [{ hp: 2 }, { hp: 3, atk: 1, density: 0.1, radius: 4 }],
  },
  // Endgegner: allein auf dem Feld, verdeckt mit seiner Größe einen Großteil des Tores.
  dragon: {
    name: 'Drache', radius: 124, density: 1.3, hp: 8, atk: 2, shotPower: 0.8,
    tiers: [{ hp: 3, atk: 1 }, { hp: 6, atk: 1, shotPower: 0.05, radius: 6 }],
  },
};

/** Endgültige Werte einer Einheit nach Stufe und Ausrüstung. */
export interface UnitStats {
  radius: number;
  density: number;
  mass: number;
  hp: number;
  atk: number;
  shotPower: number;
}

export function clampTier(tier: number | undefined): number {
  if (tier === undefined || !Number.isFinite(tier)) return 1;
  return Math.min(RPG.MAX_TIER, Math.max(1, Math.round(tier)));
}

export function unitStats(kind: UnitKind, tier?: number, equipment?: Equipment): UnitStats {
  const t = UNIT_TYPES[kind];
  const bonuses: StatBonus[] = [];
  const tb = t.tiers[clampTier(tier) - 2];
  if (tb) bonuses.push(tb);
  for (const id of Object.values(equipment ?? {})) if (id) bonuses.push(getItem(id).bonus);

  const sum = (k: keyof StatBonus) => bonuses.reduce((s, b) => s + (b[k] ?? 0), 0);
  const radius = t.radius + sum('radius');
  const density = Math.max(0.1, t.density + sum('density'));
  const s = radius / REFERENCE_RADIUS;
  // Rundung gegen Gleitkomma-Reste bei Prozentangaben (0.85 + 0.1 …).
  const shotPower = Math.round(Math.min(RPG.MAX_SHOT_POWER, Math.max(RPG.MIN_SHOT_POWER, t.shotPower + sum('shotPower'))) * 1000) / 1000;
  return {
    radius,
    density,
    mass: density * s * s,
    hp: Math.max(1, t.hp + sum('hp')),
    atk: Math.max(1, t.atk + sum('atk')),
    shotPower,
  };
}
