import { useEffect, useMemo, useRef, useState } from "react";
import { List, Pause, Play, RotateCcw, Swords, Trophy, Users, Zap } from "lucide-react";

type ElementId =
  | "normal" | "fire" | "water" | "electric" | "plant" | "ice"
  | "fighting" | "poison" | "earth" | "flying" | "psychic" | "bug"
  | "rock" | "ghost" | "dragon" | "shadow" | "steel" | "fairy";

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
  elementIds: ElementId[];
  hp: number;
  alive: boolean;
  eliminatedAtTurn: number | null;
  placement: number | null;
}

interface BattleLogEntry {
  id: number;
  text: string;
  kind: "normal" | "effective" | "resisted" | "immune" | "defeat" | "victory";
}

interface BattleAction {
  attackerId: string;
  targetId: string;
  attackTypeId: ElementId;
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
  targetById: Record<string, string>;
  threatByFighter: Record<string, Record<string, number>>;
}

interface Props {
  participants: BattleParticipant[];
}

const TURN_INTERVAL_MS = 650;
const SIMULATION_COUNT = 50;

const ELEMENTS: ElementInfo[] = [
  { id: "normal", name: "Normal", symbol: "⭐", color: "#a8a77a", description: "Equilíbrio e versatilidade." },
  { id: "fire", name: "Fogo", symbol: "🔥", color: "#ee8130", description: "Calor e força explosiva." },
  { id: "water", name: "Água", symbol: "💧", color: "#6390f0", description: "Fluxo e adaptação." },
  { id: "electric", name: "Elétrico", symbol: "⚡", color: "#f7d02c", description: "Energia e velocidade." },
  { id: "plant", name: "Planta", symbol: "🌿", color: "#7ac74c", description: "Natureza e crescimento." },
  { id: "ice", name: "Gelo", symbol: "❄️", color: "#96d9d6", description: "Frio e congelamento." },
  { id: "fighting", name: "Lutador", symbol: "🥊", color: "#c22e28", description: "Força física e técnica." },
  { id: "poison", name: "Veneno", symbol: "☠️", color: "#a33ea1", description: "Toxinas e desgaste." },
  { id: "earth", name: "Terra", symbol: "🌍", color: "#e2bf65", description: "Solo, rocha e tremores." },
  { id: "flying", name: "Voador", symbol: "🪽", color: "#a98ff3", description: "Agilidade e domínio dos céus." },
  { id: "psychic", name: "Psíquico", symbol: "🔮", color: "#f95587", description: "Poder mental." },
  { id: "bug", name: "Inseto", symbol: "🐛", color: "#a6b91a", description: "Instinto e adaptação." },
  { id: "rock", name: "Pedra", symbol: "🪨", color: "#b6a136", description: "Defesa e impacto." },
  { id: "ghost", name: "Fantasma", symbol: "👻", color: "#735797", description: "Mistério e energia espiritual." },
  { id: "dragon", name: "Dragão", symbol: "🐉", color: "#6f35fc", description: "Poder ancestral." },
  { id: "shadow", name: "Sombrio", symbol: "🌑", color: "#705746", description: "Astúcia e energia das sombras." },
  { id: "steel", name: "Aço", symbol: "⚙️", color: "#b7b7ce", description: "Resistência e precisão." },
  { id: "fairy", name: "Fada", symbol: "✨", color: "#d685ad", description: "Magia e encantamento." },
];

const ELEMENT_BY_ID = Object.fromEntries(ELEMENTS.map((element) => [element.id, element])) as Record<ElementId, ElementInfo>;

// Multipliers follow the modern Pokémon type chart.
const TYPE_CHART: Record<ElementId, Partial<Record<ElementId, number>>> = {
  normal: { rock: 0.5, ghost: 0, steel: 0.5 },
  fire: { fire: 0.5, water: 0.5, rock: 0.5, dragon: 0.5, plant: 2, ice: 2, bug: 2, steel: 2 },
  water: { water: 0.5, plant: 0.5, dragon: 0.5, fire: 2, earth: 2, rock: 2 },
  electric: { electric: 0.5, plant: 0.5, dragon: 0.5, water: 2, flying: 2, earth: 0 },
  plant: { fire: 0.5, plant: 0.5, poison: 0.5, flying: 0.5, bug: 0.5, dragon: 0.5, steel: 0.5, water: 2, earth: 2, rock: 2 },
  ice: { fire: 0.5, water: 0.5, ice: 0.5, steel: 0.5, plant: 2, earth: 2, flying: 2, dragon: 2 },
  fighting: { poison: 0.5, flying: 0.5, psychic: 0.5, bug: 0.5, fairy: 0.5, normal: 2, ice: 2, rock: 2, shadow: 2, steel: 2, ghost: 0 },
  poison: { poison: 0.5, earth: 0.5, rock: 0.5, ghost: 0.5, plant: 2, fairy: 2, steel: 0 },
  earth: { plant: 0.5, bug: 0.5, fire: 2, electric: 2, poison: 2, rock: 2, steel: 2, flying: 0 },
  flying: { electric: 0.5, rock: 0.5, steel: 0.5, plant: 2, fighting: 2, bug: 2 },
  psychic: { psychic: 0.5, steel: 0.5, shadow: 0, fighting: 2, poison: 2 },
  bug: { fire: 0.5, fighting: 0.5, poison: 0.5, flying: 0.5, ghost: 0.5, steel: 0.5, fairy: 0.5, plant: 2, psychic: 2, shadow: 2 },
  rock: { fighting: 0.5, earth: 0.5, steel: 0.5, fire: 2, ice: 2, flying: 2, bug: 2 },
  ghost: { normal: 0, shadow: 0.5, ghost: 2, psychic: 2 },
  dragon: { steel: 0.5, fairy: 0, dragon: 2 },
  shadow: { fighting: 0.5, shadow: 0.5, fairy: 0.5, psychic: 2, ghost: 2 },
  steel: { fire: 0.5, water: 0.5, electric: 0.5, steel: 0.5, ice: 2, rock: 2, fairy: 2 },
  fairy: { fire: 0.5, poison: 0.5, steel: 0.5, fighting: 2, dragon: 2, shadow: 2 },
};

// These nine double-type combinations have not been used by any Pokémon form.
function typePairKey(first: ElementId, second: ElementId): string {
  return [first, second].sort().join("|");
}
const UNUSED_DUAL_COMBINATIONS = new Set([
  "normal|rock",
  "bug|normal",
  "normal|steel",
  "ice|normal",
  "ice|poison",
  "earth|fairy",
  "ghost|rock",
  "bug|dragon",
  "fairy|fire",
]);

function assignRandomTyping(): ElementId[] {
  // Stage 1: decide mono-typing or dual-typing before rolling any type.
  const hasDualTyping = Math.random() < 0.3;

  // Stage 2: roll the primary type.
  const primary = ELEMENTS[randomInt(0, ELEMENTS.length - 1)].id;
  if (!hasDualTyping) return [primary];

  // Stage 3: only choose a secondary type if that exact pair exists officially.
  const validSecondary = ELEMENTS.filter((element) =>
    element.id !== primary && !UNUSED_DUAL_COMBINATIONS.has(typePairKey(primary, element.id)),
  );
  if (!validSecondary.length) return [primary];
  return [primary, validSecondary[randomInt(0, validSecondary.length - 1)].id];
}

function getTypeEffectiveness(attackingType: ElementId, defendingTypes: ElementId[]): number {
  return defendingTypes.reduce(
    (multiplier, defendingType) => multiplier * (TYPE_CHART[attackingType][defendingType] ?? 1),
    1,
  );
}

function formatTyping(typeIds: ElementId[]): string {
  return typeIds.map((id) => ELEMENT_BY_ID[id].name).join("/");
}

function formatTypingSymbols(typeIds: ElementId[]): string {
  return typeIds.map((id) => ELEMENT_BY_ID[id].symbol).join("");
}

function formatMultiplier(value: number): string {
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(value) + "×";
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function createInitialTargets(fighters: Fighter[]): Record<string, string> {
  return Object.fromEntries(fighters.map((fighter) => {
    const opponents = fighters.filter((candidate) => candidate.id !== fighter.id);
    return [fighter.id, opponents[randomInt(0, opponents.length - 1)].id];
  }));
}

function appendLog(log: BattleLogEntry[], entry: BattleLogEntry): BattleLogEntry[] {
  return [...log, entry].slice(-14);
}

function averageTypeEffectiveness(): number {
  const singleValues = ELEMENTS.flatMap((attacker) =>
    ELEMENTS.map((target) => getTypeEffectiveness(attacker.id, [target.id])),
  );
  const legalPairs: ElementId[][] = [];
  for (let first = 0; first < ELEMENTS.length; first++) {
    for (let second = first + 1; second < ELEMENTS.length; second++) {
      const a = ELEMENTS[first].id;
      const b = ELEMENTS[second].id;
      if (!UNUSED_DUAL_COMBINATIONS.has(typePairKey(a, b))) legalPairs.push([a, b]);
    }
  }
  const dualValues = ELEMENTS.flatMap((attacker) =>
    legalPairs.map((targetTypes) => getTypeEffectiveness(attacker.id, targetTypes)),
  );
  const singleAverage = singleValues.reduce((sum, value) => sum + value, 0) / singleValues.length;
  const dualAverage = dualValues.reduce((sum, value) => sum + value, 0) / dualValues.length;
  return singleAverage * 0.7 + dualAverage * 0.3;
}

function calculateBaseDamage(durationMinutes: number): number {
  const plannedRounds = Math.max(1, durationMinutes * 60_000 / TURN_INTERVAL_MS);
  // Everyone attacks once per wave. The expected incoming hits per fighter are
  // close to one per wave; the margin compensates for immunities and overkill.
  const expectedEffectiveness = averageTypeEffectiveness();
  // Every simulated strike uses one of the attacker's own types, so it receives STAB.
  return Math.max(0.01, Math.round((100 / (plannedRounds * expectedEffectiveness * 1.5)) * 1.35 * 1000) / 1000);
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
      fighters: current.fighters.map((fighter) =>
        fighter.id === winner?.id ? { ...fighter, placement: 1 } : fighter,
      ),
      status: "finished",
      winnerId: winner?.id ?? null,
      action: null,
      actionSummary: winner ? winner.name + " é o último sobrevivente!" : current.actionSummary,
      log: winner
        ? appendLog(current.log, { id: current.turn + 1, text: winner.name + " é o último sobrevivente!", kind: "victory" })
        : current.log,
    };
  }

  // A target remains locked between waves. Only death or a higher threat
  // score can cause a target change.
  const targetById = { ...current.targetById };
  const actions: BattleAction[] = alive.map((attacker) => {
    const possibleTargets = alive.filter((fighter) => fighter.id !== attacker.id);
    let target = possibleTargets.find((fighter) => fighter.id === targetById[attacker.id]);
    if (!target) {
      const threatTable = current.threatByFighter[attacker.id] ?? {};
      const ranked = possibleTargets
        .map((fighter) => ({ fighter, threat: threatTable[fighter.id] ?? 0 }))
        .sort((a, b) => b.threat - a.threat);
      target = ranked[0]?.threat > 0
        ? ranked[0].fighter
        : possibleTargets[randomInt(0, possibleTargets.length - 1)];
      targetById[attacker.id] = target.id;
    }
    const attackTypeId = attacker.elementIds[randomInt(0, attacker.elementIds.length - 1)];
    const power = getTypeEffectiveness(attackTypeId, target.elementIds);
    const targetCountFactor = (alive.length - 1) / alive.length;
    const damageVariation = 0.82 + Math.random() * 0.36;
    const baseDamage = current.baseDamage * targetCountFactor * damageVariation;
    return {
      attackerId: attacker.id,
      targetId: target.id,
      attackTypeId,
      effectiveness: power,
      damage: power === 0 ? 0 : Math.round(baseDamage * power * 1.5 * 100) / 100,
    };
  });

  const incomingDamage = new Map<string, number>();
  const incomingCounts = new Map<string, number>();
  const attacksByTarget = new Map<string, BattleAction[]>();
  actions.forEach((action) => {
    incomingCounts.set(action.targetId, (incomingCounts.get(action.targetId) ?? 0) + 1);
    const group = attacksByTarget.get(action.targetId) ?? [];
    group.push(action);
    attacksByTarget.set(action.targetId, group);
    if (action.damage > 0) {
      incomingDamage.set(action.targetId, (incomingDamage.get(action.targetId) ?? 0) + action.damage);
    }
  });

  // Aggro tracks real HP damage, not blocked attacks or excess overkill.
  const threatByFighter: Record<string, Record<string, number>> = Object.fromEntries(
    current.fighters.map((fighter) => [fighter.id, { ...(current.threatByFighter[fighter.id] ?? {}) }]),
  );
  attacksByTarget.forEach((targetActions, targetId) => {
    const target = alive.find((fighter) => fighter.id === targetId);
    if (!target) return;
    const requested = targetActions.reduce((sum, action) => sum + action.damage, 0);
    if (requested <= 0) return;
    const appliedRatio = Math.min(target.hp, requested) / requested;
    targetActions.forEach((action) => {
      const dealt = Math.round(action.damage * appliedRatio * 100) / 100;
      if (dealt > 0) {
        threatByFighter[targetId][action.attackerId] =
          (threatByFighter[targetId][action.attackerId] ?? 0) + dealt;
      }
    });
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

  const nextTargetById = { ...targetById };
  const agroChanges: string[] = [];
  if (survivors.length > 1) {
    survivors.forEach((defender) => {
      const previousTargetId = targetById[defender.id];
      const currentTarget = survivors.find((fighter) =>
        fighter.id === previousTargetId && fighter.id !== defender.id,
      );
      const threatTable = threatByFighter[defender.id] ?? {};
      const ranked = survivors
        .filter((fighter) => fighter.id !== defender.id)
        .map((fighter) => ({ fighter, threat: threatTable[fighter.id] ?? 0 }))
        .sort((a, b) => b.threat - a.threat);
      const topThreat = ranked[0];
      let nextTarget = currentTarget;
      if (topThreat && topThreat.threat > 0) {
        const currentThreat = currentTarget ? threatTable[currentTarget.id] ?? 0 : -1;
        if (!currentTarget || topThreat.threat > currentThreat + 0.01) nextTarget = topThreat.fighter;
      }
      if (!nextTarget) {
        const candidates = survivors.filter((fighter) => fighter.id !== defender.id);
        nextTarget = topThreat && topThreat.threat > 0
          ? topThreat.fighter
          : candidates[randomInt(0, candidates.length - 1)];
      }
      if (!nextTarget) return;
      nextTargetById[defender.id] = nextTarget.id;
      if (previousTargetId && previousTargetId !== nextTarget.id) {
        agroChanges.push(defender.name + " → " + nextTarget.name);
      }
    });
  }

  const previouslyEliminated = current.fighters.filter((fighter) => !fighter.alive).length;
  const sameWaveRanking = [...defeatedThisWave];
  // Fisher-Yates: randomly order participants eliminated in the same wave.
  for (let index = sameWaveRanking.length - 1; index > 0; index--) {
    const swapIndex = randomInt(0, index);
    [sameWaveRanking[index], sameWaveRanking[swapIndex]] = [
      sameWaveRanking[swapIndex],
      sameWaveRanking[index],
    ];
  }
  const placementById = new Map<string, number>();
  sameWaveRanking.forEach((fighter, index) => {
    placementById.set(fighter.id, current.fighters.length - previouslyEliminated - index);
  });
  updatedFighters = updatedFighters.map((fighter) => {
    const placement = placementById.get(fighter.id);
    if (placement !== undefined) return { ...fighter, placement };
    if (survivors.length === 1 && survivors[0].id === fighter.id) return { ...fighter, placement: 1 };
    return fighter;
  });

  const actionLogs: BattleLogEntry[] = actions.slice(-12).map((action, index) => {
    const attacker = alive.find((fighter) => fighter.id === action.attackerId);
    const target = alive.find((fighter) => fighter.id === action.targetId);
    if (!attacker || !target) {
      return { id: nextTurn * 100 + index, text: "Um ataque foi realizado.", kind: "normal" };
    }
    const attackElement = ELEMENT_BY_ID[action.attackTypeId];
    const attackerTypes = formatTyping(attacker.elementIds);
    const targetTypes = formatTyping(target.elementIds);
    const kind = action.effectiveness === 0
      ? "immune"
      : action.effectiveness > 1
        ? "effective"
        : action.effectiveness < 1
          ? "resisted"
          : "normal";
    const text = action.effectiveness === 0
      ? attacker.name + " (" + attackerTypes + ") usou " + attackElement.name + " contra " + target.name + " (" + targetTypes + "), mas o alvo é imune (0×)!"
      : attacker.name + " (" + attackerTypes + ") usou " + attackElement.name + " em " + target.name + " (" + targetTypes + "): -" + formatDamage(action.damage) + " HP (" + formatMultiplier(action.effectiveness) + ")";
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
  if (agroChanges.length) summaryParts.push("Agro mudou: " + agroChanges.slice(0, 4).join("; "));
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
      targetById: nextTargetById,
      threatByFighter,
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
    targetById: nextTargetById,
    threatByFighter,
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

interface ArenaPosition {
  x: number;
  y: number;
}

interface ArenaMovementPlan {
  from: ArenaPosition;
  to: ArenaPosition;
}

function clampArenaPosition(position: ArenaPosition): ArenaPosition {
  return {
    x: Math.max(150, Math.min(1050, position.x)),
    y: Math.max(250, Math.min(585, position.y)),
  };
}

function randomArenaPosition(occupied: ArenaPosition[]): ArenaPosition {
  let candidate: ArenaPosition = { x: 600, y: 420 };
  for (let attempt = 0; attempt < 180; attempt++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = Math.sqrt(Math.random());
    candidate = clampArenaPosition({
      x: 600 + Math.cos(angle) * 455 * radius,
      y: 420 + Math.sin(angle) * 165 * radius,
    });
    if (occupied.every((position) => Math.hypot(position.x - candidate.x, position.y - candidate.y) > 58)) return candidate;
  }
  return candidate;
}

function stableMovementSeed(id: string): number {
  let hash = 2166136261;
  for (let index = 0; index < id.length; index++) {
    hash ^= id.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967295;
}

function planRoamingPosition(
  from: ArenaPosition,
  target: ArenaPosition,
  fighterId: string,
  turn: number,
  lane: number,
): ArenaPosition {
  const seed = stableMovementSeed(fighterId);
  const dx = target.x - from.x;
  const dy = target.y - from.y;
  const distance = Math.max(1, Math.hypot(dx, dy));
  const heading = Math.atan2(dy, dx);

  if (distance > 190) {
    const approach = Math.min(92, Math.max(28, distance - 145));
    const lateral = Math.sin(turn * 0.72 + seed * 19) * (34 + Math.min(lane, 5) * 7);
    const forwardWander = Math.cos(turn * 0.48 + seed * 27) * 23;
    return clampArenaPosition({
      x: from.x + Math.cos(heading) * (approach + forwardWander) - Math.sin(heading) * lateral,
      y: from.y + Math.sin(heading) * (approach + forwardWander) + Math.cos(heading) * lateral,
    });
  }

  const currentAngle = Math.atan2(from.y - target.y, from.x - target.x);
  const direction = seed >= 0.5 ? 1 : -1;
  const orbitStep = 0.42 + 0.16 * (0.5 + 0.5 * Math.sin(turn * 0.83 + seed * 23));
  const nextAngle = currentAngle + direction * orbitStep;
  const radius = 104 + (lane % 4) * 25 + Math.floor(lane / 4) * 8;
  const finalRadius = radius + Math.sin(turn * 0.64 + seed * 17) * 13;
  return clampArenaPosition({
    x: target.x + Math.cos(nextAngle) * finalRadius,
    y: target.y + Math.sin(nextAngle) * finalRadius,
  });
}

function fighterShortName(name: string): string {
  return name.length > 12 ? name.slice(0, 11) + "…" : name;
}

function drawArenaBackground(ctx: CanvasRenderingContext2D, turn: number, alive: number, total: number): void {
  // Vector-only stadium artwork: no stretched background bitmap or blur filter.
  const sky = ctx.createLinearGradient(0, 0, 0, ARENA_HEIGHT);
  sky.addColorStop(0, "#0b1423");
  sky.addColorStop(.34, "#1b2a3b");
  sky.addColorStop(.68, "#263b3d");
  sky.addColorStop(1, "#101a24");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

  const domeGlow = ctx.createRadialGradient(600, 185, 25, 600, 205, 650);
  domeGlow.addColorStop(0, "rgba(104,157,169,.2)");
  domeGlow.addColorStop(.65, "rgba(57,91,105,.08)");
  domeGlow.addColorStop(1, "rgba(9,17,29,0)");
  ctx.fillStyle = domeGlow;
  ctx.fillRect(0, 0, ARENA_WIDTH, 430);

  // Layered stone dome above the spectator stands.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(ARENA_WIDTH, 0);
  ctx.lineTo(ARENA_WIDTH, 166);
  ctx.quadraticCurveTo(600, 58, 0, 166);
  ctx.closePath();
  const roof = ctx.createLinearGradient(0, 0, 0, 170);
  roof.addColorStop(0, "#182638");
  roof.addColorStop(.72, "#293b4b");
  roof.addColorStop(1, "#172536");
  ctx.fillStyle = roof;
  ctx.fill();
  ctx.strokeStyle = "rgba(177,199,205,.28)";
  ctx.lineWidth = 3;
  ctx.stroke();
  for (let rib = 0; rib < 7; rib++) {
    const x = 70 + rib * 176;
    ctx.beginPath();
    ctx.moveTo(x, 4);
    ctx.quadraticCurveTo(600 + (x - 600) * .38, 78, x + (x - 600) * .12, 155);
    ctx.strokeStyle = rib % 2 ? "rgba(119,151,167,.19)" : "rgba(204,190,151,.2)";
    ctx.lineWidth = 5;
    ctx.stroke();
  }
  ctx.restore();

  // Curved seating tiers, stone dividers and individual crowd lights.
  for (let row = 0; row < 9; row++) {
    const y = 176 + row * 12;
    ctx.beginPath();
    ctx.ellipse(600, y + 54, 590 - row * 10, 278 - row * 10, 0, Math.PI, Math.PI * 2);
    ctx.strokeStyle = row % 3 === 0 ? "rgba(191,174,137,.44)" : "rgba(114,145,160,.34)";
    ctx.lineWidth = row % 3 === 0 ? 5 : 2;
    ctx.stroke();
  }
  for (let row = 0; row < 8; row++) {
    for (let column = 0; column < 74; column++) {
      const x = 18 + column * 16 + (row % 2) * 7;
      const y = 27 + row * 17 + Math.abs(x - 600) * .055;
      const choice = (column * 13 + row * 7) % 11;
      ctx.fillStyle = choice === 0
        ? "rgba(232,197,126,.82)"
        : choice < 3
          ? "rgba(101,196,181,.7)"
          : choice < 6
            ? "rgba(173,197,218,.66)"
            : "rgba(107,128,151,.62)";
      ctx.fillRect(x, y, choice % 3 === 0 ? 3 : 2, choice % 3 === 0 ? 3 : 2);
    }
  }

  // Heavy pillars and vertical stone ribs frame the stands.
  [82, 344, 856, 1118].forEach((x, index) => {
    const pillar = ctx.createLinearGradient(x - 13, 86, x + 15, 86);
    pillar.addColorStop(0, "#243344");
    pillar.addColorStop(.5, "#687783");
    pillar.addColorStop(1, "#1c2b3b");
    ctx.fillStyle = pillar;
    ctx.fillRect(x - 12, 86, 24, 158);
    ctx.fillStyle = "#8b9693";
    ctx.fillRect(x - 18, 91, 36, 7);
    ctx.fillRect(x - 16, 235, 32, 8);
    ctx.strokeStyle = "rgba(224,212,177,.38)";
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 8, 104, 16, 119);
    ctx.fillStyle = index % 2 ? "rgba(81,132,139,.3)" : "rgba(186,151,91,.24)";
    ctx.fillRect(x - 5, 112, 10, 102);
  });

  // Elemental house banners.
  const banners = [
    { x: 250, color: "#e98b52" },
    { x: 475, color: "#73b9d0" },
    { x: 725, color: "#a68add" },
    { x: 950, color: "#83c78a" },
  ];
  banners.forEach((banner, index) => {
    ctx.save();
    ctx.fillStyle = "rgba(12,20,31,.78)";
    ctx.strokeStyle = "rgba(198,183,148,.6)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(banner.x - 23, 151);
    ctx.lineTo(banner.x + 23, 151);
    ctx.lineTo(banner.x + 18, 207);
    ctx.lineTo(banner.x, 222);
    ctx.lineTo(banner.x - 18, 207);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = banner.color;
    ctx.globalAlpha = .86;
    drawElementalStar(ctx, banner.x, 181, 12, 5, index * .16);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = banner.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(banner.x, 157);
    ctx.lineTo(banner.x, 166);
    ctx.stroke();
    ctx.restore();
  });

  // Wall braziers and floodlights use restrained, local highlights.
  [112, 1088].forEach((x, index) => {
    const glow = ctx.createRadialGradient(x, 150, 2, x, 150, 86);
    glow.addColorStop(0, "rgba(229,237,222,.2)");
    glow.addColorStop(1, "rgba(229,237,222,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x - 88, 62, 176, 176);
    ctx.fillStyle = "#dce8df";
    ctx.shadowColor = "#d7e8da";
    ctx.shadowBlur = 8;
    for (let light = -2; light <= 2; light++) {
      ctx.beginPath();
      ctx.arc(x + light * 7, 143 + Math.abs(light) * 2, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    ctx.fillStyle = index ? "#bd9860" : "#6c9e9c";
    ctx.fillRect(x - 8, 157, 16, 21);
    ctx.fillStyle = "#293746";
    ctx.fillRect(x - 13, 176, 26, 5);
  });

  // Raised stone platform and layered metal rim.
  ctx.beginPath();
  ctx.ellipse(600, 444, 557, 252, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0,0,0,.44)";
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(600, 432, 550, 250, 0, 0, Math.PI * 2);
  const outerStone = ctx.createLinearGradient(0, 194, 0, 682);
  outerStone.addColorStop(0, "#68777a");
  outerStone.addColorStop(.18, "#2b3b43");
  outerStone.addColorStop(.62, "#1b2933");
  outerStone.addColorStop(1, "#647071");
  ctx.fillStyle = outerStone;
  ctx.fill();
  ctx.strokeStyle = "#c1b18a";
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(600, 425, 528, 230, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#283b3d";
  ctx.fill();
  ctx.strokeStyle = "#9aab96";
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(600, 420, 510, 214, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#405c4c";
  ctx.fill();

  // Combat floor: radial stone-and-grass surface with crisp geometry.
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(600, 420, 498, 202, 0, 0, Math.PI * 2);
  ctx.clip();

  const floor = ctx.createRadialGradient(600, 365, 30, 600, 420, 570);
  floor.addColorStop(0, "#5d8064");
  floor.addColorStop(.46, "#42694f");
  floor.addColorStop(1, "#233e39");
  ctx.fillStyle = floor;
  ctx.fillRect(90, 210, 1020, 425);

  for (let sector = 0; sector < 24; sector++) {
    const start = sector * Math.PI / 12;
    ctx.beginPath();
    ctx.moveTo(600, 420);
    ctx.arc(600, 420, 500, start, start + Math.PI / 12);
    ctx.closePath();
    ctx.fillStyle = sector % 2 === 0 ? "rgba(218,225,184,.035)" : "rgba(6,26,27,.055)";
    ctx.fill();
  }

  // Low-contrast tile grid.
  ctx.strokeStyle = "rgba(205,221,190,.12)";
  ctx.lineWidth = 1;
  for (let y = 250; y <= 610; y += 36) {
    ctx.beginPath();
    ctx.moveTo(100, y);
    ctx.lineTo(1100, y + ((y / 36) % 2 ? 5 : -5));
    ctx.stroke();
  }
  for (let x = 150; x <= 1050; x += 54) {
    ctx.beginPath();
    ctx.moveTo(x, 215);
    ctx.lineTo(x + (x % 2 ? 12 : -12), 625);
    ctx.stroke();
  }

  // Concentric inscriptions, central emblem and symmetrical battle lanes.
  [470, 405, 300, 176].forEach((radius, index) => {
    ctx.beginPath();
    ctx.ellipse(600, 420, radius, radius * .405, 0, 0, Math.PI * 2);
    ctx.strokeStyle = index === 0 ? "rgba(213,190,133,.52)" : "rgba(226,239,211,.28)";
    ctx.lineWidth = 2;
    ctx.stroke();
  });
  ctx.beginPath();
  ctx.moveTo(130, 420);
  ctx.lineTo(1070, 420);
  ctx.strokeStyle = "rgba(226,239,211,.34)";
  ctx.lineWidth = 2;
  ctx.stroke();

  for (let spoke = 0; spoke < 24; spoke++) {
    const angle = spoke * Math.PI / 12;
    ctx.beginPath();
    ctx.moveTo(600 + Math.cos(angle) * 176, 420 + Math.sin(angle) * 71);
    ctx.lineTo(600 + Math.cos(angle) * 470, 420 + Math.sin(angle) * 190);
    ctx.strokeStyle = spoke % 3 === 0 ? "rgba(221,194,139,.23)" : "rgba(218,236,210,.1)";
    ctx.lineWidth = spoke % 3 === 0 ? 1.6 : 1;
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.ellipse(600, 420, 92, 39, 0, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(236,211,151,.65)";
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(600, 420, 66, 28, 0, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(236,211,151,.4)";
  ctx.stroke();
  ctx.save();
  ctx.translate(600, 420);
  ctx.fillStyle = "rgba(224,199,145,.22)";
  drawElementalStar(ctx, 0, 0, 31, 13, Math.PI / 8);
  ctx.strokeStyle = "rgba(235,213,164,.7)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 43, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const seals = [
    { x: 245, y: 420, color: "#e7a36c" },
    { x: 955, y: 420, color: "#86c5d8" },
    { x: 600, y: 292, color: "#b39be3" },
    { x: 600, y: 548, color: "#91c98f" },
  ];
  seals.forEach((seal, index) => {
    ctx.beginPath();
    ctx.ellipse(seal.x, seal.y, 28, 14, 0, 0, Math.PI * 2);
    ctx.strokeStyle = seal.color;
    ctx.globalAlpha = .65;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.globalAlpha = .32;
    ctx.fillStyle = seal.color;
    drawElementalStar(ctx, seal.x, seal.y, 9, 4, index * .2);
    ctx.globalAlpha = 1;
  });

  for (let mark = 0; mark < 72; mark++) {
    const angle = mark * Math.PI * 2 / 72;
    const x = 600 + Math.cos(angle) * 486;
    const y = 420 + Math.sin(angle) * 196;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = mark % 6 === 0 ? "rgba(230,202,147,.78)" : "rgba(214,231,204,.36)";
    ctx.fillRect(-2, -1, mark % 6 === 0 ? 9 : 5, 2);
    ctx.restore();
  }
  ctx.restore();

  // Entrance gates are kept outside the main movement lanes.
  const drawGate = (x: number, y: number, color: string, upper: boolean) => {
    ctx.save();
    ctx.translate(x, y);
    if (upper) ctx.scale(1, -1);
    ctx.fillStyle = "#1a2833";
    ctx.strokeStyle = "rgba(192,181,148,.8)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-54, 0);
    ctx.lineTo(-44, -36);
    ctx.lineTo(-27, -50);
    ctx.lineTo(27, -50);
    ctx.lineTo(44, -36);
    ctx.lineTo(54, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-25, -8);
    ctx.lineTo(-25, -32);
    ctx.lineTo(0, -43);
    ctx.lineTo(25, -32);
    ctx.lineTo(25, -8);
    ctx.stroke();
    ctx.fillStyle = color;
    drawElementalStar(ctx, 0, -23, 10, 4, Math.PI / 8);
    ctx.restore();
  };
  drawGate(600, 246, "#83c6c0", true);
  drawGate(600, 620, "#d5b879", false);

  for (let stud = 0; stud < 64; stud++) {
    const angle = stud * Math.PI * 2 / 64;
    const x = 600 + Math.cos(angle) * 539;
    const y = 432 + Math.sin(angle) * 242;
    ctx.beginPath();
    ctx.arc(x, y, stud % 4 === 0 ? 3.2 : 1.8, 0, Math.PI * 2);
    ctx.fillStyle = stud % 4 === 0 ? "#c8b889" : "rgba(190,206,194,.58)";
    ctx.fill();
  }

  // Crisp fixed scoreboard plates stay legible while the camera follows fighters.
  ctx.save();
  const drawPlate = (x: number, y: number, width: number, height: number) => {
    ctx.fillStyle = "rgba(8,15,25,.91)";
    ctx.strokeStyle = "rgba(184,174,145,.58)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, 11);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "rgba(128,188,174,.58)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 13, y + 9);
    ctx.lineTo(x + width - 13, y + 9);
    ctx.stroke();
  };
  drawPlate(24, 18, 352, 66);
  ctx.fillStyle = "#94dec4";
  ctx.font = "800 10px Inter, system-ui, sans-serif";
  ctx.fillText("PIW  ·  ESTÁDIO ELEMENTAL", 42, 43);
  ctx.fillStyle = "#edf4f5";
  ctx.font = "800 18px Inter, system-ui, sans-serif";
  ctx.fillText("SOBREVIVÊNCIA TOTAL", 42, 67);

  drawPlate(1004, 18, 172, 66);
  ctx.fillStyle = "#aabacb";
  ctx.font = "700 9px Inter, system-ui, sans-serif";
  ctx.fillText("RODADA", 1024, 43);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 21px Inter, system-ui, sans-serif";
  ctx.fillText(String(turn).padStart(2, "0"), 1024, 68);
  ctx.fillStyle = "#91dfbd";
  ctx.font = "800 9px Inter, system-ui, sans-serif";
  ctx.fillText(alive + " / " + total + " VIVOS", 1082, 56);
  ctx.restore();
}

const SPRITE_CELL_SIZE = 64;

function drawCreature(
  ctx: CanvasRenderingContext2D,
  fighter: Fighter,
  point: { x: number; y: number },
  offset: { x: number; y: number },
  incomingCount: number,
  winner: boolean,
  spriteAtlases: Array<HTMLImageElement | null>,
): void {
  const typeInfos = fighter.elementIds.map((id) => ELEMENT_BY_ID[id]);
  const primary = typeInfos[0];
  const secondary = typeInfos[1];
  const x = point.x + offset.x;
  const y = point.y + offset.y;

  ctx.save();
  if (winner) {
    ctx.translate(x, y);
    ctx.scale(1.22, 1.22);
    ctx.translate(-x, -y);
  }

  // Ground shadow and two-tone elemental aura.
  ctx.beginPath();
  ctx.ellipse(x, y + 15, 20, 7, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(5,13,18,.48)";
  ctx.fill();

  const aura = ctx.createRadialGradient(x, y - 5, 4, x, y - 5, 34);
  aura.addColorStop(0, secondary ? primary.color + "4a" : primary.color + "38");
  aura.addColorStop(0.58, secondary ? secondary.color + "27" : primary.color + "14");
  aura.addColorStop(1, "rgba(9,17,25,0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.ellipse(x, y - 5, 34, 34, 0, 0, Math.PI * 2);
  ctx.fill();

  if (winner) {
    ctx.beginPath();
    ctx.arc(x, y - 5, 31, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,218,135,.9)";
    ctx.lineWidth = 2;
    ctx.shadowColor = "#ffe3a0";
    ctx.shadowBlur = 20;
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  const spriteIndex = ELEMENTS.findIndex((element) => element.id === primary.id);
  const spriteStrip = spriteIndex >= 0 ? spriteAtlases[spriteIndex % 6] : null;
  if (spriteStrip && spriteStrip.complete && spriteStrip.naturalWidth > 0 && spriteIndex >= 0) {
    const sourceY = Math.floor(spriteIndex / 6) * SPRITE_CELL_SIZE;
    ctx.shadowColor = primary.color;
    ctx.shadowBlur = winner ? 13 : 7;
    const previousSmoothing = ctx.imageSmoothingEnabled;
    const previousQuality = ctx.imageSmoothingQuality;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      spriteStrip,
      0,
      sourceY,
      SPRITE_CELL_SIZE,
      SPRITE_CELL_SIZE,
      x - 28,
      y - 39,
      56,
      56,
    );
    ctx.imageSmoothingEnabled = previousSmoothing;
    ctx.imageSmoothingQuality = previousQuality;
    ctx.shadowBlur = 0;
  } else {
    // Small fallback while the sprite atlas is loading.
    ctx.fillStyle = primary.color;
    ctx.strokeStyle = "#17212b";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y - 5, 15, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 10, y - 17);
    ctx.lineTo(x - 14, y - 29);
    ctx.lineTo(x - 3, y - 20);
    ctx.moveTo(x + 10, y - 17);
    ctx.lineTo(x + 14, y - 29);
    ctx.lineTo(x + 3, y - 20);
    ctx.stroke();
    ctx.fillStyle = "#f8fbff";
    ctx.beginPath();
    ctx.arc(x - 5, y - 7, 3, 0, Math.PI * 2);
    ctx.arc(x + 5, y - 7, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#14202c";
    ctx.beginPath();
    ctx.arc(x - 5, y - 7, 1.3, 0, Math.PI * 2);
    ctx.arc(x + 5, y - 7, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // One or two readable type badges above each creature.
  const badgeStart = x - (typeInfos.length - 1) * 9;
  typeInfos.forEach((element, index) => {
    const badgeX = badgeStart + index * 18;
    const badgeY = y - 35;
    ctx.beginPath();
    ctx.arc(badgeX, badgeY, 8, 0, Math.PI * 2);
    ctx.fillStyle = "#101925";
    ctx.fill();
    ctx.strokeStyle = element.color;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.font = "10px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(element.symbol, badgeX, badgeY + .5);
  });

  // HP bar and readable player label.
  const barWidth = 37;
  ctx.fillStyle = "rgba(6,13,21,.86)";
  ctx.fillRect(x - barWidth / 2, y + 19, barWidth, 4.5);
  ctx.fillStyle = fighter.hp > 50 ? "#79d6a5" : fighter.hp > 20 ? "#e9c36c" : "#ed777d";
  ctx.fillRect(x - barWidth / 2, y + 19, barWidth * Math.max(0, fighter.hp) / 100, 4.5);

  ctx.font = "700 8px Inter, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  const label = fighterShortName(fighter.name);
  const labelWidth = Math.max(38, ctx.measureText(label).width + 8);
  ctx.fillStyle = "rgba(7,14,23,.82)";
  ctx.beginPath();
  ctx.roundRect(x - labelWidth / 2, y + 26, labelWidth, 12, 4);
  ctx.fill();
  ctx.fillStyle = "#f2f6fa";
  ctx.fillText(label, x, y + 28);

  if (incomingCount > 1) {
    ctx.beginPath();
    ctx.arc(x - 19, y - 17, 9, 0, Math.PI * 2);
    ctx.fillStyle = "#a53e55";
    ctx.fill();
    ctx.strokeStyle = "#ffc1c8";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.font = "900 8px Inter, system-ui, sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillText("×" + incomingCount, x - 19, y - 17);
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
  attackTypeId: ElementId,
  source: { x: number; y: number },
  target: { x: number; y: number },
  control: { x: number; y: number },
  progress: number,
  index: number,
  now: number,
  power: number,
): void {
  const element = ELEMENT_BY_ID[attackTypeId];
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
    case "normal": {
      ctx.strokeStyle = "#f2f1d5";
      ctx.lineWidth = 2;
      for (let ring = 0; ring < 2; ring++) {
        ctx.beginPath();
        ctx.arc(x, y, 7 + ring * 6 + pulse * 2, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (let spark = 0; spark < 4; spark++) {
        const angle = now / 130 + spark * Math.PI / 2;
        ctx.fillStyle = "#fff8dc";
        drawElementalStar(ctx, x + Math.cos(angle) * 12, y + Math.sin(angle) * 10, 3.5, 1.4, angle);
      }
      break;
    }
    case "fighting": {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.25 + Math.sin(now / 90) * 0.08);
      ctx.fillStyle = "#ffb28c";
      ctx.strokeStyle = "#a93c35";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-7, -6, 15, 13, 4);
      ctx.fill();
      ctx.stroke();
      for (let finger = 0; finger < 3; finger++) {
        ctx.beginPath();
        ctx.arc(-4 + finger * 5, -7, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      break;
    }
    case "bug": {
      ctx.strokeStyle = "#e2f58d";
      ctx.lineWidth = 2;
      for (let wing = 0; wing < 2; wing++) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((wing === 0 ? -1 : 1) * (0.55 + Math.sin(now / 55) * 0.12));
        ctx.beginPath();
        ctx.ellipse(wing === 0 ? -7 : 7, -1, 8, 4, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = "#d9f57d";
      ctx.beginPath();
      ctx.arc(x, y, 4.5 * pulse, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "rock": {
      ctx.save();
      for (let stone = 0; stone < 3; stone++) {
        const angle = now / 210 + stone * Math.PI * 2 / 3;
        const sx = x + Math.cos(angle) * (8 + stone * 2);
        const sy = y + Math.sin(angle) * (7 + stone * 2);
        ctx.beginPath();
        ctx.moveTo(sx, sy - 5);
        ctx.lineTo(sx + 5, sy - 1);
        ctx.lineTo(sx + 3, sy + 5);
        ctx.lineTo(sx - 4, sy + 4);
        ctx.closePath();
        ctx.fillStyle = stone % 2 ? "#d5c18c" : "#a98a58";
        ctx.fill();
        ctx.strokeStyle = "#66543b";
        ctx.stroke();
      }
      ctx.restore();
      break;
    }
    case "ghost": {
      const ghostGlow = ctx.createRadialGradient(x, y, 1, x, y, 14);
      ghostGlow.addColorStop(0, "#f4eaff");
      ghostGlow.addColorStop(.5, "#b59be8");
      ghostGlow.addColorStop(1, "rgba(85,55,133,0)");
      ctx.fillStyle = ghostGlow;
      ctx.beginPath();
      ctx.arc(x, y, 13 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#d7c6ff";
      ctx.beginPath();
      ctx.arc(x + Math.sin(now / 130) * 8, y - 9, 3.5, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case "dragon": {
      ctx.strokeStyle = "#c9b4ff";
      ctx.lineWidth = 3;
      ctx.shadowColor = "#7c55ff";
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(x - 12, y + 8);
      ctx.bezierCurveTo(x - 16, y - 15, x + 15, y - 15, x + 9, y + 1);
      ctx.bezierCurveTo(x + 6, y + 9, x - 2, y + 8, x - 2, y);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#eee2ff";
      drawElementalStar(ctx, x + 10, y - 6, 4.5, 2, now / 150);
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
  const positionsRef = useRef<Map<string, ArenaPosition>>(new Map());
  const movementPlansRef = useRef<Map<string, ArenaMovementPlan>>(new Map());
  const roundStartPositionsRef = useRef<Map<string, ArenaPosition>>(new Map());
  const lastMovementTurnRef = useRef<number | null>(null);
  const knockoutNoticeRef = useRef<{ turn: number; fighters: Fighter[]; startedAt: number } | null>(null);
  const spriteAtlasRef = useRef<Array<HTMLImageElement | null>>([]);
  const [spriteReady, setSpriteReady] = useState(false);

  useEffect(() => {
    let active = true;
    const spriteImages = Array.from({ length: 6 }, (_, index) => {
      const image = new Image();
      image.src = "/sprites/columns/creatures-" + index + ".png";
      return image;
    });

    Promise.all(spriteImages.map((image) => new Promise<HTMLImageElement>((resolve, reject) => {
      if (image.complete && image.naturalWidth > 0) {
        resolve(image);
        return;
      }
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Falha ao carregar uma faixa de sprites."));
    })))
      .then((loadedImages) => {
        if (!active) return;
        spriteAtlasRef.current = loadedImages;
        setSpriteReady(true);
      })
      .catch(() => {
        if (active) setSpriteReady(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = ARENA_WIDTH * pixelRatio;
    canvas.height = ARENA_HEIGHT * pixelRatio;
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

    // Positions are created once and then persist for the whole battle.
    // New rounds move combatants to their targets; nobody returns to a home slot.
    const occupied = Array.from(positionsRef.current.values());
    fighters.forEach((fighter) => {
      if (!positionsRef.current.has(fighter.id)) {
        const position = randomArenaPosition(occupied);
        positionsRef.current.set(fighter.id, position);
        occupied.push(position);
      }
    });

    if (actions?.length && lastMovementTurnRef.current !== turn) {
      const startPositions = new Map(positionsRef.current);
      roundStartPositionsRef.current = startPositions;

      const attackersByTarget = new Map<string, BattleAction[]>();
      actions.forEach((action) => {
        const group = attackersByTarget.get(action.targetId) ?? [];
        group.push(action);
        attackersByTarget.set(action.targetId, group);
      });
      const laneByFighterId = new Map<string, number>();
      attackersByTarget.forEach((group) => {
        group.forEach((action, index) => laneByFighterId.set(action.attackerId, index));
      });

      // Everyone moves each wave. Predict each target's movement first,
      // then make attackers chase that moving position with their own orbit.
      const projectedPositions = new Map<string, ArenaPosition>();
      actions.forEach((action) => {
        const from = startPositions.get(action.attackerId);
        const target = startPositions.get(action.targetId);
        if (!from || !target) return;
        projectedPositions.set(
          action.attackerId,
          planRoamingPosition(from, target, action.attackerId, turn, laneByFighterId.get(action.attackerId) ?? 0),
        );
      });

      const nextPlans = new Map<string, ArenaMovementPlan>();
      actions.forEach((action) => {
        const from = startPositions.get(action.attackerId);
        const targetPosition = projectedPositions.get(action.targetId) ?? startPositions.get(action.targetId);
        if (!from || !targetPosition) return;
        const to = planRoamingPosition(
          from,
          targetPosition,
          action.attackerId,
          turn,
          laneByFighterId.get(action.attackerId) ?? 0,
        );
        nextPlans.set(action.attackerId, { from, to });
        positionsRef.current.set(action.attackerId, to);
      });

      movementPlansRef.current = nextPlans;
      lastMovementTurnRef.current = turn;
    }

    const roundStartPositions = roundStartPositionsRef.current.size
      ? roundStartPositionsRef.current
      : new Map(positionsRef.current);
    const points = new Map(positionsRef.current);
    const livingFighters = fighters.filter((fighter) => fighter.alive);
    const newEliminations = fighters.filter(
      (fighter) => !fighter.alive && fighter.eliminatedAtTurn === turn,
    );
    if (newEliminations.length && knockoutNoticeRef.current?.turn !== turn) {
      knockoutNoticeRef.current = {
        turn,
        fighters: newEliminations,
        startedAt: performance.now(),
      };
    }

    const livingPoints = livingFighters
      .map((fighter) => points.get(fighter.id))
      .filter((point): point is ArenaPosition => Boolean(point));
    const minX = livingPoints.length ? Math.min(...livingPoints.map((point) => point.x)) : 600;
    const maxX = livingPoints.length ? Math.max(...livingPoints.map((point) => point.x)) : 600;
    const minY = livingPoints.length ? Math.min(...livingPoints.map((point) => point.y)) : 420;
    const maxY = livingPoints.length ? Math.max(...livingPoints.map((point) => point.y)) : 420;
    const boundsWidth = Math.max(320, maxX - minX + 170);
    const boundsHeight = Math.max(250, maxY - minY + 160);
    const fittedZoom = Math.min(1.75, 1120 / boundsWidth, 500 / boundsHeight);
    const preferredZoom = livingFighters.length <= 1
      ? 3.25
      : livingFighters.length <= 4
        ? 1.55
        : livingFighters.length <= 10
          ? 1.25
          : 1.05;
    const targetZoom = livingFighters.length <= 1
      ? 3.25
      : Math.max(.9, Math.min(preferredZoom, fittedZoom));
    const averageCenter = livingPoints.length
      ? {
          x: livingPoints.reduce((sum, point) => sum + point.x, 0) / livingPoints.length,
          y: livingPoints.reduce((sum, point) => sum + point.y, 0) / livingPoints.length,
        }
      : { x: 600, y: 420 };
    // Keep some stadium context visible rather than pinning every fight to
    // the exact center of the viewport.
    const targetCenter = {
      x: 600 + (averageCenter.x - 600) * 0.62,
      y: 420 + (averageCenter.y - 420) * 0.62,
    };

    const startCamera = { ...cameraRef.current };
    const targetCamera: ArenaCamera = {
      zoom: targetZoom,
      centerX: targetCenter.x,
      centerY: targetCenter.y,
    };
    const fighterById = new Map(fighters.map((fighter) => [fighter.id, fighter]));
    const incomingCounts = new Map<string, number>();
    (actions ?? []).forEach((action) => {
      incomingCounts.set(action.targetId, (incomingCounts.get(action.targetId) ?? 0) + 1);
    });

    const startTime = performance.now();
    let frame = 0;

    const drawFrame = (now: number) => {
      const elapsed = now - startTime;
      const hasAnimatedActions = Boolean(actions?.length) && status === "running";
      const progress = hasAnimatedActions
        ? Math.min(1, Math.max(0, elapsed / TURN_INTERVAL_MS))
        : 1;
      const eased = progress * progress * (3 - 2 * progress);
      const cameraProgress = Math.min(1, elapsed / 600);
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

      if (status === "finished" && winnerId) {
        const glow = ctx.createRadialGradient(targetCenter.x, targetCenter.y, 8, targetCenter.x, targetCenter.y, 115);
        glow.addColorStop(0, "rgba(255,225,153,.36)");
        glow.addColorStop(0.55, "rgba(255,196,104,.13)");
        glow.addColorStop(1, "rgba(255,196,104,0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(targetCenter.x, targetCenter.y, 115, 0, Math.PI * 2);
        ctx.fill();
      }

      // Attack trails start where the characters were at the beginning of the wave.
      (actions ?? []).forEach((action, index) => {
        const sourceStart = roundStartPositions.get(action.attackerId);
        const targetStart = roundStartPositions.get(action.targetId);
        if (!sourceStart || !targetStart) return;
        const sourcePlan = movementPlansRef.current.get(action.attackerId);
        const targetPlan = movementPlansRef.current.get(action.targetId);
        const source = sourcePlan
          ? {
              x: sourcePlan.from.x + (sourcePlan.to.x - sourcePlan.from.x) * eased,
              y: sourcePlan.from.y + (sourcePlan.to.y - sourcePlan.from.y) * eased,
            }
          : sourceStart;
        const target = targetPlan
          ? {
              x: targetPlan.from.x + (targetPlan.to.x - targetPlan.from.x) * eased,
              y: targetPlan.from.y + (targetPlan.to.y - targetPlan.from.y) * eased,
            }
          : targetStart;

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
          action.attackTypeId,
          source,
          target,
          control,
          eased,
          index,
          now,
          action.effectiveness,
        );
      });

      // Survivors travel toward their selected targets and stay at the new position.
      livingFighters.forEach((fighter) => {
        const destination = points.get(fighter.id);
        if (!destination) return;
        const plan = movementPlansRef.current.get(fighter.id);
        let currentPoint = destination;
        let walkingBob = 0;
        if (plan && hasAnimatedActions && progress < 1) {
          currentPoint = {
            x: plan.from.x + (plan.to.x - plan.from.x) * eased,
            y: plan.from.y + (plan.to.y - plan.from.y) * eased,
          };
          walkingBob = Math.abs(Math.sin(progress * Math.PI * 5)) * 2.2;
        }
        const incoming = incomingCounts.get(fighter.id) ?? 0;
        let offsetX = 0;
        let offsetY = -walkingBob;
        if (incoming > 0 && hasAnimatedActions && progress > 0.48 && progress < 0.95) {
          const shake = Math.sin(progress * 62 + currentPoint.x) * Math.min(5, incoming * 1.25) * (1 - progress * 0.35);
          offsetX += shake;
          offsetY += Math.cos(progress * 55 + currentPoint.y) * Math.min(3, incoming * .7);
        }
        drawCreature(
          ctx,
          fighter,
          currentPoint,
          { x: offsetX, y: offsetY },
          incoming,
          fighter.id === winnerId,
          spriteAtlasRef.current,
        );
      });

      ctx.restore();

      const knockoutNotice = knockoutNoticeRef.current;
      const knockoutAge = knockoutNotice ? now - knockoutNotice.startedAt : Number.POSITIVE_INFINITY;
      if (knockoutNotice && knockoutAge < 2800) {
        const fade = knockoutAge < 2100 ? 1 : Math.max(0, 1 - (knockoutAge - 2100) / 700);
        const labels = knockoutNotice.fighters.map((fighter) =>
          formatTypingSymbols(fighter.elementIds) + " " + fighter.name,
        );
        const rowsPerColumn = Math.ceil(labels.length / 2);
        const leftColumn = labels.slice(0, rowsPerColumn);
        const rightColumn = labels.slice(rowsPerColumn);
        const rowHeight = 11;
        const boxHeight = 38 + rowsPerColumn * rowHeight;
        const boxY = Math.max(150, 688 - boxHeight);

        ctx.save();
        ctx.globalAlpha = fade;
        ctx.fillStyle = "rgba(12,19,29,.96)";
        ctx.strokeStyle = "rgba(229,126,139,.86)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(145, boxY, 910, boxHeight, 12);
        ctx.fill();
        ctx.stroke();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#f0a4ad";
        ctx.font = "900 9px Inter, system-ui, sans-serif";
        ctx.fillText(
          knockoutNotice.fighters.length === 1 ? "PARTICIPANTE ELIMINADO" : "PARTICIPANTES ELIMINADOS",
          600,
          boxY + 13,
        );
        ctx.fillStyle = "#f3e8ed";
        ctx.font = "800 8.5px Inter, system-ui, sans-serif";
        leftColumn.forEach((label, index) => {
          ctx.fillText(label, 370, boxY + 29 + index * rowHeight, 420);
        });
        rightColumn.forEach((label, index) => {
          ctx.fillText(label, 830, boxY + 29 + index * rowHeight, 420);
        });
        ctx.restore();
      }

      // Ambient arena sparks remain in fixed camera space.
      for (let i = 0; i < 24; i++) {
        const phase = now / 900 + i * 1.7;
        const x = 95 + ((i * 197 + phase * 7) % 1010);
        const y = 190 + ((i * 61 + Math.sin(phase) * 10) % 440);
        ctx.fillStyle = "rgba(226,244,222,.18)";
        ctx.fillRect(x, y, 2, 2);
      }

      if (status === "finished" && winnerId && !(knockoutNotice && knockoutAge < 2800)) {
        const champion = fighterById.get(winnerId);
        if (champion) {
          ctx.save();
          ctx.fillStyle = "rgba(16,22,31,.9)";
          ctx.strokeStyle = "rgba(237,207,136,.75)";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(375, 105, 450, 66, 13);
          ctx.fill();
          ctx.stroke();
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = "#edcf88";
          ctx.font = "900 10px Inter, system-ui, sans-serif";
          ctx.fillText("CAMPEÃO DA ARENA", 600, 122);
          ctx.fillStyle = "#fff4d8";
          ctx.font = "900 19px Inter, system-ui, sans-serif";
          ctx.fillText(champion.name, 600, 144);
          ctx.fillStyle = "#edcf88";
          ctx.font = "800 10px Inter, system-ui, sans-serif";
          ctx.fillText(formatTypingSymbols(champion.elementIds) + "  " + formatTyping(champion.elementIds), 600, 160);
          ctx.restore();
        }
      }

      const animateAttack = hasAnimatedActions && progress < 1;
      const animateKnockout = knockoutNotice && knockoutAge < 2800;
      if (cameraProgress < 1 || animateAttack || animateKnockout) {
        frame = window.requestAnimationFrame(drawFrame);
      }
    };

    frame = window.requestAnimationFrame(drawFrame);
    return () => window.cancelAnimationFrame(frame);
  }, [fighters, actions, status, turn, winnerId, spriteReady]);

  return (
    <div className="elemental-scene-shell">
      <canvas
        ref={canvasRef}
        className="elemental-arena-canvas"
        role="img"
        aria-label="Arena com criaturas elementais originais, movimentação livre, câmera dinâmica e ataques com os dezoito tipos"
      />
      <div className="elemental-scene-footer">
        <span><i className="scene-dot alive" /> Vivo</span>
        <span>Eliminados recebem aviso temporário</span>
        <span>Emblemas sobre as criaturas = tipos</span>
      </div>
    </div>
  );
}

export default function ElementalBattleGame({ participants }: Props) {
  const [battle, setBattle] = useState<BattleState | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [simulationMode, setSimulationMode] = useState(true);
  const [selectedDuration, setSelectedDuration] = useState(1);
  const [showRanking, setShowRanking] = useState(false);
  const [showBattleLog, setShowBattleLog] = useState(false);
  const [winnerRevealReady, setWinnerRevealReady] = useState(false);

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
  const rankingFighters = battle?.fighters.slice().sort(
    (a, b) => (a.placement ?? Number.MAX_SAFE_INTEGER) - (b.placement ?? Number.MAX_SAFE_INTEGER),
  ) ?? [];
  const recentLogs = battle?.log.slice().reverse() ?? [];

  useEffect(() => {
    if (battle?.status !== "finished") {
      setWinnerRevealReady(false);
      return;
    }
    const timer = window.setTimeout(() => setWinnerRevealReady(true), 2850);
    return () => window.clearTimeout(timer);
  }, [battle?.status, battle?.turn]);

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
    setShowRanking(false);
    setShowBattleLog(false);
    setWinnerRevealReady(false);
    const fighters: Fighter[] = activeParticipants.map((participant) => ({
      id: participant.id,
      name: participant.name,
      elementIds: assignRandomTyping(),
      hp: 100,
      alive: true,
      eliminatedAtTurn: null,
      placement: null,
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
        text: "Os " + fighters.length + " combatentes receberam 1 tipo (70%) ou 2 tipos (30%), sorteados entre combinações oficiais. Duração escolhida: " + selectedDuration + " minuto(s). Dano base: " + baseDamage + " HP por ataque.",
        kind: "normal",
      }],
      action: null,
      winnerId: null,
      targetById: createInitialTargets(fighters),
      threatByFighter: Object.fromEntries(fighters.map((fighter) => [fighter.id, {}])),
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

  const resetBattle = () => {
    setBattle(null);
    setShowRanking(false);
    setShowBattleLog(false);
    setWinnerRevealReady(false);
  };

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
          <p>Cada participante recebe 1 ou 2 tipos sorteados entre os 18 tipos oficiais. Os alvos persistem até serem derrotados, enquanto o agro muda para quem mais causou dano a cada combatente.</p>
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
                    : "Os alvos são persistentes e o agro acompanha quem mais causa dano."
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
          {battle.status === "finished" && winner && winnerRevealReady && !showRanking && (
            <section className="elemental-champion">
              <div className="elemental-champion-symbol">{formatTypingSymbols(winner.elementIds)}</div>
              <div>
                <span className="eyebrow">ÚLTIMO SOBREVIVENTE</span>
                <h2>{winner.name} venceu!</h2>
                <div className="elemental-champion-types">
                  {winner.elementIds.map((id) => (
                    <span key={id} style={{ color: ELEMENT_BY_ID[id].color }}>
                      {ELEMENT_BY_ID[id].symbol} {ELEMENT_BY_ID[id].name}
                    </span>
                  ))}
                </div>
                <p>Tipagem campeã: {formatTyping(winner.elementIds)}. A batalha terminou após {battle.attacks.toLocaleString("pt-BR")} ataques simultâneos e {formatBattleTime(battle.turn * TURN_INTERVAL_MS / 1000)}. Duração escolhida: {battle.durationMinutes} min.</p>
              </div>
              <Trophy className="elemental-champion-trophy" size={31} />
              <button className="elemental-primary-button elemental-ok-button" type="button" onClick={() => setShowRanking(true)}>
                OK
              </button>
            </section>
          )}

          {!(battle.status === "finished" && showRanking) && (
          <div className={"elemental-battle-layout" + (battle.status === "finished" ? " is-finished" : "")}>
            <section className="panel elemental-arena">
              <div className="elemental-arena-header">
                <div>
                  <span className="eyebrow">ARENA DE COMBATE</span>
                  <h2>{battle.status === "finished" ? "Batalha finalizada" : battle.status === "paused" ? "Batalha pausada" : "Todos contra todos"}</h2>
                </div>
                <div className="elemental-arena-tools">
                  <div className="elemental-live-stats">
                    <span><strong>{aliveCount}</strong> vivos</span>
                    <span><strong>{battle.fighters.length - aliveCount}</strong> derrotados</span>
                    <span><strong>{battle.attacks.toLocaleString("pt-BR")}</strong> ataques</span>
                    <span><strong>{battle.turn}</strong> rodadas</span>
                    <span><strong>{formatBattleTime(battle.turn * TURN_INTERVAL_MS / 1000)}</strong> tempo</span>
                    <span><strong>{battle.durationMinutes} min</strong> alvo</span>
                  </div>
                  {battle.status !== "finished" && (
                    <button
                      className={"elemental-log-toggle" + (showBattleLog ? " is-open" : "")}
                      type="button"
                      onClick={() => setShowBattleLog((visible) => !visible)}
                      aria-expanded={showBattleLog}
                      aria-controls="elemental-live-log"
                    >
                      <List size={14} />
                      {showBattleLog ? "Ocultar log" : "Mostrar log"}
                      <span>{battle.log.length}</span>
                    </button>
                  )}
                </div>
              </div>

              {battle.action && battle.status !== "assigning" && battle.status !== "finished" && (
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


          </div>
          )}

          {battle.status !== "finished" && showBattleLog && (
            <aside id="elemental-live-log" className="panel elemental-log-panel">
              <div className="panel-title">
                <div><span className="eyebrow">REGISTRO AO VIVO</span><h2>Log da batalha</h2></div>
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
              {battle.status === "paused" && <div className="elemental-paused-note">Batalha pausada pelo organizador.</div>}
            </aside>
          )}

          {battle.status === "finished" && showRanking && (
            <section className="panel elemental-ranking">
              <div className="elemental-ranking-header">
                <div>
                  <span className="eyebrow">RESULTADO FINAL</span>
                  <h2>Ranking da batalha</h2>
                </div>
                <span className="elemental-ranking-total">{rankingFighters.length} participantes</span>
              </div>
              <p className="elemental-ranking-note">
                As posições de participantes eliminados na mesma rodada são definidas por sorteio.
              </p>
              <div className="elemental-ranking-list">
                {rankingFighters.map((fighter) => (
                  <div className={"elemental-ranking-row" + (fighter.placement === 1 ? " champion" : "")} key={fighter.id}>
                    <span className="elemental-ranking-position">{fighter.placement ?? "—"}º</span>
                    <span className="elemental-ranking-element">{formatTypingSymbols(fighter.elementIds)}</span>
                    <span className="elemental-ranking-type-name">{formatTyping(fighter.elementIds)}</span>
                    <div className="elemental-ranking-player">
                      <strong>{fighter.name}</strong>
                      <small>
                        {fighter.placement === 1
                          ? "CAMPEÃO"
                          : "Eliminado na rodada " + (fighter.eliminatedAtTurn ?? "—")}
                      </small>
                    </div>
                    {fighter.placement === 1
                      ? <Trophy className="elemental-ranking-trophy" size={18} />
                      : <span className="elemental-ranking-status">Eliminado</span>}
                  </div>
                ))}
              </div>
            </section>
          )}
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
            <p>Existem 18 tipos oficiais nesta versão. Cada participante recebe 1 tipo em 70% dos casos ou 2 tipos em 30%. O segundo tipo só pode formar uma combinação já usada por algum Pokémon ou forma oficial; as nove combinações ainda não utilizadas são excluídas. Não há tipagem natural tripla. Em cada rodada, o atacante usa aleatoriamente um de seus próprios tipos, recebendo o bônus de mesmo tipo (STAB). Se o defensor tiver dois tipos, as efetividades são multiplicadas entre si: por exemplo, 4×, 2×, 1×, 0,5×, 0,25× ou 0×.</p>
            <p>No início, cada combatente recebe um alvo aleatório e continua atacando esse mesmo alvo em todas as rodadas até ele ser eliminado. Depois de cada rodada, o sistema compara o dano acumulado que cada agressor causou àquele combatente: quem causou mais dano assume o agro e se torna o novo alvo. Por exemplo, se o Jogador 3 causa mais dano ao Jogador 1, o Jogador 1 passa a perseguir o Jogador 3; a mesma regra vale para todos. O agro é individual e muda dinamicamente durante a luta. Cada combatente começa com 100 HP.</p>
            <p>A arena distribui os participantes por toda a área de combate. Todos se movimentam em cada rodada: perseguem seus alvos, fazem deslocamentos laterais e circulam ao redor de adversários próximos. O movimento continua entre rodadas, e a posição final permanece como ponto de partida da próxima perseguição.</p>
            <p className="elemental-immunity-note">As imunidades seguem a tabela de tipos Pokémon. Exemplos: Normal e Lutador não atingem Fantasma; Elétrico não atinge Terra; Terra não atinge Voador; Psíquico não atinge Sombrio; Veneno não atinge Aço; Dragão não atinge Fada; Fantasma não atinge Normal.</p>
          </div>
        )}
      </section>
    </>
  );
}
