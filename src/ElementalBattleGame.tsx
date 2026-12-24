import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, RotateCcw, Swords, Trophy, Users, Zap } from "lucide-react";

type ElementId =
  | "fire" | "water" | "shadow" | "earth" | "psychic" | "electric"
  | "plant" | "ice" | "fairy" | "flying" | "steel" | "poison";

interface ElementInfo {
  id: ElementId;
  name: string;
  symbol: string;
  color: string;
  description: string;
}

interface BattleParticipant {
  id: string;
  name: string;
}

interface Fighter {
  id: string;
  name: string;
  elementId: ElementId;
  hp: number;
  alive: boolean;
  eliminatedAtTurn: number | null;
}

interface BattleLogEntry {
  id: number;
  text: string;
  kind: "normal" | "effective" | "resisted" | "immune" | "defeat" | "victory";
}

interface BattleAction {
  attackerId: string;
  targetId: string;
  effectiveness: number;
  damage: number;
}

interface BattleState {
  status: "assigning" | "running" | "paused" | "finished";
  fighters: Fighter[];
  turn: number;
  attacks: number;
  durationMinutes: number;
  baseDamage: number;
  actionSummary: string;
  log: BattleLogEntry[];
  action: BattleAction[] | null;
  winnerId: string | null;
}

interface Props {
  participants: BattleParticipant[];
}

const TURN_INTERVAL_MS = 650;
const SIMULATION_COUNT = 50;

const ELEMENTS: ElementInfo[] = [
  { id: "fire", name: "Fogo", symbol: "🔥", color: "#f07845", description: "Queimadura e pressão ofensiva." },
  { id: "water", name: "Água", symbol: "💧", color: "#50a8ed", description: "Fluxo e adaptação." },
  { id: "shadow", name: "Sombrio", symbol: "🌑", color: "#9a79d7", description: "Energia das sombras." },
  { id: "earth", name: "Terra", symbol: "🪨", color: "#c59a62", description: "Resistência e impacto." },
  { id: "psychic", name: "Psíquico", symbol: "🔮", color: "#de78b4", description: "Poder mental." },
  { id: "electric", name: "Elétrico", symbol: "⚡", color: "#e8c64e", description: "Velocidade e descarga." },
  { id: "plant", name: "Planta", symbol: "🌿", color: "#72bd73", description: "Natureza e crescimento." },
  { id: "ice", name: "Gelo", symbol: "❄️", color: "#79cbd5", description: "Frio e congelamento." },
  { id: "fairy", name: "Fada", symbol: "✨", color: "#ebd17e", description: "Magia e encantamento." },
  { id: "flying", name: "Voador", symbol: "🪽", color: "#8fc6b7", description: "Agilidade e domínio dos céus." },
  { id: "steel", name: "Aço", symbol: "⚙️", color: "#9ca9bb", description: "Defesa e precisão." },
  { id: "poison", name: "Veneno", symbol: "☠️", color: "#a58ac8", description: "Toxinas e desgaste." },
];

const ELEMENT_BY_ID = Object.fromEntries(ELEMENTS.map((element) => [element.id, element])) as Record<ElementId, ElementInfo>;

// Values are the damage multiplier for the attacking element against the target element.
// 0 = immune, 0.5 = resisted, 1 = normal, 2 = super effective.
const TYPE_CHART: Record<ElementId, Partial<Record<ElementId, number>>> = {
  fire: { plant: 2, ice: 2, steel: 2, water: 0.5 },
  water: { fire: 2, earth: 2, plant: 0.5 },
  shadow: { psychic: 2, fairy: 0.5 },
  earth: { electric: 2, fire: 2, poison: 2, steel: 2, flying: 0, plant: 0.5 },
  psychic: { poison: 2, shadow: 0, steel: 0.5 },
  electric: { water: 2, flying: 2, earth: 0, plant: 0.5 },
  plant: { water: 2, earth: 2, fire: 0.5, ice: 0.5, poison: 0.5, flying: 0.5, steel: 0.5 },
  ice: { plant: 2, earth: 2, flying: 2, fire: 0.5, water: 0.5, steel: 0.5 },
  fairy: { shadow: 2, poison: 0.5, steel: 0.5 },
  flying: { plant: 2, electric: 0.5, ice: 0.5, steel: 0.5 },
  steel: { ice: 2, fairy: 2, fire: 0.5, water: 0.5, electric: 0.5 },
  poison: { plant: 2, fairy: 2, steel: 0, earth: 0.5 },
};

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomElement(): ElementInfo {
  return ELEMENTS[randomInt(0, ELEMENTS.length - 1)];
}

function effectiveness(attacker: ElementId, target: ElementId): number {
  return TYPE_CHART[attacker][target] ?? 1;
}

function appendLog(log: BattleLogEntry[], entry: BattleLogEntry): BattleLogEntry[] {
  return [...log, entry].slice(-14);
}

function averageTypeEffectiveness(): number {
  const values = ELEMENTS.flatMap((attacker) =>
    ELEMENTS.map((target) => effectiveness(attacker.id, target.id)),
  );
  return values.reduce((total, value) => total + value, 0) / values.length;
}

function calculateBaseDamage(durationMinutes: number): number {
  const plannedRounds = Math.max(1, durationMinutes * 60_000 / TURN_INTERVAL_MS);
  // Everyone attacks once per wave. The expected incoming hits per fighter are
  // close to one per wave; the margin compensates for immunities and overkill.
  const expectedEffectiveness = averageTypeEffectiveness();
  return Math.max(0.01, Math.round((100 / (plannedRounds * expectedEffectiveness)) * 1.35 * 1000) / 1000);
}

function formatDamage(value: number): string {
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(value);
}

function formatBattleTime(seconds: number): string {
  const rounded = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(rounded / 60);
  const remainingSeconds = rounded % 60;
  return minutes > 0
    ? minutes + "m " + String(remainingSeconds).padStart(2, "0") + "s"
    : remainingSeconds + "s";
}

function resolveTurn(current: BattleState): BattleState {
  const alive = current.fighters.filter((fighter) => fighter.alive);
  if (alive.length <= 1) {
    const winner = alive[0] ?? null;
    return {
      ...current,
      status: "finished",
      winnerId: winner?.id ?? null,
      action: null,
      actionSummary: winner ? winner.name + " é o último sobrevivente!" : current.actionSummary,
      log: winner
        ? appendLog(current.log, { id: current.turn + 1, text: winner.name + " é o último sobrevivente!", kind: "victory" })
        : current.log,
    };
  }

  // Free-for-all: every living fighter chooses a target independently in the
  // same wave. Targets are selected with replacement, so 5+ fighters may hit
  // the same target. A fighter can attack and be attacked in the same wave.
  const actions: BattleAction[] = alive.map((attacker) => {
    const possibleTargets = alive.filter((fighter) => fighter.id !== attacker.id);
    const target = possibleTargets[randomInt(0, possibleTargets.length - 1)];
    const power = effectiveness(attacker.elementId, target.elementId);
    const targetCountFactor = (alive.length - 1) / alive.length;
    const damageVariation = 0.82 + Math.random() * 0.36;
    const baseDamage = current.baseDamage * targetCountFactor * damageVariation;
    return {
      attackerId: attacker.id,
      targetId: target.id,
      effectiveness: power,
      damage: power === 0 ? 0 : Math.round(baseDamage * power * 100) / 100,
    };
  });

  const incomingDamage = new Map<string, number>();
  const incomingCounts = new Map<string, number>();
  actions.forEach((action) => {
    incomingCounts.set(action.targetId, (incomingCounts.get(action.targetId) ?? 0) + 1);
    if (action.damage > 0) {
      incomingDamage.set(action.targetId, (incomingDamage.get(action.targetId) ?? 0) + action.damage);
    }
  });

  // Resolve all damage together. Someone who is defeated in this wave still
  // completes the attack they already selected for this same wave.
  const nextTurn = current.turn + 1;
  let updatedFighters = current.fighters.map((fighter) => {
    if (!fighter.alive) return fighter;
    const totalDamage = incomingDamage.get(fighter.id) ?? 0;
    const hp = Math.max(0, Math.round((fighter.hp - totalDamage) * 100) / 100);
    return {
      ...fighter,
      hp,
      alive: hp > 0,
      eliminatedAtTurn: hp > 0 ? fighter.eliminatedAtTurn : nextTurn,
    };
  });

  let survivors = updatedFighters.filter((fighter) => fighter.alive);
  let defeatedThisWave = alive.filter((fighter) =>
    !updatedFighters.some((updated) => updated.id === fighter.id && updated.alive),
  );

  // A simultaneous final knockout must still produce exactly one champion.
  // In this rare tie, one of the last combatants survives by a random clutch.
  let tieBreakWinner: Fighter | null = null;
  if (survivors.length === 0) {
    const lastStandId = alive[randomInt(0, alive.length - 1)].id;
    updatedFighters = updatedFighters.map((fighter) =>
      fighter.id === lastStandId ? { ...fighter, hp: 1, alive: true, eliminatedAtTurn: null } : fighter,
    );
    tieBreakWinner = updatedFighters.find((fighter) => fighter.id === lastStandId) ?? null;
    survivors = tieBreakWinner ? [tieBreakWinner] : [];
    if (tieBreakWinner) defeatedThisWave = defeatedThisWave.filter((fighter) => fighter.id !== tieBreakWinner?.id);
  }

  const actionLogs: BattleLogEntry[] = actions.slice(-12).map((action, index) => {
    const attacker = alive.find((fighter) => fighter.id === action.attackerId);
    const target = alive.find((fighter) => fighter.id === action.targetId);
    if (!attacker || !target) {
      return { id: nextTurn * 100 + index, text: "Um ataque foi realizado.", kind: "normal" };
    }
    const attackerElement = ELEMENT_BY_ID[attacker.elementId];
    const targetElement = ELEMENT_BY_ID[target.elementId];
    const kind = action.effectiveness === 0
      ? "immune"
      : action.effectiveness > 1
        ? "effective"
        : action.effectiveness < 1
          ? "resisted"
          : "normal";
    const text = action.effectiveness === 0
      ? attacker.name + " (" + attackerElement.name + ") atacou " + target.name + ", mas " + targetElement.name + " é imune!"
      : attacker.name + " → " + target.name + ": -" + formatDamage(action.damage) + " HP" +
        (action.effectiveness > 1 ? " (super efetivo)" : action.effectiveness < 1 ? " (resistido)" : "");
    return { id: nextTurn * 100 + index, text, kind };
  });

  const focusTargets = [...incomingCounts.entries()]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([id, count]) => {
      const target = alive.find((fighter) => fighter.id === id);
      return target ? target.name + " recebeu " + count + " ataques" : "";
    })
    .filter(Boolean);
  const immuneCount = actions.filter((action) => action.effectiveness === 0).length;
  const summaryParts = [actions.length + " ataques simultâneos"];
  if (focusTargets.length) summaryParts.push("Concentrado: " + focusTargets.join("; "));
  if (immuneCount) summaryParts.push(immuneCount + " ataque(s) bloqueado(s) por imunidade");
  if (defeatedThisWave.length) summaryParts.push(defeatedThisWave.length + " eliminado(s)");
  if (tieBreakWinner) summaryParts.push(tieBreakWinner.name + " sobreviveu ao nocaute simultâneo!");
  const actionSummary = summaryParts.join(" · ");

  const roundSummary: BattleLogEntry = {
    id: nextTurn * 100 + 99,
    text: "Rodada " + nextTurn + ": " + actionSummary + ".",
    kind: tieBreakWinner ? "victory" : defeatedThisWave.length ? "defeat" : "normal",
  };
  const nextLog = [...current.log, ...actionLogs, roundSummary].slice(-14);

  if (survivors.length === 1) {
    const winner = survivors[0];
    return {
      ...current,
      fighters: updatedFighters,
      turn: nextTurn,
      attacks: current.attacks + actions.length,
      status: "finished",
      winnerId: winner.id,
      action: actions,
      actionSummary,
      log: appendLog(nextLog, {
        id: nextTurn * 100 + 100,
        text: winner.name + " venceu a batalha e ficou como único sobrevivente!",
        kind: "victory",
      }),
    };
  }

  return {
    ...current,
    fighters: updatedFighters,
    turn: nextTurn,
    attacks: current.attacks + actions.length,
    action: actions,
    actionSummary,
    log: nextLog,
  };
}


interface ElementalArenaCanvasProps {
  fighters: Fighter[];
  actions: BattleAction[] | null;
  status: BattleState["status"];
  turn: number;
  winnerId: string | null;
}

const ARENA_WIDTH = 1200;
const ARENA_HEIGHT = 700;

function arenaPoint(index: number, count: number, spread = 1): { x: number; y: number } {
  if (count <= 1) return { x: 600, y: 420 };
  const angle = index * 2.399963229728653;
  const radius = Math.sqrt((index + 0.45) / Math.max(1, count)) * 0.84 * spread;
  const wobble = Math.sin(index * 17.17) * 5 * spread;
  return {
    x: 600 + Math.cos(angle) * 440 * radius + wobble,
    y: 420 + Math.sin(angle) * 196 * radius + Math.cos(index * 9.3) * 3 * spread,
  };
}

function fighterShortName(name: string): string {
  return name.length > 12 ? name.slice(0, 11) + "…" : name;
}

function drawArenaBackground(ctx: CanvasRenderingContext2D, turn: number, alive: number, total: number): void {
  const background = ctx.createLinearGradient(0, 0, 0, ARENA_HEIGHT);
  background.addColorStop(0, "#101a2b");
  background.addColorStop(0.43, "#26364a");
  background.addColorStop(1, "#101d25");
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

  const skyGlow = ctx.createRadialGradient(600, 250, 20, 600, 300, 620);
  skyGlow.addColorStop(0, "rgba(105,146,178,.27)");
  skyGlow.addColorStop(1, "rgba(15,24,38,0)");
  ctx.fillStyle = skyGlow;
  ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

  // Stadium stands: layered curved terraces and tiny crowd lights.
  for (let row = 0; row < 7; row++) {
    ctx.beginPath();
    ctx.ellipse(600, 184 + row * 11, 558 - row * 8, 243 - row * 8, 0, Math.PI, Math.PI * 2);
    ctx.strokeStyle = row % 2 === 0 ? "rgba(125,157,190,.22)" : "rgba(42,61,81,.8)";
    ctx.lineWidth = 12;
    ctx.stroke();
  }
  for (let i = 0; i < 920; i++) {
    const x = (i * 83 + (i % 7) * 13) % 1180 + 10;
    const y = 25 + ((i * 47 + (i % 11) * 19) % 162);
    const shade = i % 5 === 0 ? "rgba(233,197,125,.58)" : i % 3 === 0 ? "rgba(102,192,181,.48)" : "rgba(174,194,217,.31)";
    ctx.fillStyle = shade;
    ctx.fillRect(x, y, i % 4 === 0 ? 2.5 : 1.5, i % 4 === 0 ? 2.5 : 1.5);
  }

  // Floodlights.
  for (const x of [88, 1112]) {
    const glow = ctx.createRadialGradient(x, 120, 5, x, 120, 125);
    glow.addColorStop(0, "rgba(219,235,255,.24)");
    glow.addColorStop(1, "rgba(219,235,255,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x - 130, 0, 260, 260);
    ctx.fillStyle = "#d6e3f2";
    ctx.shadowColor = "#cce4ff";
    ctx.shadowBlur = 18;
    for (let light = -2; light <= 2; light++) {
      ctx.beginPath();
      ctx.arc(x + light * 8, 112 + Math.abs(light) * 3, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
  }

  // Stadium rim and arena floor.
  ctx.beginPath();
  ctx.ellipse(600, 432, 548, 250, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#121a25";
  ctx.fill();
  ctx.strokeStyle = "#7d8ea2";
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(600, 425, 516, 226, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#314a42";
  ctx.fill();
  ctx.strokeStyle = "#87a99a";
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(600, 420, 499, 211, 0, 0, Math.PI * 2);
  ctx.clip();

  const turf = ctx.createLinearGradient(0, 204, 0, 640);
  turf.addColorStop(0, "#49795c");
  turf.addColorStop(0.5, "#32664c");
  turf.addColorStop(1, "#244a3b");
  ctx.fillStyle = turf;
  ctx.fillRect(90, 200, 1020, 445);

  // Subtle turf lanes.
  for (let stripe = 0; stripe < 12; stripe++) {
    ctx.fillStyle = stripe % 2 === 0 ? "rgba(184,222,166,.035)" : "rgba(7,35,27,.045)";
    ctx.fillRect(120 + stripe * 83, 205, 42, 430);
  }
  for (let i = 0; i < 520; i++) {
    const x = (i * 137) % 1000 + 100;
    const y = (i * 67) % 430 + 205;
    ctx.fillStyle = i % 2 ? "rgba(214,238,185,.045)" : "rgba(8,37,26,.05)";
    ctx.fillRect(x, y, 2, 2);
  }

  // Battle field markings.
  ctx.strokeStyle = "rgba(226,242,222,.43)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(600, 420, 410, 160, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(600, 420, 170, 75, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(120, 420);
  ctx.lineTo(1080, 420);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(600, 420, 38, 18, 0, 0, Math.PI * 2);
  ctx.stroke();
  for (const x of [238, 962]) {
    ctx.beginPath();
    ctx.ellipse(x, 420, 68, 42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 72, 370);
    ctx.lineTo(x + 72, 370);
    ctx.stroke();
  }

  // Glowing edge lines and corner markings.
  ctx.strokeStyle = "rgba(189,231,190,.18)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(600, 420, 485, 198, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Scoreboard overlay.
  ctx.save();
  ctx.fillStyle = "rgba(9,16,27,.8)";
  ctx.strokeStyle = "rgba(153,178,203,.35)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(24, 18, 340, 62, 13);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#9ce7c9";
  ctx.font = "800 11px Inter, system-ui, sans-serif";
  ctx.fillText("ESTÁDIO ELEMENTAL", 42, 42);
  ctx.fillStyle = "#e9f1f7";
  ctx.font = "700 18px Inter, system-ui, sans-serif";
  ctx.fillText("TODOS CONTRA TODOS", 42, 64);

  ctx.fillStyle = "rgba(9,16,27,.8)";
  ctx.strokeStyle = "rgba(153,178,203,.35)";
  ctx.beginPath();
  ctx.roundRect(1010, 18, 166, 62, 13);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#a9b9cb";
  ctx.font = "700 9px Inter, system-ui, sans-serif";
  ctx.fillText("RODADA", 1030, 42);
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 21px Inter, system-ui, sans-serif";
  ctx.fillText(String(turn).padStart(2, "0"), 1030, 66);
  ctx.fillStyle = "#8fdfbb";
  ctx.font = "700 9px Inter, system-ui, sans-serif";
  ctx.fillText(alive + " / " + total + " VIVOS", 1080, 53);
  ctx.restore();
}

function drawCreature(
  ctx: CanvasRenderingContext2D,
  fighter: Fighter,
  point: { x: number; y: number },
  offset: { x: number; y: number },
  incomingCount: number,
  winner: boolean,
): void {
  const element = ELEMENT_BY_ID[fighter.elementId];
  const x = point.x + offset.x;
  const y = point.y + offset.y;
  const color = element.color;

  ctx.save();
  if (winner) {
    ctx.translate(x, y);
    ctx.scale(1.25, 1.25);
    ctx.translate(-x, -y);
  }

  // Ground shadow and elemental aura.
  ctx.beginPath();
  ctx.ellipse(x, y + 14, 17, 6, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(5,13,18,.42)";
  ctx.fill();

  if (winner) {
    ctx.beginPath();
    ctx.arc(x, y, 26, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,218,135,.85)";
    ctx.lineWidth = 2;
    ctx.shadowColor = "#ffe3a0";
    ctx.shadowBlur = 18;
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  // Original, simple creature silhouette with elemental coloring.
  ctx.fillStyle = color;
  ctx.strokeStyle = "#111923";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 8, y - 8);
  ctx.lineTo(x - 13, y - 19);
  ctx.lineTo(x - 3, y - 14);
  ctx.lineTo(x + 5, y - 14);
  ctx.lineTo(x + 13, y - 19);
  ctx.lineTo(x + 10, y - 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const body = ctx.createRadialGradient(x - 4, y - 7, 2, x, y, 19);
  body.addColorStop(0, "#fff2d7");
  body.addColorStop(0.15, color);
  body.addColorStop(1, "#18222d");
  ctx.beginPath();
  ctx.ellipse(x, y, 13, 15, 0, 0, Math.PI * 2);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Tiny arms.
  ctx.beginPath();
  ctx.arc(x - 13, y + 3, 4, 0, Math.PI * 2);
  ctx.arc(x + 13, y + 3, 4, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = "#17212b";
  ctx.lineWidth = 1.3;
  ctx.stroke();

  // Eyes and mouth.
  ctx.fillStyle = "#f6fbff";
  ctx.beginPath();
  ctx.arc(x - 4.5, y - 2, 3.3, 0, Math.PI * 2);
  ctx.arc(x + 4.5, y - 2, 3.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#14202c";
  ctx.beginPath();
  ctx.arc(x - 4, y - 1.5, 1.4, 0, Math.PI * 2);
  ctx.arc(x + 5, y - 1.5, 1.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#17212b";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(x, y + 5, 3, .15, Math.PI - .15);
  ctx.stroke();

  // Element badge over the creature's head.
  ctx.beginPath();
  ctx.arc(x + 13, y - 14, 8.5, 0, Math.PI * 2);
  ctx.fillStyle = "#101925";
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.font = "11px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(element.symbol, x + 13, y - 14);

  // Health bar, name tag and focus marker.
  const barWidth = 31;
  ctx.fillStyle = "rgba(6,13,21,.82)";
  ctx.fillRect(x - barWidth / 2, y + 19, barWidth, 4);
  ctx.fillStyle = fighter.hp > 50 ? "#79d6a5" : fighter.hp > 20 ? "#e9c36c" : "#ed777d";
  ctx.fillRect(x - barWidth / 2, y + 19, barWidth * Math.max(0, fighter.hp) / 100, 4);

  ctx.font = "700 8px Inter, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const label = fighterShortName(fighter.name);
  const labelWidth = Math.max(38, ctx.measureText(label).width + 8);
  ctx.fillStyle = "rgba(7,14,23,.76)";
  ctx.beginPath();
  ctx.roundRect(x - labelWidth / 2, y + 25, labelWidth, 12, 4);
  ctx.fill();
  ctx.fillStyle = "#ecf3f8";
  ctx.fillText(label, x, y + 27);

  if (incomingCount > 1) {
    ctx.beginPath();
    ctx.arc(x - 16, y - 15, 9, 0, Math.PI * 2);
    ctx.fillStyle = "#a53e55";
    ctx.fill();
    ctx.strokeStyle = "#ffc1c8";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.font = "900 8px Inter, system-ui, sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillText("×" + incomingCount, x - 16, y - 15);
  }

  ctx.restore();
}

interface ArenaCamera {
  zoom: number;
  centerX: number;
  centerY: number;
}

function drawElementalStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerRadius: number,
  innerRadius: number,
  rotation = 0,
): void {
  ctx.beginPath();
  for (let point = 0; point < 8; point++) {
    const radius = point % 2 === 0 ? outerRadius : innerRadius;
    const angle = rotation + point * Math.PI / 4 - Math.PI / 2;
    const px = x + Math.cos(angle) * radius;
    const py = y + Math.sin(angle) * radius;
    if (point === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function drawElementalProjectile(
  ctx: CanvasRenderingContext2D,
  attacker: Fighter,
  source: { x: number; y: number },
  target: { x: number; y: number },
  control: { x: number; y: number },
  progress: number,
  index: number,
  now: number,
  power: number,
): void {
  const element = ELEMENT_BY_ID[attacker.elementId];
  const color = element.color;
  const t = Math.min(1, Math.max(0, progress * 1.28));
  const inverse = 1 - t;
  const x = inverse * inverse * source.x + 2 * inverse * t * control.x + t * t * target.x;
  const y = inverse * inverse * source.y + 2 * inverse * t * control.y + t * t * target.y;
  const pulse = 0.72 + Math.sin(now / 75 + index) * 0.18;

  ctx.save();
  ctx.globalAlpha = power === 0 ? 0.24 : 0.88;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = power > 1 ? 18 : 11;
  ctx.lineWidth = power > 1 ? 3.6 : 2.4;

  if (element.id === "electric") {
    ctx.beginPath();
    ctx.moveTo(source.x, source.y);
    for (let step = 1; step <= 9; step++) {
      const ratio = step / 9;
      const baseX = source.x + (target.x - source.x) * ratio;
      const baseY = source.y + (target.y - source.y) * ratio;
      const dx = target.x - source.x;
      const dy = target.y - source.y;
      const distance = Math.max(1, Math.hypot(dx, dy));
      const offset = step === 9 ? 0 : Math.sin(now / 35 + index * 2 + step * 2.2) * 9;
      ctx.lineTo(baseX - dy / distance * offset, baseY + dx / distance * offset);
    }
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(source.x, source.y);
    ctx.quadraticCurveTo(control.x, control.y, target.x, target.y);
    if (element.id === "shadow") ctx.setLineDash([7, 7]);
    if (element.id === "plant") ctx.lineWidth = 4;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.shadowBlur = 0;
  ctx.globalAlpha = power === 0 ? 0.45 : 1;

  switch (element.id) {
    case "fire": {
      ctx.beginPath();
      ctx.arc(x, y, 6.5 * pulse, 0, Math.PI * 2);
      ctx.fillStyle = "#fff0bd";
      ctx.fill();
      for (let spark = 0; spark < 4; spark++) {
        const angle = now / 95 + index + spark * Math.PI / 2;
        ctx.beginPath();
        ctx.arc(x + Math.cos(angle) * (9 + spark), y + Math.sin(angle) * (7 + spark), 2.2, 0, Math.PI * 2);
        ctx.fillStyle = spark % 2 ? "#ff9b50" : "#ffe08a";
        ctx.fill();
      }
      break;
    }
    case "water": {
      ctx.beginPath();
      ctx.arc(x, y, 7 * pulse, 0, Math.PI * 2);
      ctx.fillStyle = "#c9f6ff";
      ctx.fill();
      ctx.strokeStyle = "#66c9fa";
      for (let ring = 0; ring < 2; ring++) {
        ctx.beginPath();
        ctx.arc(x, y, 11 + ring * 5 + pulse * 2, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (let bubble = 0; bubble < 3; bubble++) {
        ctx.beginPath();
        ctx.arc(x + Math.sin(now / 110 + bubble) * 10, y - 8 - bubble * 4, 2.2, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
    case "shadow": {
      const orb = ctx.createRadialGradient(x - 2, y - 2, 1, x, y, 12);
      orb.addColorStop(0, "#f1dcff");
      orb.addColorStop(0.35, "#a98be8");
      orb.addColorStop(1, "#34204f");
      ctx.beginPath();
      ctx.arc(x, y, 10 * pulse, 0, Math.PI * 2);
      ctx.fillStyle = orb;
      ctx.fill();
      ctx.strokeStyle = "#c9a4ff";
      ctx.beginPath();
      ctx.ellipse(x, y, 15, 6, now / 180, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case "earth": {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(now / 260 + index);
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(8, -3);
      ctx.lineTo(6, 8);
      ctx.lineTo(-5, 10);
      ctx.lineTo(-9, 0);
      ctx.closePath();
      ctx.fillStyle = "#d8b47f";
      ctx.fill();
      ctx.strokeStyle = "#795c39";
      ctx.stroke();
      ctx.restore();
      break;
    }
    case "psychic": {
      ctx.beginPath();
      ctx.arc(x, y, 7 * pulse, 0, Math.PI * 2);
      ctx.fillStyle = "#ffe0f3";
      ctx.fill();
      ctx.strokeStyle = "#ed8bc9";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y, 15, 6, now / 160, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(x, y, 6, 15, -now / 160, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case "electric": {
      ctx.beginPath();
      ctx.arc(x, y, 5.5 * pulse, 0, Math.PI * 2);
      ctx.fillStyle = "#fff8b1";
      ctx.fill();
      ctx.strokeStyle = "#fff2a0";
      ctx.lineWidth = 2;
      for (let spark = 0; spark < 4; spark++) {
        const angle = now / 45 + spark * Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(angle) * 8, y + Math.sin(angle) * 8);
        ctx.lineTo(x + Math.cos(angle) * 14, y + Math.sin(angle) * 14);
        ctx.stroke();
      }
      break;
    }
    case "plant": {
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#d6ffd2";
      ctx.fill();
      for (let leaf = 0; leaf < 3; leaf++) {
        ctx.save();
        ctx.translate(x + Math.cos(leaf * 2.1 + now / 120) * 10, y + Math.sin(leaf * 2.1 + now / 120) * 7);
        ctx.rotate(leaf * 1.4 + now / 280);
        ctx.beginPath();
        ctx.ellipse(0, 0, 5, 2.5, 0, 0, Math.PI * 2);
        ctx.fillStyle = leaf % 2 ? "#92e58f" : "#d5ffc2";
        ctx.fill();
        ctx.restore();
      }
      break;
    }
    case "ice": {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(now / 300 + index);
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(7, -3);
      ctx.lineTo(5, 8);
      ctx.lineTo(0, 11);
      ctx.lineTo(-6, 4);
      ctx.lineTo(-7, -4);
      ctx.closePath();
      ctx.fillStyle = "#e3fcff";
      ctx.fill();
      ctx.strokeStyle = "#70d1e4";
      ctx.stroke();
      ctx.restore();
      break;
    }
    case "fairy": {
      ctx.fillStyle = "#fff2b9";
      for (let sparkle = 0; sparkle < 4; sparkle++) {
        const angle = now / 140 + sparkle * Math.PI / 2;
        drawElementalStar(ctx, x + Math.cos(angle) * 10, y + Math.sin(angle) * 8, 5, 1.8, angle);
      }
      break;
    }
    case "flying": {
      ctx.strokeStyle = "#dbfff1";
      ctx.lineWidth = 2.2;
      for (let feather = 0; feather < 3; feather++) {
        const shift = feather * 6 - 6;
        ctx.beginPath();
        ctx.moveTo(x - 8, y + shift);
        ctx.quadraticCurveTo(x + 1, y + shift - 7, x + 10, y + shift - 2);
        ctx.stroke();
      }
      break;
    }
    case "steel": {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(now / 190 + index);
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(8, 0);
      ctx.lineTo(0, 10);
      ctx.lineTo(-8, 0);
      ctx.closePath();
      ctx.fillStyle = "#e4edf7";
      ctx.fill();
      ctx.strokeStyle = "#8599b2";
      ctx.stroke();
      ctx.restore();
      break;
    }
    case "poison": {
      ctx.beginPath();
      ctx.arc(x, y, 7 * pulse, 0, Math.PI * 2);
      ctx.fillStyle = "#d9b2ff";
      ctx.fill();
      ctx.strokeStyle = "#9e76ca";
      for (let bubble = 0; bubble < 3; bubble++) {
        ctx.beginPath();
        ctx.arc(x + Math.cos(now / 100 + bubble * 2) * 10, y + Math.sin(now / 100 + bubble * 2) * 9, 2.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
  }

  if (progress > 0.55 && progress < 1) {
    const impactSize = 8 + Math.sin(progress * Math.PI * 5 + index) * 4;
    ctx.globalAlpha = (1 - progress) * 1.5;
    ctx.strokeStyle = power === 0 ? "#d7c3fa" : color;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(target.x, target.y, impactSize, 0, Math.PI * 2);
    ctx.stroke();
    if (element.id === "fire" || element.id === "electric" || element.id === "fairy") {
      for (let spark = 0; spark < 4; spark++) {
        const angle = spark * Math.PI / 2 + now / 90;
        ctx.beginPath();
        ctx.arc(target.x + Math.cos(angle) * (impactSize + 4), target.y + Math.sin(angle) * (impactSize + 4), 2, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function ElementalArenaCanvas({ fighters, actions, status, turn, winnerId }: ElementalArenaCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraRef = useRef<ArenaCamera>({ zoom: 1, centerX: 600, centerY: 420 });
  const lastPointsRef = useRef<Map<string, { x: number; y: number }>>(new Map());

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = ARENA_WIDTH * pixelRatio;
    canvas.height = ARENA_HEIGHT * pixelRatio;
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

    const livingFighters = fighters.filter((fighter) => fighter.alive);
    const targetZoom = livingFighters.length <= 1
      ? 3.4
      : Math.min(3.4, Math.sqrt(SIMULATION_COUNT / livingFighters.length));
    const spread = 1 / targetZoom;
    const points = new Map<string, { x: number; y: number }>();
    livingFighters.forEach((fighter, index) => {
      points.set(fighter.id, arenaPoint(index, livingFighters.length, spread));
    });

    // Keep the previous position for a fighter eliminated in the latest wave.
    // Their final projectile can finish its animation, but their creature is no
    // longer drawn, so the arena stays clean.
    fighters.forEach((fighter, index) => {
      if (!points.has(fighter.id)) {
        points.set(
          fighter.id,
          lastPointsRef.current.get(fighter.id) ?? arenaPoint(index, fighters.length),
        );
      }
    });
    lastPointsRef.current = new Map(points);

    const livingPoints = livingFighters
      .map((fighter) => points.get(fighter.id))
      .filter((point): point is { x: number; y: number } => Boolean(point));
    const targetCenter = livingPoints.length
      ? {
          x: livingPoints.reduce((sum, point) => sum + point.x, 0) / livingPoints.length,
          y: livingPoints.reduce((sum, point) => sum + point.y, 0) / livingPoints.length,
        }
      : { x: 600, y: 420 };

    const startCamera = { ...cameraRef.current };
    const targetCamera: ArenaCamera = {
      zoom: targetZoom,
      centerX: targetCenter.x,
      centerY: targetCenter.y,
    };
    const fighterById = new Map(fighters.map((fighter) => [fighter.id, fighter]));
    const attackByFighter = new Map<string, BattleAction>();
    (actions ?? []).forEach((action) => attackByFighter.set(action.attackerId, action));

    const startTime = performance.now();
    let frame = 0;

    const drawFrame = (now: number) => {
      const elapsed = now - startTime;
      const progress = status === "running" && actions?.length
        ? Math.min(1, Math.max(0, elapsed / TURN_INTERVAL_MS))
        : 1;
      const eased = progress * progress * (3 - 2 * progress);
      const cameraProgress = Math.min(1, elapsed / 560);
      const cameraEase = cameraProgress * cameraProgress * (3 - 2 * cameraProgress);
      const camera: ArenaCamera = {
        zoom: startCamera.zoom + (targetCamera.zoom - startCamera.zoom) * cameraEase,
        centerX: startCamera.centerX + (targetCamera.centerX - startCamera.centerX) * cameraEase,
        centerY: startCamera.centerY + (targetCamera.centerY - startCamera.centerY) * cameraEase,
      };
      cameraRef.current = camera;

      drawArenaBackground(
        ctx,
        turn,
        livingFighters.length,
        fighters.length,
      );

      ctx.save();
      ctx.translate(ARENA_WIDTH / 2, ARENA_HEIGHT / 2);
      ctx.scale(camera.zoom, camera.zoom);
      ctx.translate(-camera.centerX, -camera.centerY);

      // A soft spotlight keeps the remaining combatants as the focal point.
      if (status === "finished" && winnerId) {
        const glow = ctx.createRadialGradient(600, 420, 8, 600, 420, 105);
        glow.addColorStop(0, "rgba(255,225,153,.34)");
        glow.addColorStop(0.55, "rgba(255,196,104,.12)");
        glow.addColorStop(1, "rgba(255,196,104,0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.ellipse(600, 420, 120, 100, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // All attack trails are drawn together, including the final actions from
      // fighters eliminated in this wave.
      (actions ?? []).forEach((action, index) => {
        const source = points.get(action.attackerId);
        const target = points.get(action.targetId);
        const attacker = fighterById.get(action.attackerId);
        if (!source || !target || !attacker) return;

        const dx = target.x - source.x;
        const dy = target.y - source.y;
        const distance = Math.max(1, Math.hypot(dx, dy));
        const perpendicularX = -dy / distance;
        const perpendicularY = dx / distance;
        const bend = ((index % 5) - 2) * 10;
        const control = {
          x: (source.x + target.x) / 2 + perpendicularX * bend,
          y: (source.y + target.y) / 2 + perpendicularY * bend - 12,
        };
        drawElementalProjectile(
          ctx,
          attacker,
          source,
          target,
          control,
          eased,
          index,
          now,
          action.effectiveness,
        );
      });

      // Only living participants are drawn. The camera recenters and tightens
      // around them as the field empties.
      livingFighters.forEach((fighter) => {
        const point = points.get(fighter.id);
        if (!point) return;
        const outgoing = attackByFighter.get(fighter.id);
        const target = outgoing ? points.get(outgoing.targetId) : undefined;
        let offsetX = 0;
        let offsetY = 0;
        if (target && status === "running" && progress < 1) {
          const lunge = Math.sin(progress * Math.PI) * 0.35;
          offsetX += (target.x - point.x) * lunge;
          offsetY += (target.y - point.y) * lunge;
        }
        const incoming = (actions ?? []).filter((action) => action.targetId === fighter.id).length;
        if (incoming > 0 && status === "running" && progress > 0.48 && progress < 0.95) {
          const shake = Math.sin(progress * 62 + point.x) * Math.min(5, incoming * 1.25) * (1 - progress * 0.35);
          offsetX += shake;
          offsetY += Math.cos(progress * 55 + point.y) * Math.min(3, incoming * .7);
        }
        drawCreature(
          ctx,
          fighter,
          point,
          { x: offsetX, y: offsetY },
          incoming,
          fighter.id === winnerId,
        );
      });

      ctx.restore();

      // Ambient sparks remain in the stadium's fixed camera space.
      for (let i = 0; i < 24; i++) {
        const phase = now / 900 + i * 1.7;
        const x = 95 + ((i * 197 + phase * 7) % 1010);
        const y = 190 + ((i * 61 + Math.sin(phase) * 10) % 440);
        ctx.fillStyle = "rgba(226,244,222,.18)";
        ctx.fillRect(x, y, 2, 2);
      }

      if (status === "finished" && winnerId) {
        const champion = fighterById.get(winnerId);
        if (champion) {
          ctx.save();
          ctx.fillStyle = "rgba(16,22,31,.88)";
          ctx.strokeStyle = "rgba(237,207,136,.7)";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(375, 105, 450, 58, 13);
          ctx.fill();
          ctx.stroke();
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = "#edcf88";
          ctx.font = "900 10px Inter, system-ui, sans-serif";
          ctx.fillText("CAMPEÃO DA ARENA", 600, 124);
          ctx.fillStyle = "#fff4d8";
          ctx.font = "900 19px Inter, system-ui, sans-serif";
          ctx.fillText(champion.name, 600, 146);
          ctx.restore();
        }
      }

      const animateAttack = status === "running" && Boolean(actions?.length) && progress < 1;
      if (cameraProgress < 1 || animateAttack) {
        frame = window.requestAnimationFrame(drawFrame);
      }
    };

    frame = window.requestAnimationFrame(drawFrame);
    return () => window.cancelAnimationFrame(frame);
  }, [fighters, actions, status, turn, winnerId]);

  return (
    <div className="elemental-scene-shell">
      <canvas
        ref={canvasRef}
        className="elemental-arena-canvas"
        role="img"
        aria-label="Arena de batalha elemental com câmera dinâmica, participantes vivos e ataques com efeitos elementais"
      />
      <div className="elemental-scene-footer">
        <span><i className="scene-dot alive" /> Vivo</span>
        <span>Eliminados aparecem na lista ao lado</span>
        <span>Emblema sobre a criatura = elemento</span>
      </div>
    </div>
  );
}



  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = ARENA_WIDTH * pixelRatio;
    canvas.height = ARENA_HEIGHT * pixelRatio;
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

    const points = new Map<string, { x: number; y: number }>();
    fighters.forEach((fighter, index) => points.set(fighter.id, arenaPoint(index, fighters.length)));
    const attackByFighter = new Map<string, BattleAction>();
    const incomingCounts = new Map<string, number>();
    (actions ?? []).forEach((action) => {
      attackByFighter.set(action.attackerId, action);
      incomingCounts.set(action.targetId, (incomingCounts.get(action.targetId) ?? 0) + 1);
    });

    const startTime = performance.now();
    let frame = 0;

    const drawFrame = (now: number) => {
      const progress = status === "running" && actions?.length
        ? Math.min(1, Math.max(0, (now - startTime) / TURN_INTERVAL_MS))
        : 1;
      const eased = progress * progress * (3 - 2 * progress);

      drawArenaBackground(
        ctx,
        turn,
        fighters.filter((fighter) => fighter.alive).length,
        fighters.length,
      );

      // Every living fighter gets an independent target. All attack trails are
      // visible together so pile-ons and crossfire read as one chaotic wave.
      (actions ?? []).forEach((action, index) => {
        const source = points.get(action.attackerId);
        const target = points.get(action.targetId);
        const attacker = fighters.find((fighter) => fighter.id === action.attackerId);
        if (!source || !target || !attacker) return;

        const dx = target.x - source.x;
        const dy = target.y - source.y;
        const distance = Math.max(1, Math.hypot(dx, dy));
        const perpendicularX = -dy / distance;
        const perpendicularY = dx / distance;
        const bend = ((index % 5) - 2) * 10;
        const controlX = (source.x + target.x) / 2 + perpendicularX * bend;
        const controlY = (source.y + target.y) / 2 + perpendicularY * bend - 12;
        const color = ELEMENT_BY_ID[attacker.elementId].color;

        ctx.save();
        ctx.globalAlpha = action.effectiveness === 0 ? 0.23 : 0.5;
        ctx.strokeStyle = color;
        ctx.lineWidth = action.effectiveness > 1 ? 2.8 : 1.8;
        ctx.shadowColor = color;
        ctx.shadowBlur = action.effectiveness > 1 ? 13 : 7;
        ctx.beginPath();
        ctx.moveTo(source.x, source.y);
        ctx.quadraticCurveTo(controlX, controlY, target.x, target.y);
        ctx.stroke();
        ctx.shadowBlur = 0;

        const projectileT = Math.min(1, Math.max(0, eased * 1.28));
        const inverseT = 1 - projectileT;
        const projectileX = inverseT * inverseT * source.x + 2 * inverseT * projectileT * controlX + projectileT * projectileT * target.x;
        const projectileY = inverseT * inverseT * source.y + 2 * inverseT * projectileT * controlY + projectileT * projectileT * target.y;
        if (progress < 0.92) {
          ctx.beginPath();
          ctx.arc(projectileX, projectileY, action.effectiveness > 1 ? 5.5 : 4, 0, Math.PI * 2);
          ctx.fillStyle = color;
          ctx.globalAlpha = 0.95;
          ctx.shadowColor = color;
          ctx.shadowBlur = 15;
          ctx.fill();
        }
        if (progress > 0.55 && progress < 1) {
          const impactSize = 8 + Math.sin(progress * Math.PI * 5 + index) * 4;
          ctx.beginPath();
          ctx.arc(target.x, target.y, impactSize, 0, Math.PI * 2);
          ctx.strokeStyle = action.effectiveness === 0 ? "#c6adf6" : color;
          ctx.globalAlpha = (1 - progress) * 1.25;
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.restore();
      });

      // Draw each creature after projectiles; the attacker lunges toward its
      // own target while hit targets shake from incoming attacks.
      fighters.forEach((fighter) => {
        const point = points.get(fighter.id);
        if (!point) return;
        const outgoing = attackByFighter.get(fighter.id);
        const target = outgoing ? points.get(outgoing.targetId) : undefined;
        let offsetX = 0;
        let offsetY = 0;
        if (target && status === "running" && progress < 1) {
          const lunge = Math.sin(progress * Math.PI) * 0.35;
          offsetX += (target.x - point.x) * lunge;
          offsetY += (target.y - point.y) * lunge;
        }
        const incoming = incomingCounts.get(fighter.id) ?? 0;
        if (incoming > 0 && status === "running" && progress > 0.48 && progress < 0.95) {
          const shake = Math.sin(progress * 62 + point.x) * Math.min(5, incoming * 1.25) * (1 - progress * 0.35);
          offsetX += shake;
          offsetY += Math.cos(progress * 55 + point.y) * Math.min(3, incoming * .7);
        }
        drawCreature(
          ctx,
          fighter,
          point,
          { x: offsetX, y: offsetY },
          incoming,
          fighter.id === winnerId,
        );
      });

      // Ambient arena sparks.
      for (let i = 0; i < 24; i++) {
        const phase = now / 900 + i * 1.7;
        const x = 95 + ((i * 197 + phase * 7) % 1010);
        const y = 190 + ((i * 61 + Math.sin(phase) * 10) % 440);
        ctx.fillStyle = "rgba(226,244,222,.18)";
        ctx.fillRect(x, y, 2, 2);
      }

      if (status === "running" && actions?.length && progress < 1) {
        frame = window.requestAnimationFrame(drawFrame);
      }
    };

    frame = window.requestAnimationFrame(drawFrame);
    return () => window.cancelAnimationFrame(frame);
  }, [fighters, actions, status, turn, winnerId]);

  return (
    <div className="elemental-scene-shell">
      <canvas
        ref={canvasRef}
        className="elemental-arena-canvas"
        role="img"
        aria-label="Arena de batalha elemental com os participantes, seus elementos e ataques simultâneos"
      />
      <div className="elemental-scene-footer">
        <span><i className="scene-dot alive" /> Vivo</span>
        <span><i className="scene-dot defeated" /> Derrotado</span>
        <span>Emblema sobre a criatura = elemento</span>
      </div>
    </div>
  );
}

export default function ElementalBattleGame({ participants }: Props) {
  const [battle, setBattle] = useState<BattleState | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [simulationMode, setSimulationMode] = useState(true);
  const [selectedDuration, setSelectedDuration] = useState(1);

  const simulatedParticipants = useMemo(
    () => Array.from({ length: SIMULATION_COUNT }, (_, index) => ({
      id: "simulation-player-" + String(index + 1).padStart(2, "0"),
      name: "Jogador " + String(index + 1).padStart(2, "0"),
    })),
    [],
  );
  const activeParticipants = simulationMode ? simulatedParticipants : participants;
  const activeCount = activeParticipants.length;
  const aliveCount = useMemo(
    () => battle?.fighters.filter((fighter) => fighter.alive).length ?? 0,
    [battle],
  );
  const winner = battle?.fighters.find((fighter) => fighter.id === battle.winnerId) ?? null;
  const eliminatedFighters = battle?.fighters
    .filter((fighter) => !fighter.alive && fighter.id !== battle.winnerId)
    .sort((a, b) => (b.eliminatedAtTurn ?? 0) - (a.eliminatedAtTurn ?? 0)) ?? [];
  const recentLogs = battle?.log.slice().reverse() ?? [];

  useEffect(() => {
    if (!battle) return;

    if (battle.status === "assigning") {
      const timer = window.setTimeout(() => {
        setBattle((current) => current?.status === "assigning"
          ? {
              ...current,
              status: "running",
              log: appendLog(current.log, { id: 0, text: "A batalha começou! Os combatentes estão livres para atacar.", kind: "normal" }),
            }
          : current);
      }, 1450);
      return () => window.clearTimeout(timer);
    }

    if (battle.status === "running") {
      const timer = window.setTimeout(() => {
        setBattle((current) => current?.status === "running" ? resolveTurn(current) : current);
      }, TURN_INTERVAL_MS);
      return () => window.clearTimeout(timer);
    }
  }, [battle?.status, battle?.turn]);

  const startBattle = () => {
    if (activeParticipants.length < 2) return;
    const fighters: Fighter[] = activeParticipants.map((participant) => ({
      id: participant.id,
      name: participant.name,
      elementId: randomElement().id,
      hp: 100,
      alive: true,
      eliminatedAtTurn: null,
    }));
    const baseDamage = calculateBaseDamage(selectedDuration);
    setBattle({
      status: "assigning",
      fighters,
      turn: 0,
      attacks: 0,
      durationMinutes: selectedDuration,
      baseDamage,
      actionSummary: "Preparando ataques simultâneos...",
      log: [{
        id: -1,
        text: "Os " + fighters.length + " combatentes receberam elementos aleatórios. Duração escolhida: " + selectedDuration + " minuto(s). Dano base: " + baseDamage + " HP por ataque.",
        kind: "normal",
      }],
      action: null,
      winnerId: null,
    });
  };

  const togglePause = () => {
    setBattle((current) => {
      if (!current) return current;
      if (current.status === "running") return { ...current, status: "paused" };
      if (current.status === "paused") return { ...current, status: "running" };
      return current;
    });
  };

  const resetBattle = () => setBattle(null);

  return (
    <>
      <section className="page-heading games-heading">
        <div>
          <span className="eyebrow">PIW SORTEIOS · MODOS ESPECIAIS</span>
          <h1>Jogos</h1>
          <p>Minijogos para transformar os participantes em um espetáculo ao vivo.</p>
        </div>
        <div className="round-pill elemental-round-pill"><Swords size={14} /> BATALHA ELEMENTAL</div>
      </section>

      <section className="elemental-intro panel">
        <div className="elemental-intro-icon">⚔️</div>
        <div className="elemental-intro-copy">
          <span className="eyebrow">JOGO 01 · SOBREVIVÊNCIA</span>
          <h2>Batalha Elemental</h2>
          <p>Cada participante recebe um elemento aleatório. Os combatentes escolhem alvos ao acaso e lutam até restar apenas um sobrevivente.</p>
        </div>
        <div className="elemental-participant-total">
          <Users size={16} />
          <strong>{activeCount}</strong>
          <span>{simulationMode ? "jogadores simulados" : "participantes ativos"}</span>
        </div>
      </section>

      <section className="elemental-controls panel">
        <div className="elemental-setup">
          <strong>{battle ? "Batalha em andamento" : "Preparar batalha"}</strong>
          <small>
            {battle
              ? battle.status === "finished"
                ? "Batalha encerrada."
                : battle.status === "paused"
                  ? "A batalha está pausada."
                  : battle.status === "assigning"
                    ? "Distribuindo elementos aleatórios..."
                    : "Os ataques e alvos são definidos aleatoriamente."
              : simulationMode
                ? "Modo de teste isolado: 50 jogadores fictícios. Não altera a lista real."
                : "Será usada a lista atual de participantes ativos da aba Sorteio."}
          </small>
          {!battle && (
            <div className="elemental-source-switch" role="group" aria-label="Origem dos participantes">
              <button className={simulationMode ? "selected" : ""} type="button" onClick={() => setSimulationMode(true)}>
                Simular 50 jogadores
              </button>
              <button className={!simulationMode ? "selected" : ""} type="button" onClick={() => setSimulationMode(false)}>
                Participantes reais
              </button>
            </div>
          )}
          {!battle && (
            <label className="elemental-duration-control">
              <span>Duração da luta</span>
              <select value={selectedDuration} onChange={(event) => setSelectedDuration(Number(event.target.value))}>
                {[1, 2, 3, 4].map((minutes) => <option key={minutes} value={minutes}>{minutes} {minutes === 1 ? "minuto" : "minutos"}</option>)}
              </select>
              <small>O dano é ajustado para aproximar a luta desse tempo.</small>
            </label>
          )}
        </div>
        <div className="elemental-control-buttons">
          {battle?.status === "running" || battle?.status === "paused" ? (
            <button className="elemental-secondary-button" type="button" onClick={togglePause}>
              {battle.status === "running" ? <Pause size={15} /> : <Play size={15} />}
              {battle.status === "running" ? "Pausar" : "Continuar"}
            </button>
          ) : null}
          {battle ? (
            <button className="elemental-secondary-button" type="button" onClick={resetBattle}>
              <RotateCcw size={15} /> Nova batalha
            </button>
          ) : (
            <button className="elemental-primary-button" type="button" onClick={startBattle} disabled={activeCount < 2}>
              <Swords size={16} /> Sortear elementos e começar
            </button>
          )}
        </div>
      </section>

      {activeCount < 2 && !battle && !simulationMode && (
        <div className="elemental-empty panel">
          <Users size={27} />
          <strong>Precisamos de pelo menos 2 participantes</strong>
          <span>Conecte o chat na aba Sorteio e aguarde as inscrições para iniciar a batalha.</span>
        </div>
      )}

      {battle && (
        <>
          {battle.status === "finished" && winner && (
            <section className="elemental-champion">
              <div className="elemental-champion-symbol">{ELEMENT_BY_ID[winner.elementId].symbol}</div>
              <div>
                <span className="eyebrow">ÚLTIMO SOBREVIVENTE</span>
                <h2>{winner.name} venceu!</h2>
                <p>{ELEMENT_BY_ID[winner.elementId].name} foi o elemento campeão após {battle.attacks.toLocaleString("pt-BR")} ataques simultâneos e {formatBattleTime(battle.turn * TURN_INTERVAL_MS / 1000)}. Duração escolhida: {battle.durationMinutes} min.</p>
              </div>
              <Trophy className="elemental-champion-trophy" size={31} />
            </section>
          )}

          <div className="elemental-battle-layout">
            <section className="panel elemental-arena">
              <div className="elemental-arena-header">
                <div>
                  <span className="eyebrow">ARENA DE COMBATE</span>
                  <h2>{battle.status === "finished" ? "Batalha finalizada" : battle.status === "paused" ? "Batalha pausada" : "Todos contra todos"}</h2>
                </div>
                <div className="elemental-live-stats">
                  <span><strong>{aliveCount}</strong> vivos</span>
                  <span><strong>{battle.fighters.length - aliveCount}</strong> derrotados</span>
                  <span><strong>{battle.attacks.toLocaleString("pt-BR")}</strong> ataques</span>
                  <span><strong>{battle.turn}</strong> rodadas</span>
                  <span><strong>{formatBattleTime(battle.turn * TURN_INTERVAL_MS / 1000)}</strong> tempo</span>
                  <span><strong>{battle.durationMinutes} min</strong> alvo</span>
                </div>
              </div>

              {battle.action && battle.status !== "assigning" && (
                <div className={"elemental-last-action " + (battle.action.every((action) => action.effectiveness === 0) ? "immune" : battle.action.some((action) => action.effectiveness > 1) ? "effective" : "")}>
                  <Zap size={15} />
                  <span>{battle.actionSummary}</span>
                  <strong>{battle.action.length} simultâneos</strong>
                </div>
              )}

              <ElementalArenaCanvas
                fighters={battle.fighters}
                actions={battle.action}
                status={battle.status}
                turn={battle.turn}
                winnerId={battle.winnerId}
              />
            </section>

            <aside className="panel elemental-log-panel">
              <div className="panel-title">
                <div><span className="eyebrow">AO VIVO</span><h2>Registro da batalha</h2></div>
                <span className="elemental-log-count">{battle.log.length}</span>
              </div>
              <div className="elemental-log-list">
                {recentLogs.length ? recentLogs.map((entry) => (
                  <div className={"elemental-log-entry " + entry.kind} key={entry.id}>
                    <span>#{entry.id < 0 ? "—" : entry.id}</span>
                    <p>{entry.text}</p>
                  </div>
                )) : <p className="empty-inline">Aguardando o primeiro ataque.</p>}
              </div>
              <section className="elemental-eliminated">
                <div className="elemental-eliminated-header">
                  <div>
                    <span className="eyebrow">FORA DE COMBATE</span>
                    <h3>Participantes eliminados</h3>
                  </div>
                  <span className="elemental-eliminated-count">{eliminatedFighters.length}</span>
                </div>
                <div className="elemental-eliminated-list">
                  {eliminatedFighters.length ? eliminatedFighters.map((fighter) => (
                    <div className="elemental-eliminated-item" key={fighter.id}>
                      <span className="elemental-eliminated-symbol">{ELEMENT_BY_ID[fighter.elementId].symbol}</span>
                      <span className="elemental-eliminated-name">{fighter.name}</span>
                      <small>Rodada {fighter.eliminatedAtTurn ?? "—"}</small>
                    </div>
                  )) : <p className="elemental-eliminated-empty">Ninguém foi eliminado ainda.</p>}
                </div>
              </section>
              {battle.status === "paused" && <div className="elemental-paused-note">Batalha pausada pelo organizador.</div>}
            </aside>
          </div>
        </>
      )}

      <section className="elemental-rules panel">
        <button className="elemental-rules-toggle" type="button" onClick={() => setShowRules((value) => !value)}>
          <span><strong>Elementos e regras de combate</strong><small>Vantagens, resistências e imunidades</small></span>
          <span>{showRules ? "Ocultar" : "Ver regras"}</span>
        </button>
        <div className="elemental-type-list">
          {ELEMENTS.map((element) => (
            <span className="elemental-type-chip" key={element.id} style={{ borderColor: element.color + "66", color: element.color }}>
              {element.symbol} {element.name}
            </span>
          ))}
        </div>
        {showRules && (
          <div className="elemental-rules-content">
            <div className="elemental-rule-explainer">
              <span><strong>2×</strong> Super efetivo</span>
              <span><strong>1×</strong> Dano normal</span>
              <span><strong>0,5×</strong> Resistido</span>
              <span><strong>0×</strong> Imune: não recebe dano</span>
            </div>
            <p>Todos os combatentes vivos escolhem um alvo aleatório ao mesmo tempo em cada rodada. Os alvos podem se repetir: 5 ou mais jogadores podem atacar a mesma pessoa, e quem ataca também pode ser atacado nessa rodada. Cada combatente começa com 100 HP. Elementos repetidos são permitidos. A imunidade bloqueia completamente o dano daquele tipo de ataque.</p>
            <p className="elemental-immunity-note">Imunidades nesta versão: Terra não recebe dano de Elétrico; Sombrio não recebe dano de Psíquico; Voador não recebe dano de Terra; Aço não recebe dano de Veneno.</p>
          </div>
        )}
      </section>
    </>
  );
}
