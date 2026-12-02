import { describe, expect, it } from 'vitest';
import { CAMPAIGN, findLevel, isUnlocked, nextLevel, OPPONENTS, withHome } from '../src/core/campaign';
import { RPG } from '../src/core/config';
import { ITEMS, type ItemId } from '../src/core/items';
import { activeUnits, createMatch } from '../src/core/match';
import { equip, freeCount, heroTeam, newSave, recordVictory, renameKnight, sanitizeSave, type SaveData } from '../src/core/party';
import { UNIT_TYPES, unitStats } from '../src/core/units';

const withItems = (items: Partial<Record<ItemId, number>>): SaveData => ({ ...newSave(), inventory: items });

describe('Werte', () => {
  it('Stufe 1 ohne Ausrüstung entspricht den Grundwerten', () => {
    for (const [kind, t] of Object.entries(UNIT_TYPES)) {
      const s = unitStats(kind as keyof typeof UNIT_TYPES, 1);
      expect(s).toMatchObject({ hp: t.hp, atk: t.atk, radius: t.radius, shotPower: t.shotPower });
    }
  });

  it('höhere Stufen sind nie schwächer', () => {
    for (const kind of Object.keys(UNIT_TYPES) as Array<keyof typeof UNIT_TYPES>) {
      expect(UNIT_TYPES[kind].tiers).toHaveLength(RPG.MAX_TIER - 1);
      for (let tier = 2; tier <= RPG.MAX_TIER; tier++) {
        const a = unitStats(kind, tier - 1);
        const b = unitStats(kind, tier);
        expect(b.hp + b.atk, `${kind} Stufe ${tier}`).toBeGreaterThan(a.hp + a.atk);
        expect(b.hp).toBeGreaterThanOrEqual(a.hp);
        expect(b.atk).toBeGreaterThanOrEqual(a.atk);
      }
    }
  });

  it('Ausrüstung addiert ihre Boni', () => {
    const s = unitStats('knight', 1, { weapon: 'warhammer', armor: 'plate' });
    expect(s.atk).toBe(1 + 2);
    expect(s.hp).toBe(3 + 3);
    expect(s.shotPower).toBeCloseTo(1 - 0.08 - 0.1);
    expect(s.mass).toBeGreaterThan(unitStats('knight').mass);
  });

  it('übernimmt Stufe und Ausrüstung in die Einheiten des Spiels', () => {
    let save = withItems({ 'iron-sword': 1, chainmail: 1 });
    save = equip(save, 0, 'weapon', 'iron-sword');
    save = equip(save, 0, 'armor', 'chainmail');
    const level = findLevel('goblins-3')!;
    const s = createMatch(withHome(level, heroTeam(save)));
    const [k0, k1] = activeUnits(s, 'home');
    expect(k0).toMatchObject({ atk: 2, maxHp: 5, hp: 5 });
    expect(k1).toMatchObject({ atk: 1, maxHp: 3 });
    for (const g of activeUnits(s, 'away')) expect(g).toMatchObject({ tier: 3, ...{ maxHp: unitStats('goblin', 3).hp } });
  });
});

describe('Kampagne', () => {
  it('hat für jeden Gegner alle Stufen mit gültiger Beute', () => {
    expect(CAMPAIGN).toHaveLength(OPPONENTS.length * RPG.MAX_TIER);
    for (const l of CAMPAIGN) expect(ITEMS[l.loot]).toBeDefined();
  });

  it('schaltet Stufen nacheinander frei', () => {
    const g2 = findLevel('goblins-2')!;
    expect(isUnlocked(findLevel('dragon-1')!, [])).toBe(true);
    expect(isUnlocked(g2, [])).toBe(false);
    expect(isUnlocked(g2, ['goblins-1'])).toBe(true);
  });

  it('führt nach der letzten Stufe zum nächsten Gegner', () => {
    expect(nextLevel(findLevel('goblins-1')!)?.id).toBe('goblins-2');
    expect(nextLevel(findLevel('goblins-3')!)?.id).toBe('orcs-1');
    expect(nextLevel(findLevel('dragon-3')!)).toBeUndefined();
  });
});

describe('Ausrüstung & Spielstand', () => {
  it('kann nur besessene und passende Gegenstände anlegen', () => {
    const save = withItems({ spear: 1 });
    expect(equip(save, 0, 'weapon', 'iron-sword')).toBe(save); // nicht im Besitz
    expect(equip(save, 0, 'armor', 'spear')).toBe(save); // falscher Slot
    expect(equip(save, 0, 'weapon', 'spear').knights[0]!.equipment.weapon).toBe('spear');
  });

  it('ein Exemplar kann nur ein Ritter gleichzeitig tragen', () => {
    let save = equip(withItems({ spear: 1 }), 0, 'weapon', 'spear');
    expect(freeCount(save, 'spear')).toBe(0);
    expect(equip(save, 1, 'weapon', 'spear')).toBe(save);
    save = equip(save, 0, 'weapon', null);
    expect(equip(save, 1, 'weapon', 'spear').knights[1]!.equipment.weapon).toBe('spear');
  });

  it('gibt bei jedem Sieg Beute bis zur Höchstzahl', () => {
    const level = findLevel('training-1')!;
    let save = newSave();
    const first = recordVictory(save, level);
    expect(first).toMatchObject({ loot: level.loot, firstWin: true });
    save = first.save;
    for (let i = 1; i < RPG.MAX_ITEM_COPIES; i++) save = recordVictory(save, level).save;
    const extra = recordVictory(save, level);
    expect(extra).toMatchObject({ loot: null, firstWin: false });
    expect(extra.save.inventory[level.loot]).toBe(RPG.MAX_ITEM_COPIES);
    expect(extra.save.completed).toEqual([level.id]);
  });

  it('übernimmt alte Spielstände (v1) als Stufe 1', () => {
    expect(sanitizeSave({ completed: ['goblins', 'orcs'] }).completed).toEqual(['goblins-1', 'orcs-1']);
  });

  it('repariert manipulierte Daten', () => {
    const save = sanitizeSave({
      version: 2,
      completed: ['orcs-2', 7],
      inventory: { spear: 99, nonsense: 2, plate: -1 },
      knights: [
        { name: '   ', equipment: { weapon: 'spear', armor: 'spear' } },
        { name: 'Sir Überlangername der Tafelrunde', equipment: { weapon: 'spear' } },
      ],
    });
    expect(save.completed).toEqual(['orcs-2']);
    expect(save.inventory).toEqual({ spear: RPG.MAX_ITEM_COPIES });
    expect(save.knights).toHaveLength(3);
    expect(save.knights[0]).toEqual({ name: 'Sir Aldric', equipment: { weapon: 'spear' } });
    expect(save.knights[1]!.name.length).toBeLessThanOrEqual(16);
    expect(save.knights[1]!.equipment.weapon).toBe('spear');
    expect(sanitizeSave('kaputt')).toEqual(newSave());
  });

  it('benennt Ritter um', () => {
    expect(renameKnight(newSave(), 2, '  Lancelot ').knights[2]!.name).toBe('Lancelot');
    expect(renameKnight(newSave(), 2, '').knights[2]!.name).toBe('Sir Cedric');
  });
});
