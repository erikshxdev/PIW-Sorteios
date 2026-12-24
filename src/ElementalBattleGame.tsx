import { useEffect, useMemo, useState, type CSSProperties } from "react";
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
  let updatedFighters = current.fighters.map((fighter) => {
    if (!fighter.alive) return fighter;
    const totalDamage = incomingDamage.get(fighter.id) ?? 0;
    const hp = Math.max(0, Math.round((fighter.hp - totalDamage) * 100) / 100);
    return { ...fighter, hp, alive: hp > 0 };
  });

  let survivors = updatedFighters.filter((fighter) => fighter.alive);
  const nextTurn = current.turn + 1;
  let defeatedThisWave = alive.filter((fighter) =>
    !updatedFighters.some((updated) => updated.id === fighter.id && updated.alive),
  );

  // A simultaneous final knockout must still produce exactly one champion.
  // In this rare tie, one of the last combatants survives by a random clutch.
  let tieBreakWinner: Fighter | null = null;
  if (survivors.length === 0) {
    const lastStandId = alive[randomInt(0, alive.length - 1)].id;
    updatedFighters = updatedFighters.map((fighter) =>
      fighter.id === lastStandId ? { ...fighter, hp: 1, alive: true } : fighter,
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

function typeEffectLabel(value: number): string {
  if (value === 0) return "Imune";
  if (value > 1) return "Super efetivo";
  if (value < 1) return "Resistido";
  return "Normal";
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
    }));
    const baseDamage = calculateBaseDamage(fighters.length, selectedDuration);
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

              <div className="elemental-fighter-grid">
                {battle.fighters.map((fighter) => {
                  const element = ELEMENT_BY_ID[fighter.elementId];
                  const attacking = Boolean(battle.action?.some((action) => action.attackerId === fighter.id)) && battle.status !== "assigning";
                  const incomingHits = battle.action?.filter((action) => action.targetId === fighter.id).length ?? 0;
                  const targeted = incomingHits > 0 && battle.status !== "assigning";
                  const isWinner = battle.status === "finished" && fighter.id === battle.winnerId;
                  const classes = [
                    "elemental-fighter",
                    !fighter.alive ? "is-defeated" : "",
                    battle.status === "assigning" ? "is-assigning" : "",
                    attacking ? "is-attacking" : "",
                    targeted ? (battle.action?.filter((action) => action.targetId === fighter.id).every((action) => action.effectiveness === 0) ? "is-immune" : "is-hit") : "",
                    incomingHits > 1 ? "is-piled-on" : "",
                    attacking && targeted ? "is-brawling" : "",
                    isWinner ? "is-winner" : "",
                  ].filter(Boolean).join(" ");
                  return (
                    <article
                      className={classes}
                      key={fighter.id + "-" + (attacking || targeted ? battle.turn : 0)}
                      title={fighter.name + " · " + element.name + " · " + fighter.hp + " HP"}
                      style={{ borderColor: isWinner ? "#e8c878" : element.color + "88", ["--fighter-color"]: element.color } as CSSProperties}
                    >
                      <span className={"elemental-fighter-state-dot " + (fighter.alive ? "alive" : "defeated")} />
                      <div className="elemental-fighter-avatar-wrap">
                        <span className="elemental-fighter-avatar">{fighter.alive ? "👾" : "💀"}</span>
                        <span className="elemental-fighter-element-badge" aria-label={element.name} title={element.name}>{element.symbol}</span>
                        {incomingHits > 1 && <span className="elemental-hit-count" title={incomingHits + " ataques recebidos"}>×{incomingHits}</span>}
                      </div>
                      <strong className="elemental-fighter-name">{fighter.name}</strong>
                      <span className="elemental-fighter-element">{element.name}</span>
                      <div className="elemental-hp-track"><i style={{ width: fighter.hp + "%", background: element.color }} /></div>
                      <span className="elemental-fighter-hp">{formatDamage(fighter.hp)} HP</span>
                      {isWinner && <span className="elemental-winner-tag"><Trophy size={10} /> CAMPEÃO</span>}
                    </article>
                  );
                })}
              </div>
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
