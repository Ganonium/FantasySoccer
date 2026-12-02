// Ausrüstung für die Ritter. Reine Daten – die Werte wirken über unitStats() (units.ts).

/** Werteänderung durch eine Stufe oder einen Gegenstand. Fehlende Felder zählen als 0. */
export interface StatBonus {
  hp?: number;
  atk?: number;
  /** Additiv auf den Schusskraft-Faktor (0.1 = 10 % mehr Höchstgeschwindigkeit). */
  shotPower?: number;
  /** Additiv auf die Dichte: schwerere Einheiten werden weniger weit weggestoßen. */
  density?: number;
  /** Additiv auf den Radius (Feld-Einheiten). */
  radius?: number;
}

export type ItemSlot = 'weapon' | 'armor';

export interface Item {
  name: string;
  slot: ItemSlot;
  description: string;
  bonus: StatBonus;
}

export const ITEMS = {
  // Waffen: mehr ATK = mehr Schaden beim Rammen.
  'iron-sword': {
    name: 'Eisenschwert', slot: 'weapon',
    description: 'Solide Klinge aus der Dorfschmiede.',
    bonus: { atk: 1 },
  },
  spear: {
    name: 'Lanze', slot: 'weapon',
    description: 'Leicht und lang – für schnelle Vorstöße.',
    bonus: { atk: 1, shotPower: 0.08 },
  },
  warhammer: {
    name: 'Kriegshammer', slot: 'weapon',
    description: 'Zertrümmert jede Deckung, ist aber schwer zu schwingen.',
    bonus: { atk: 2, shotPower: -0.08 },
  },
  'rune-blade': {
    name: 'Runenklinge', slot: 'weapon',
    description: 'Leuchtende Runen machen sie scharf und federleicht.',
    bonus: { atk: 2, shotPower: 0.05 },
  },
  dragonslayer: {
    name: 'Drachentöter', slot: 'weapon',
    description: 'Die legendäre Klinge aus dem Drachenhort.',
    bonus: { atk: 3 },
  },
  // Rüstungen: mehr HP; schwere Rüstung bremst, macht aber standfester.
  leather: {
    name: 'Lederrüstung', slot: 'armor',
    description: 'Leicht und bequem.',
    bonus: { hp: 1 },
  },
  chainmail: {
    name: 'Kettenhemd', slot: 'armor',
    description: 'Guter Schutz bei etwas mehr Gewicht.',
    bonus: { hp: 2, shotPower: -0.03 },
  },
  plate: {
    name: 'Plattenrüstung', slot: 'armor',
    description: 'Kaum zu verletzen und schwer zu verschieben – aber langsamer.',
    bonus: { hp: 3, density: 0.25, shotPower: -0.1 },
  },
  mithril: {
    name: 'Mithrilhemd', slot: 'armor',
    description: 'Elfenarbeit: fest wie Stahl, leicht wie Seide.',
    bonus: { hp: 2, shotPower: 0.05 },
  },
  'dragon-scale': {
    name: 'Drachenschuppen', slot: 'armor',
    description: 'Gehärtete Schuppen des Drachen.',
    bonus: { hp: 4, density: 0.1 },
  },
} as const satisfies Record<string, Item>;

export type ItemId = keyof typeof ITEMS;

export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];

export function isItemId(id: unknown): id is ItemId {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(ITEMS, id);
}

export function getItem(id: ItemId): Item {
  return ITEMS[id];
}

/** Angelegte Ausrüstung einer Einheit; null/fehlend = Slot leer. */
export type Equipment = Partial<Record<ItemSlot, ItemId | null>>;

/** Kurzbeschreibung der Werte, z. B. „+2 ATK · −8 % Schuss“. */
export function describeBonus(b: StatBonus): string {
  const parts: string[] = [];
  const sign = (n: number) => (n > 0 ? `+${n}` : `−${-n}`);
  const pct = (n: number) => `${sign(Math.round(n * 100))} %`;
  if (b.hp) parts.push(`${sign(b.hp)} HP`);
  if (b.atk) parts.push(`${sign(b.atk)} ATK`);
  if (b.shotPower) parts.push(`${pct(b.shotPower)} Schuss`);
  if (b.density) parts.push(`${pct(b.density)} Gewicht`);
  if (b.radius) parts.push(`${sign(b.radius)} Größe`);
  return parts.join(' · ');
}
