import './style.css';
import { AI_PROFILES, planShot, type AiProfile } from '../core/ai';
import { CAMPAIGN, isUnlocked, nextLevel, OPPONENTS, withHome, type Level } from '../core/campaign';
import { PHYSICS, RPG, SHOT } from '../core/config';
import { describeBonus, getItem, type ItemId, type ItemSlot } from '../core/items';
import { activeUnits, createMatch, maxShotSpeed, shoot, tick } from '../core/match';
import { createRng } from '../core/rng';
import type { GameEvent, MatchState, TeamId } from '../core/types';
import { loadCosmetics, saveCosmetics, skinText, type Cosmetics } from './cosmetics';
import { Input } from './input';
import { equip, freeCount, heroTeam, KNIGHT_NAME_MAX, ownedItems, recordVictory, renameKnight, type SaveData } from '../core/party';
import { unitStats } from '../core/units';
import { Renderer } from './renderer';
import { loadSave, storeSave } from './save';
import { unitSprite } from './sprites';

/** Das Heimteam spielt der Mensch, das Auswärtsteam die KI. */
const HUMAN: TeamId = 'home';
const AI_TEAM: TeamId = 'away';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

class Game {
  private state: MatchState | null = null;
  private level: Level | null = null;
  private profile: AiProfile = AI_PROFILES.normal;
  private rng = createRng(1);
  private acc = 0;
  private last = 0;
  private running = false;
  private bannerTimer = 0;
  readonly renderer: Renderer;
  private readonly input: Input;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new Renderer(canvas);
    this.input = new Input(canvas, this.renderer, {
      selectable: () => {
        const s = this.state;
        return s && s.phase === 'aim' && s.turn === HUMAN ? activeUnits(s, HUMAN) : [];
      },
      onShoot: (unit, pullX, pullY) => {
        if (!this.state) return;
        const len = Math.hypot(pullX, pullY);
        const speed = (Math.min(len, SHOT.MAX_PULL) / SHOT.MAX_PULL) * maxShotSpeed(unit);
        this.handle(shoot(this.state, HUMAN, unit.id, (-pullX / len) * speed, (-pullY / len) * speed));
      },
    });
    new ResizeObserver(() => this.renderer.resize()).observe(canvas);
    document.addEventListener('visibilitychange', () => { this.last = performance.now(); });
  }

  start(level: Level): void {
    this.level = level;
    this.profile = AI_PROFILES[level.difficulty];
    const seed = (Math.random() * 2 ** 32) >>> 0;
    this.rng = createRng(seed);
    const setup = withHome(level, heroTeam(save));
    this.state = createMatch(setup);
    this.input.reset();
    this.acc = 0;
    $('name-home').textContent = skinText(setup.home.name, cosmetics);
    $('name-away').textContent = skinText(setup.away.name, cosmetics);
    $('score-home').style.color = setup.home.color;
    $('score-away').style.color = setup.away.color;
    this.updateHud();
    if (!this.running) {
      this.running = true;
      this.last = performance.now();
      requestAnimationFrame(this.frame);
    }
  }

  stop(): void {
    this.running = false;
    this.state = null;
    this.input.reset();
  }

  private readonly frame = (now: number) => {
    if (!this.running) return;
    const dt = Math.min((now - this.last) / 1000, 0.25);
    this.last = now;
    this.acc += dt;
    while (this.acc >= PHYSICS.TICK && this.state) {
      this.acc -= PHYSICS.TICK;
      this.step(this.state);
    }
    this.renderer.update(dt);
    if (this.state) {
      const selectable = this.state.phase === 'aim' && this.state.turn === HUMAN && !this.input.drag ? HUMAN : null;
      this.renderer.draw(this.state, { drag: this.input.drag, selectable });
    }
    requestAnimationFrame(this.frame);
  };

  private step(state: MatchState): void {
    // KI zieht nach ihrer Bedenkzeit – gemessen in Simulationszeit, also pausierbar.
    if (state.phase === 'aim' && state.turn === AI_TEAM && state.phaseTime >= this.profile.thinkTime) {
      const shot = planShot(state, AI_TEAM, this.profile, this.rng);
      if (shot) this.handle(shoot(state, AI_TEAM, shot.unitId, shot.vx, shot.vy));
    }
    this.handle(tick(state));
  }

  private handle(events: GameEvent[]): void {
    const state = this.state;
    if (!state || !events.length) return;
    this.renderer.onEvents(state, events);
    for (const e of events) {
      if (e.type === 'goal') {
        const ours = e.scorer === HUMAN;
        this.showBanner(ours ? '⚽ TOR!' : 'Gegentor', state.setup[e.scorer].color);
      } else if (e.type === 'goalKick') {
        this.showBanner('Abstoß', '#ffffff');
      } else if (e.type === 'over') {
        this.input.reset();
        const level = this.level;
        let loot: ItemId | null = null;
        if (e.winner === HUMAN && level) {
          const res = recordVictory(save, level);
          save = res.save;
          loot = res.loot;
          storeSave(save);
        }
        window.setTimeout(() => { if (this.state === state) showResult(state, level, loot); }, 900);
      }
    }
    this.updateHud();
  }

  private updateHud(): void {
    const s = this.state;
    if (!s) return;
    $('score-home').textContent = String(s.score.home);
    $('score-away').textContent = String(s.score.away);
    const el = $('turn');
    const [text, color] =
      s.phase === 'aim' ? (s.turn === HUMAN ? ['▶ Dein Zug', s.setup.home.color] : [`◀ ${skinText(s.setup.away.name, cosmetics)} …`, s.setup.away.color])
      : s.phase === 'sim' ? ['···', 'rgba(255,255,255,0.35)']
      : s.phase === 'goal' ? ['Tor', '#ffd600']
      : ['Abpfiff', 'rgba(255,255,255,0.6)'];
    el.textContent = text;
    el.style.color = color;
  }

  private showBanner(text: string, color: string): void {
    const el = $('banner');
    el.textContent = text;
    el.style.color = color;
    el.classList.add('show');
    window.clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => el.classList.remove('show'), 1600);
  }
}

// ── Menü, Waffenkammer & Ergebnis ───────────────────────────────────────────

let save: SaveData = loadSave();
const game = new Game($<HTMLCanvasElement>('canvas'));
let cosmetics: Cosmetics = loadCosmetics();
game.renderer.cosmetics = cosmetics;

const OVERLAYS = ['menu', 'armory', 'result'] as const;
function showOverlay(id: (typeof OVERLAYS)[number] | null): void {
  for (const o of OVERLAYS) $(o).hidden = o !== id;
  $('hud').hidden = id !== null;
}

// Easter Egg: Knöpfe unten im Menü schalten die Verkleidungen der Ritter um.
function setupEasterEggs(): void {
  const toggles: Array<[string, keyof Cosmetics]> = [['egg-unicorn', 'unicorn'], ['egg-halloween', 'halloween']];
  for (const [id, key] of toggles) {
    const btn = $<HTMLButtonElement>(id);
    btn.setAttribute('aria-pressed', String(cosmetics[key]));
    btn.addEventListener('click', () => {
      cosmetics = { ...cosmetics, [key]: !cosmetics[key] };
      game.renderer.cosmetics = cosmetics;
      saveCosmetics(cosmetics);
      btn.setAttribute('aria-pressed', String(cosmetics[key]));
      showMenu();
    });
  }
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
const romanTier = (tier: number) => ROMAN[tier - 1] ?? String(tier);

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

function showMenu(): void {
  game.stop();
  showOverlay('menu');
  const list = $('levels');
  list.replaceChildren();
  // Jeder Gegner ist frei wählbar; höhere Stufen werden durch Siege auf der Stufe davor frei.
  for (const opp of OPPONENTS) {
    const levels = CAMPAIGN.filter(l => l.opponentId === opp.id);
    const done = levels.filter(l => save.completed.includes(l.id)).length;
    const card = el('div', 'level');
    const text = el('span', 'text');
    text.append(
      el('span', 'badge', done ? `${done}/${levels.length} Stufen geschafft` : 'Neu'),
      el('span', 'title', opp.title),
      el('span', 'intro', skinText(opp.intro, cosmetics)),
    );
    const tiers = el('span', 'tiers');
    for (const level of levels) {
      const won = save.completed.includes(level.id);
      const open = isUnlocked(level, save.completed);
      const btn = el('button', won ? 'done' : '', `${open ? '' : '🔒 '}Stufe ${romanTier(level.tier)}${won ? ' ✓' : ''}`);
      btn.disabled = !open;
      btn.title = open ? level.setup.away.name : 'Erst die Stufe davor gewinnen';
      btn.addEventListener('click', () => play(level));
      tiers.append(btn);
    }
    text.append(tiers);
    const portrait = el('img', 'portrait');
    portrait.alt = '';
    portrait.src = unitSprite(opp.team.formation[0]!.kind, opp.team.color, opp.team.look, cosmetics).toDataURL();
    card.append(text, portrait);
    const li = el('li');
    li.append(card);
    list.append(li);
  }
}

const SLOTS: Array<[ItemSlot, string]> = [['weapon', 'Waffe'], ['armor', 'Rüstung']];

function formatStats(knight: number): string {
  const s = unitStats('knight', 1, save.knights[knight]?.equipment);
  return `HP <b>${s.hp}</b> · ATK <b>${s.atk}</b> · Schuss <b>${Math.round(s.shotPower * 100)} %</b>`;
}

let armoryReturn: () => void = showMenu;

function showArmory(onClose: () => void = showMenu): void {
  game.stop();
  armoryReturn = onClose;
  showOverlay('armory');
  const list = $('knights');
  list.replaceChildren();
  const portraitSrc = unitSprite('knight', heroTeam(save).color, undefined, cosmetics).toDataURL();

  save.knights.forEach((knight, i) => {
    const li = el('li', 'knight');
    const portrait = el('img', 'portrait');
    portrait.alt = '';
    portrait.src = portraitSrc;

    const name = el('input');
    name.value = knight.name;
    name.maxLength = KNIGHT_NAME_MAX;
    name.setAttribute('aria-label', `Name von Ritter ${i + 1}`);
    name.addEventListener('change', () => {
      save = renameKnight(save, i, name.value);
      name.value = save.knights[i]!.name;
      storeSave(save);
    });

    const stats = el('span', 'stats');
    stats.innerHTML = formatStats(i);
    li.append(portrait, name, stats);

    for (const [slot, label] of SLOTS) {
      const wrap = el('label', '', label);
      const select = el('select');
      const none = el('option', '', '– ohne –');
      none.value = '';
      select.append(none);
      for (const id of ownedItems(save, slot)) {
        const item = getItem(id);
        const free = freeCount(save, id, i);
        const opt = el('option', '', `${item.name} (${describeBonus(item.bonus)})${free > 0 ? '' : ' – vergeben'}`);
        opt.value = id;
        opt.disabled = free < 1;
        select.append(opt);
      }
      select.value = knight.equipment[slot] ?? '';
      select.addEventListener('change', () => {
        save = equip(save, i, slot, (select.value || null) as ItemId | null);
        storeSave(save);
        // Neu aufbauen: Verfügbarkeit der anderen Ritter hat sich geändert.
        showArmory(armoryReturn);
      });
      wrap.append(select);
      li.append(wrap);
    }
    list.append(li);
  });

  if (!ownedItems(save, 'weapon').length && !ownedItems(save, 'armor').length) {
    const hint = el('li', 'sub', 'Noch keine Beute – gewinne ein Spiel, um Ausrüstung zu erhalten.');
    list.append(hint);
  }
}

function play(level: Level): void {
  showOverlay(null);
  game.start(level);
}

function showResult(state: MatchState, level: Level | null, loot: ItemId | null): void {
  const won = state.winner === HUMAN;
  $('result-title').textContent = won ? 'Sieg!' : 'Niederlage';
  $('result-text').textContent =
    state.winReason === 'knockout'
      ? won
        ? `Alle ${skinText(state.setup.away.name, cosmetics)} wurden vom Feld gerammt.`
        : 'Deine Mannschaft wurde komplett vom Feld gerammt.'
      : `Endstand ${state.score.home} : ${state.score.away}`;

  const lootEl = $('result-loot');
  lootEl.hidden = !won;
  if (won) {
    if (loot) {
      const item = getItem(loot);
      lootEl.textContent = `Beute: ${item.name} (${describeBonus(item.bonus)})`;
    } else if (level) {
      lootEl.textContent = `Von „${getItem(level.loot).name}“ besitzt du schon ${RPG.MAX_ITEM_COPIES} Stück.`;
    }
  }

  const next = won && level ? nextLevel(level) : undefined;
  const nextBtn = $<HTMLButtonElement>('next');
  nextBtn.hidden = !next;
  nextBtn.onclick = () => next && play(next);
  $('retry').onclick = () => level && play(level);
  $('result-armory').onclick = () => showArmory(() => showResult(state, level, loot));
  showOverlay('result');
}

$('to-menu').addEventListener('click', showMenu);
$('quit').addEventListener('click', showMenu);
$('open-armory').addEventListener('click', () => showArmory());
$('armory-back').addEventListener('click', () => armoryReturn());
setupEasterEggs();
showMenu();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  });
}
