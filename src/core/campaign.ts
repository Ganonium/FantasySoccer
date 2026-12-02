import type { Difficulty } from './ai';
import { RPG } from './config';
import type { ItemId } from './items';
import type { MatchSetup, TeamSetup } from './types';

// Formationen aus Sicht des Teams, das unten verteidigt (y = 1 ist die eigene Torlinie).

export const HEROES: TeamSetup = {
  name: 'Ritter',
  color: '#4fc3f7',
  formation: [
    { kind: 'knight', x: 0.2, y: 0.76 },
    { kind: 'knight', x: 0.5, y: 0.83 },
    { kind: 'knight', x: 0.8, y: 0.76 },
  ],
};

const RIVALS: TeamSetup = {
  name: 'Schwarze Ritter',
  color: '#ef5350',
  look: 'dark',
  formation: HEROES.formation,
};

// Gegner-Formationen haben immer einen Spieler in der Mitte vor dem Tor, damit kein freier
// Schusskanal vom Anstoßpunkt direkt ins Tor führt.
const GOBLINS: TeamSetup = {
  name: 'Goblins',
  color: '#9ccc65',
  formation: [
    { kind: 'goblin', x: 0.5, y: 0.68 },
    { kind: 'goblin', x: 0.22, y: 0.76 },
    { kind: 'goblin', x: 0.78, y: 0.76 },
    { kind: 'goblin', x: 0.5, y: 0.86 },
  ],
};

const ORCS: TeamSetup = {
  name: 'Orks',
  color: '#ff8a50',
  formation: [
    { kind: 'orc', x: 0.36, y: 0.7 },
    { kind: 'orc', x: 0.56, y: 0.85 },
  ],
};

// Ein einzelner Drache in der Mitte vor dem eigenen Tor – groß genug, um es fast allein zu decken.
const DRAGON: TeamSetup = {
  name: 'Drache',
  color: '#ba68c8',
  formation: [{ kind: 'dragon', x: 0.5, y: 0.8 }],
};

/** Eine Stufe eines Gegners: stärkere Werte, klügere KI, bessere Beute. */
export interface OpponentTier {
  /** Teamname auf dieser Stufe, z. B. „Goblin-Krieger“. */
  name: string;
  intro: string;
  difficulty: Difficulty;
  /** Bei jedem Sieg gibt es ein Exemplar davon (bis RPG.MAX_ITEM_COPIES). */
  loot: ItemId;
}

export interface Opponent {
  id: string;
  title: string;
  intro: string;
  team: TeamSetup;
  /** Genau RPG.MAX_TIER Einträge: Stufe 1, 2, 3. */
  tiers: OpponentTier[];
}

export const OPPONENTS: Opponent[] = [
  {
    id: 'training',
    title: 'Trainingsplatz',
    intro: 'Die Schwarzen Ritter fordern euch zum Übungsspiel. Drei gegen drei – zeig, was du kannst.',
    team: RIVALS,
    tiers: [
      { name: 'Schwarze Ritter', intro: 'Ein lockeres Übungsspiel.', difficulty: 'easy', loot: 'leather' },
      { name: 'Ritter-Veteranen', intro: 'Erfahrene Kämpen mit dickerer Haut.', difficulty: 'normal', loot: 'iron-sword' },
      { name: 'Ritter-Garde', intro: 'Die Leibgarde des Schwarzen Königs.', difficulty: 'normal', loot: 'chainmail' },
    ],
  },
  {
    id: 'goblins',
    title: 'Goblin-Höhle',
    intro: 'Vier flinke Goblins – klein, leicht, schwer zu treffen. Ramm sie vom Feld oder schieß an ihnen vorbei.',
    team: GOBLINS,
    tiers: [
      { name: 'Goblins', intro: 'Klein, frech und flink.', difficulty: 'normal', loot: 'iron-sword' },
      { name: 'Goblin-Krieger', intro: 'Zäher und noch schneller.', difficulty: 'normal', loot: 'spear' },
      { name: 'Goblin-Häuptlinge', intro: 'Die Anführer der Höhle beißen zurück.', difficulty: 'hard', loot: 'mithril' },
    ],
  },
  {
    id: 'orcs',
    title: 'Ork-Lager',
    intro: 'Nur zwei Orks – aber groß, schwer und mit hartem Schlag. Halte Abstand und spiel über die Flügel.',
    team: ORCS,
    tiers: [
      { name: 'Orks', intro: 'Groß, schwer und mit hartem Schlag.', difficulty: 'normal', loot: 'chainmail' },
      { name: 'Ork-Krieger', intro: 'Noch mehr Muskeln, noch mehr Wut.', difficulty: 'hard', loot: 'warhammer' },
      { name: 'Ork-Kriegsherren', intro: 'Massig wie Felsen – und sie schlagen härter.', difficulty: 'hard', loot: 'plate' },
    ],
  },
  {
    id: 'dragon',
    title: 'Drachenhort',
    intro: 'Nur ein einziger Gegner – aber was für einer! Der Drache versperrt fast das ganze Tor. Lock ihn aus seinem Hort und schieß an ihm vorbei.',
    team: DRAGON,
    tiers: [
      { name: 'Drache', intro: 'Hält acht Treffer aus.', difficulty: 'hard', loot: 'rune-blade' },
      { name: 'Alter Drache', intro: 'Älter, größer, gefährlicher.', difficulty: 'hard', loot: 'dragon-scale' },
      { name: 'Urdrache', intro: 'Die Legende selbst. Nur die besten Ritter bestehen.', difficulty: 'hard', loot: 'dragonslayer' },
    ],
  },
];

export interface Level {
  /** z. B. „goblins-2“. */
  id: string;
  opponentId: string;
  tier: number;
  title: string;
  intro: string;
  /** Heimteam sind die Standard-Ritter ohne Ausrüstung; siehe withHome(). */
  setup: MatchSetup;
  difficulty: Difficulty;
  loot: ItemId;
}

export const levelId = (opponentId: string, tier: number) => `${opponentId}-${tier}`;

function buildLevel(o: Opponent, tierIndex: number): Level {
  const t = o.tiers[tierIndex]!;
  const tier = tierIndex + 1;
  const away: TeamSetup = {
    ...o.team,
    name: t.name,
    formation: o.team.formation.map(slot => ({ ...slot, tier })),
  };
  return {
    id: levelId(o.id, tier),
    opponentId: o.id,
    tier,
    title: `${o.title} · Stufe ${tier}`,
    intro: tier === 1 ? o.intro : t.intro,
    setup: { home: HEROES, away, goalsToWin: 3, firstKickoff: 'home' },
    difficulty: t.difficulty,
    loot: t.loot,
  };
}

/** Alle Level, sortiert nach Gegner und Stufe. */
export const CAMPAIGN: Level[] = OPPONENTS.flatMap(o => o.tiers.map((_, i) => buildLevel(o, i)));

export function findLevel(id: string): Level | undefined {
  return CAMPAIGN.find(l => l.id === id);
}

/** Stufe 1 ist immer spielbar, jede höhere Stufe nach einem Sieg auf der Stufe davor. */
export function isUnlocked(level: Level, completed: readonly string[]): boolean {
  return level.tier <= 1 || completed.includes(levelId(level.opponentId, level.tier - 1));
}

/** Nächstes Level nach einem Sieg: nächste Stufe desselben Gegners, sonst nächster Gegner. */
export function nextLevel(level: Level): Level | undefined {
  if (level.tier < RPG.MAX_TIER) return findLevel(levelId(level.opponentId, level.tier + 1));
  const i = OPPONENTS.findIndex(o => o.id === level.opponentId);
  const o = OPPONENTS[i + 1];
  return o && findLevel(levelId(o.id, 1));
}

/** Setup mit eigenem Heimteam (z. B. den ausgerüsteten Rittern des Spielers). */
export function withHome(level: Level, home: TeamSetup): MatchSetup {
  return { ...level.setup, home };
}
