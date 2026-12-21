import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Award,
  ArrowRight,
  CalendarDays,
  Check,
  CircleDollarSign,
  Crown,
  Dices,
  Gift,
  History,
  ListFilter,
  LockKeyhole,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  Users,
  Wallet,
  X,
} from "lucide-react";

type PrizeType = "KK" | "DD" | "POKEMON" | "ITEM";
type ParticipantFilter = "all" | "eligible" | "blocked";
type AppView = "dashboard" | "history";

interface Participant {
  id: string;
  name: string;
  isSub: boolean;
  returnRound: number | null;
  joinedAt: string;
}

interface Winner {
  id: string;
  roundNumber: number;
  participantId: string;
  participantName: string;
  isSub: boolean;
  prizeType: PrizeType;
  prizeAmount: number;
  prizeDescription: string;
  prizeLabel: string;
  cooldownRounds: number;
  returnRound: number | null;
  createdAt: string;
  date: string;
}

interface RoundSettings {
  prizeType: PrizeType;
  amount: string;
  description: string;
  subMultiplier: number;
  subsOnly: boolean;
  cooldownRounds: number;
  keyword: string;
}

interface AppState {
  participants: Participant[];
  winners: Winner[];
  nextRoundNumber: number;
  settings: RoundSettings;
}

const STORAGE_KEY = "piw-sorteios-demo-v1";

const participantNames = [
  "AshKanto", "MistyBR", "BrockStone", "PokeMasterBR", "RedChampion",
  "BlueOak", "LeafTrainer", "GaryOak", "PikachuKing", "EeveeQueen",
  "MewBR", "LugiaMaster", "GengarMain", "SnorlaxGG", "DittoBoy",
  "DragoniteBR", "CharizardX", "BlastoiseBR", "VenusaurFan", "MewtwoHunter",
  "SylveonLover", "UmbreonNight", "PikaPower", "ArceusBR", "RayquazaGG",
  "Pokefarm", "ShinyHunter", "KantoPlayer", "JohtoKing", "HoennMaster",
  "SinnohFan", "UnovaBR", "KalosTrainer", "AlolaSun", "GalarChampion",
  "PaldeaPlayer", "DittoFarm", "LuckyEgg", "RareCandy", "MasterBall",
  "Pokebrasil", "FarmadorKK", "DiamanteDD", "PokeNinja", "TeamRocket",
  "EliteFour", "GymLeader", "WonderTrade", "PokeIdlePro", "LegendaryBR",
];

const subscriberNames = new Set([
  "AshKanto", "BrockStone", "PokeMasterBR", "LeafTrainer", "PikachuKing",
  "EeveeQueen", "LugiaMaster", "DittoBoy", "BlastoiseBR", "MewtwoHunter",
  "SylveonLover", "RayquazaGG", "JohtoKing", "AlolaSun", "LuckyEgg",
  "MasterBall", "PokeIdlePro",
]);

function localDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

function makeInitialState(): AppState {
  const now = Date.now();
  const date = localDateKey(new Date());

  const participants: Participant[] = participantNames.map((name, index) => ({
    id: "demo-" + String(index + 1).padStart(2, "0"),
    name,
    isSub: subscriberNames.has(name),
    returnRound:
      name === "LugiaMaster" ? 8 :
      name === "MewBR" ? 6 :
      null,
    joinedAt: new Date(now - (50 - index) * 60_000).toISOString(),
  }));

  const makeWinner = (
    id: string,
    roundNumber: number,
    participantId: string,
    participantName: string,
    prizeType: PrizeType,
    prizeAmount: number,
    prizeDescription: string,
    prizeLabel: string,
    cooldownRounds: number,
    returnRound: number | null,
    hoursAgo: number,
  ): Winner => {
    const createdAt = new Date(now - hoursAgo * 3_600_000).toISOString();
    return {
      id,
      roundNumber,
      participantId,
      participantName,
      isSub: subscriberNames.has(participantName),
      prizeType,
      prizeAmount,
      prizeDescription,
      prizeLabel,
      cooldownRounds,
      returnRound,
      createdAt,
      date,
    };
  };

  const winners = [
    makeWinner("demo-win-01", 1, "demo-01", "AshKanto", "KK", 5, "", "5 KK", 1, 3, 4),
    makeWinner("demo-win-02", 2, "demo-10", "EeveeQueen", "POKEMON", 1, "Ditto", "1x Ditto", 2, 5, 3),
    makeWinner("demo-win-03", 3, "demo-11", "MewBR", "DD", 10, "", "10 DD", 2, 6, 2),
    makeWinner("demo-win-04", 4, "demo-12", "LugiaMaster", "KK", 15, "", "15 KK", 3, 8, 1),
  ];

  return {
    participants,
    winners,
    nextRoundNumber: 5,
    settings: {
      prizeType: "KK",
      amount: "15",
      description: "",
      subMultiplier: 5,
      subsOnly: false,
      cooldownRounds: 3,
      keyword: "!sorteio",
    },
  };
}

function readInitialState(): AppState {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as Partial<AppState>;
      if (Array.isArray(parsed.participants) && Array.isArray(parsed.winners)) {
        const defaults = makeInitialState();
        return {
          ...defaults,
          ...parsed,
          settings: { ...defaults.settings, ...(parsed.settings ?? {}) },
        };
      }
    }
  } catch {
    // If local browser data is invalid, start with the demo dataset.
  }
  return makeInitialState();
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(value);
}

function formatTime(value: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function prizeLabel(prizeType: PrizeType, amount: string, description: string): string {
  if (prizeType === "KK" || prizeType === "DD") {
    return formatNumber(Number(amount)) + " " + prizeType;
  }
  const itemName = description.trim() || (prizeType === "POKEMON" ? "Pokémon" : "Item");
  return "1x " + itemName;
}

function isBlocked(participant: Participant, upcomingRound: number): boolean {
  return participant.returnRound !== null && participant.returnRound > upcomingRound;
}

function prizeTypeName(type: PrizeType): string {
  if (type === "KK") return "KK";
  if (type === "DD") return "Diamantes";
  if (type === "POKEMON") return "Pokémon";
  return "Item";
}

function App() {
  const [state, setState] = useState<AppState>(readInitialState);
  const [view, setView] = useState<AppView>("dashboard");
  const [participantFilter, setParticipantFilter] = useState<ParticipantFilter>("all");
  const [search, setSearch] = useState("");
  const [historyMode, setHistoryMode] = useState<"today" | "all">("today");
  const [historyDate, setHistoryDate] = useState(localDateKey(new Date()));
  const [toast, setToast] = useState("");

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(""), 2800);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const upcomingRound = state.nextRoundNumber;
  const blockedParticipants = useMemo(
    () => state.participants.filter((participant) => isBlocked(participant, upcomingRound)),
    [state.participants, upcomingRound],
  );
  const eligibleParticipants = useMemo(
    () => state.participants.filter((participant) =>
      !isBlocked(participant, upcomingRound) &&
      (!state.settings.subsOnly || participant.isSub),
    ),
    [state.participants, state.settings.subsOnly, upcomingRound],
  );

  const totals = useMemo(() => state.winners.reduce(
    (result, winner) => {
      if (winner.prizeType === "KK") result.kk += winner.prizeAmount;
      if (winner.prizeType === "DD") result.dd += winner.prizeAmount;
      if (winner.prizeType === "POKEMON") result.pokemon += 1;
      if (winner.prizeType === "ITEM") result.items += 1;
      return result;
    },
    { kk: 0, dd: 0, pokemon: 0, items: 0 },
  ), [state.winners]);

  const leaderboard = useMemo(() => {
    const map = new Map<string, {
      participantId: string;
      name: string;
      kk: number;
      dd: number;
      pokemon: number;
      items: number;
      wins: number;
    }>();
    state.winners.forEach((winner) => {
      const row = map.get(winner.participantId) ?? {
        participantId: winner.participantId,
        name: winner.participantName,
        kk: 0,
        dd: 0,
        pokemon: 0,
        items: 0,
        wins: 0,
      };
      if (winner.prizeType === "KK") row.kk += winner.prizeAmount;
      if (winner.prizeType === "DD") row.dd += winner.prizeAmount;
      if (winner.prizeType === "POKEMON") row.pokemon += 1;
      if (winner.prizeType === "ITEM") row.items += 1;
      row.wins += 1;
      map.set(winner.participantId, row);
    });
    return Array.from(map.values()).sort((a, b) =>
      (b.kk + b.dd) - (a.kk + a.dd) || b.wins - a.wins,
    );
  }, [state.winners]);

  const sortedWinners = useMemo(
    () => [...state.winners].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [state.winners],
  );

  const visibleWinners = useMemo(
    () => sortedWinners.filter((winner) =>
      historyMode === "all" || winner.date === historyDate,
    ),
    [sortedWinners, historyDate, historyMode],
  );

  const filteredParticipants = useMemo(() => {
    const query = search.trim().toLowerCase();
    return state.participants
      .filter((participant) => {
        if (participantFilter === "eligible" &&
            (isBlocked(participant, upcomingRound) ||
             (state.settings.subsOnly && !participant.isSub))) return false;
        if (participantFilter === "blocked" && !isBlocked(participant, upcomingRound)) return false;
        return !query || participant.name.toLowerCase().includes(query);
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [state.participants, participantFilter, search, upcomingRound, state.settings.subsOnly]);

  const updateSettings = (patch: Partial<RoundSettings>) => {
    setState((previous) => ({
      ...previous,
      settings: { ...previous.settings, ...patch },
    }));
  };

  const clearParticipants = () => {
    if (!window.confirm("Remover todos os participantes da lista atual? O histórico de ganhadores será preservado.")) return;
    setState((previous) => ({ ...previous, participants: [] }));
    setToast("Lista de participantes limpa. O histórico foi preservado.");
  };

  const removeParticipant = (participantId: string) => {
    const participant = state.participants.find((item) => item.id === participantId);
    if (!participant) return;
    setState((previous) => ({
      ...previous,
      participants: previous.participants.filter((item) => item.id !== participantId),
    }));
    setToast(participant.name + " foi removido da lista.");
  };

  const releaseParticipant = (participantId: string) => {
    setState((previous) => ({
      ...previous,
      participants: previous.participants.map((participant) =>
        participant.id === participantId
          ? { ...participant, returnRound: null }
          : participant,
      ),
    }));
    setToast("Bloqueio removido. Participante liberado para a próxima rodada.");
  };

  const addParticipant = () => {
    const enteredName = window.prompt("Digite o nome do participante:");
    const name = enteredName?.trim();
    if (!name) return;
    if (state.participants.some((participant) =>
      participant.name.toLowerCase() === name.toLowerCase(),
    )) {
      setToast("Esse participante já está na lista.");
      return;
    }
    const participant: Participant = {
      id: "manual-" + crypto.randomUUID(),
      name,
      isSub: false,
      returnRound: null,
      joinedAt: new Date().toISOString(),
    };
    setState((previous) => ({
      ...previous,
      participants: [...previous.participants, participant],
    }));
    setToast(name + " foi adicionado à lista.");
  };

  const restoreDemo = () => {
    if (!window.confirm("Restaurar os 50 participantes e o histórico demonstrativo? Isso substituirá as alterações atuais.")) return;
    setState(makeInitialState());
    setParticipantFilter("all");
    setSearch("");
    setToast("Dados demonstrativos restaurados.");
  };

  const drawWinner = () => {
    if (eligibleParticipants.length === 0) {
      setToast("Não há participantes elegíveis para esta rodada.");
      return;
    }
    if ((state.settings.prizeType === "KK" || state.settings.prizeType === "DD") &&
        (!Number.isFinite(Number(state.settings.amount)) || Number(state.settings.amount) <= 0)) {
      setToast("Informe um valor válido para o prêmio.");
      return;
    }
    if ((state.settings.prizeType === "POKEMON" || state.settings.prizeType === "ITEM") &&
        !state.settings.description.trim()) {
      setToast("Informe o nome do Pokémon ou do item.");
      return;
    }

    const weighted = eligibleParticipants.map((participant) => ({
      participant,
      weight: participant.isSub ? state.settings.subMultiplier : 1,
    }));
    const totalWeight = weighted.reduce((sum, item) => sum + item.weight, 0);
    let roll = Math.random() * totalWeight;
    let selected = weighted[weighted.length - 1].participant;
    for (const item of weighted) {
      roll -= item.weight;
      if (roll < 0) {
        selected = item.participant;
        break;
      }
    }

    const roundNumber = state.nextRoundNumber;
    const cooldownRounds = Math.max(0, state.settings.cooldownRounds);
    const returnRound = cooldownRounds > 0
      ? roundNumber + cooldownRounds + 1
      : null;
    const amount = state.settings.prizeType === "KK" || state.settings.prizeType === "DD"
      ? Number(state.settings.amount)
      : 1;
    const label = prizeLabel(
      state.settings.prizeType,
      state.settings.amount,
      state.settings.description,
    );
    const winner: Winner = {
      id: crypto.randomUUID(),
      roundNumber,
      participantId: selected.id,
      participantName: selected.name,
      isSub: selected.isSub,
      prizeType: state.settings.prizeType,
      prizeAmount: amount,
      prizeDescription: state.settings.description.trim(),
      prizeLabel: label,
      cooldownRounds,
      returnRound,
      createdAt: new Date().toISOString(),
      date: localDateKey(new Date()),
    };

    setState((previous) => ({
      ...previous,
      participants: previous.participants.map((participant) =>
        participant.id === selected.id
          ? { ...participant, returnRound }
          : participant,
      ),
      winners: [...previous.winners, winner],
      nextRoundNumber: previous.nextRoundNumber + 1,
    }));
    setToast(selected.name + " ganhou " + label + "!");
  };

  const undoLastDraw = () => {
    const lastWinner = state.winners[state.winners.length - 1];
    if (!lastWinner) {
      setToast("Não há sorteio para desfazer.");
      return;
    }
    if (!window.confirm(
      "Desfazer a rodada " + String(lastWinner.roundNumber).padStart(2, "0") +
      " e remover o prêmio de " + lastWinner.participantName + "?",
    )) return;
    setState((previous) => {
      const last = previous.winners[previous.winners.length - 1];
      if (!last) return previous;
      return {
        ...previous,
        winners: previous.winners.slice(0, -1),
        participants: previous.participants.map((participant) =>
          participant.id === last.participantId
            ? { ...participant, returnRound: null }
            : participant,
        ),
        nextRoundNumber: last.roundNumber,
      };
    });
    setToast("Último sorteio desfeito e prêmio retirado do acumulado.");
  };

  const renderParticipant = (participant: Participant) => {
    const blocked = isBlocked(participant, upcomingRound);
    const remaining = blocked && participant.returnRound !== null
      ? participant.returnRound - upcomingRound
      : 0;
    return (
      <div className="participant-row" key={participant.id}>
        <div className="participant-avatar">
          {participant.name.slice(0, 1).toUpperCase()}
        </div>
        <div className="participant-info">
          <div className="participant-name-line">
            <span className="participant-name">{participant.name}</span>
            {participant.isSub && <span className="sub-tag"><Crown size={11} /> SUB</span>}
          </div>
          <span className={blocked ? "participant-status blocked-text" : "participant-status"}>
            {blocked
              ? "Retorna na rodada " + String(participant.returnRound).padStart(2, "0") +
                " · " + remaining + " restante(s)"
              : "Participando"}
          </span>
        </div>
        {blocked && <span className="mini-lock"><LockKeyhole size={13} /></span>}
        <button
          className="icon-button remove-button"
          type="button"
          title={"Remover " + participant.name}
          aria-label={"Remover " + participant.name}
          onClick={() => removeParticipant(participant.id)}
        >
          <X size={15} />
        </button>
      </div>
    );
  };

  const renderBlocked = (participant: Participant) => (
    <div className="blocked-row" key={participant.id}>
      <div className="participant-avatar muted-avatar">{participant.name.slice(0, 1)}</div>
      <div className="participant-info">
        <div className="participant-name-line">
          <span className="participant-name">{participant.name}</span>
          {participant.isSub && <span className="sub-tag"><Crown size={11} /> SUB</span>}
        </div>
        <span className="participant-status blocked-text">
          Volta na rodada {String(participant.returnRound).padStart(2, "0")}
        </span>
      </div>
      <button className="small-secondary" type="button" onClick={() => releaseParticipant(participant.id)}>
        <Check size={13} /> Liberar
      </button>
    </div>
  );

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark"><Dices size={22} /></div>
          <div>
            <div className="brand-title">PIW <span>SORTEIOS</span></div>
            <div className="brand-subtitle">POKE IDLE WORLD</div>
          </div>
        </div>

        <div className="sidebar-section-label">WORKSPACE</div>
        <nav className="side-nav">
          <button
            className={view === "dashboard" ? "nav-item active" : "nav-item"}
            type="button"
            onClick={() => setView("dashboard")}
          >
            <Activity size={17} /> <span>Painel</span>
          </button>
          <button
            className={view === "history" ? "nav-item active" : "nav-item"}
            type="button"
            onClick={() => setView("history")}
          >
            <History size={17} /> <span>Histórico</span>
            <span className="nav-count">{state.winners.length}</span>
          </button>
        </nav>

        <div className="sidebar-spacer" />
        <div className="sidebar-event-card">
          <div className="live-dot" />
          <div>
            <strong>Modo demonstração</strong>
            <span>Dados fictícios locais</span>
          </div>
        </div>
        <div className="sidebar-footer">
          <div className="footer-avatar">E</div>
          <div className="footer-user">
            <strong>Organizador</strong>
            <span>Painel local</span>
          </div>
          <Settings2 size={16} className="footer-settings" />
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Workspace</span><span className="crumb-separator">/</span>
            <strong>{view === "dashboard" ? "Painel" : "Histórico"}</strong>
          </div>
          <div className="topbar-right">
            <span className="demo-pill"><span /> SIMULAÇÃO</span>
            <div className="topbar-divider" />
            <div className="date-label"><CalendarDays size={15} /> {new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "long", year: "numeric" }).format(new Date())}</div>
          </div>
        </header>

        {view === "dashboard" ? (
          <>
            <section className="page-heading">
              <div>
                <div className="eyebrow"><Sparkles size={13} /> CENTRAL DE SORTEIOS</div>
                <h1>Painel de sorteios</h1>
                <p>Gerencie participantes, configure prêmios e acompanhe cada rodada.</p>
              </div>
              <button className="button button-ghost" type="button" onClick={restoreDemo}>
                <RefreshCw size={15} /> Restaurar demonstração
              </button>
            </section>

            <section className="connection-notice">
              <div className="connection-icon"><Activity size={18} /></div>
              <div className="connection-copy">
                <strong>Integração com a Twitch pausada</strong>
                <span>Estamos usando 50 participantes fictícios para testar as regras e a interface.</span>
              </div>
              <span className="connection-status"><span /> OFFLINE</span>
            </section>

            <section className="stats-grid">
              <div className="stat-card">
                <div className="stat-top"><span>Participantes</span><div className="stat-icon blue"><Users size={17} /></div></div>
                <div className="stat-value">{state.participants.length}</div>
                <div className="stat-foot">Na lista atual</div>
              </div>
              <div className="stat-card">
                <div className="stat-top"><span>Elegíveis na rodada</span><div className="stat-icon green"><ShieldCheck size={17} /></div></div>
                <div className="stat-value">{eligibleParticipants.length}</div>
                <div className="stat-foot">Considerando as regras atuais</div>
              </div>
              <div className="stat-card">
                <div className="stat-top"><span>Bloqueio temporário</span><div className="stat-icon amber"><LockKeyhole size={17} /></div></div>
                <div className="stat-value">{blockedParticipants.length}</div>
                <div className="stat-foot">Aguardando retorno</div>
              </div>
              <div className="stat-card">
                <div className="stat-top"><span>Rodadas realizadas</span><div className="stat-icon violet"><Trophy size={17} /></div></div>
                <div className="stat-value">{state.winners.length}</div>
                <div className="stat-foot">Neste histórico demonstrativo</div>
              </div>
            </section>

            <section className="prize-summary-grid">
              <div className="prize-summary-card kk-card">
                <div className="prize-summary-icon"><Wallet size={17} /></div>
                <div><span>Total distribuído em KK</span><strong>{formatNumber(totals.kk)} <small>KK</small></strong></div>
              </div>
              <div className="prize-summary-card dd-card">
                <div className="prize-summary-icon"><GemIcon /></div>
                <div><span>Total distribuído em DD</span><strong>{formatNumber(totals.dd)} <small>DD</small></strong></div>
              </div>
              <div className="prize-summary-card pokemon-card">
                <div className="prize-summary-icon"><Star size={17} /></div>
                <div><span>Pokémon entregues</span><strong>{totals.pokemon}</strong></div>
              </div>
              <div className="prize-summary-card item-card">
                <div className="prize-summary-icon"><Gift size={17} /></div>
                <div><span>Outros itens</span><strong>{totals.items}</strong></div>
              </div>
            </section>

            <section className="main-grid">
              <div className="panel draw-panel">
                <div className="panel-heading">
                  <div>
                    <div className="panel-kicker">PRÓXIMA RODADA</div>
                    <h2>Configurar sorteio <span className="round-number">#{String(upcomingRound).padStart(2, "0")}</span></h2>
                  </div>
                  <div className="panel-heading-icon"><Dices size={19} /></div>
                </div>

                <div className="field-group">
                  <label>Tipo de prêmio</label>
                  <div className="prize-type-grid">
                    <button className={state.settings.prizeType === "KK" ? "prize-type selected" : "prize-type"} type="button" onClick={() => updateSettings({ prizeType: "KK" })}>
                      <Wallet size={17} /><span>KK</span>
                    </button>
                    <button className={state.settings.prizeType === "DD" ? "prize-type selected" : "prize-type"} type="button" onClick={() => updateSettings({ prizeType: "DD" })}>
                      <GemIcon /><span>DD</span>
                    </button>
                    <button className={state.settings.prizeType === "POKEMON" ? "prize-type selected" : "prize-type"} type="button" onClick={() => updateSettings({ prizeType: "POKEMON" })}>
                      <Star size={17} /><span>Pokémon</span>
                    </button>
                    <button className={state.settings.prizeType === "ITEM" ? "prize-type selected" : "prize-type"} type="button" onClick={() => updateSettings({ prizeType: "ITEM" })}>
                      <Gift size={17} /><span>Item</span>
                    </button>
                  </div>
                </div>

                {(state.settings.prizeType === "KK" || state.settings.prizeType === "DD") ? (
                  <div className="field-group">
                    <label htmlFor="prize-amount">Valor do prêmio</label>
                    <div className="input-with-suffix">
                      <input
                        id="prize-amount"
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={state.settings.amount}
                        onChange={(event) => updateSettings({ amount: event.target.value })}
                      />
                      <span>{state.settings.prizeType}</span>
                    </div>
                    <span className="field-hint">
                      {state.settings.prizeType === "KK" ? "15 KK = 15 milhões de dinheiro do jogo." : "Diamantes adquiridos via dinheiro real."}
                    </span>
                  </div>
                ) : (
                  <div className="field-group">
                    <label htmlFor="prize-description">{state.settings.prizeType === "POKEMON" ? "Nome do Pokémon" : "Descrição do item"}</label>
                    <input
                      id="prize-description"
                      className="text-input"
                      type="text"
                      placeholder={state.settings.prizeType === "POKEMON" ? "Ex.: Gengar, Dragonite..." : "Ex.: Papel, item raro..."}
                      value={state.settings.description}
                      onChange={(event) => updateSettings({ description: event.target.value })}
                    />
                    <span className="field-hint">O prêmio será registrado no histórico sem somar aos totais de KK ou DD.</span>
                  </div>
                )}

                <div className="settings-divider" />
                <div className="field-group">
                  <div className="label-row"><label htmlFor="sub-multiplier">Chances para SUBs</label><span className="value-chip">x{state.settings.subMultiplier}</span></div>
                  <div className="multiplier-row">
                    <input
                      id="sub-multiplier"
                      type="range"
                      min="1"
                      max="10"
                      step="1"
                      value={state.settings.subMultiplier}
                      onChange={(event) => updateSettings({ subMultiplier: Number(event.target.value) })}
                    />
                    <span className="multiplier-value">x{state.settings.subMultiplier}</span>
                  </div>
                  <div className="range-labels"><span>x1 · Normal</span><span>x10 · Máximo</span></div>
                </div>

                <div className="toggle-row">
                  <div className="toggle-copy">
                    <strong><Crown size={15} /> Somente inscritos (SUB)</strong>
                    <span>Participantes normais não entram nesta rodada.</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={state.settings.subsOnly}
                    className={state.settings.subsOnly ? "switch on" : "switch"}
                    onClick={() => updateSettings({ subsOnly: !state.settings.subsOnly })}
                  ><span /></button>
                </div>

                <div className="field-group cooldown-field">
                  <div className="label-row"><label htmlFor="cooldown">Bloqueio após vencer</label><span className="value-chip">{state.settings.cooldownRounds} rodadas</span></div>
                  <select
                    id="cooldown"
                    value={state.settings.cooldownRounds}
                    onChange={(event) => updateSettings({ cooldownRounds: Number(event.target.value) })}
                  >
                    {Array.from({ length: 11 }, (_, index) => (
                      <option value={index} key={index}>{index === 0 ? "Não bloquear" : index + (index === 1 ? " rodada" : " rodadas")}</option>
                    ))}
                  </select>
                  <span className="field-hint">Ex.: 3 rodadas significa ficar fora das próximas 3 e voltar na 4ª.</span>
                </div>

                <div className="field-group keyword-field">
                  <label htmlFor="keyword">Palavra-chave (futura integração)</label>
                  <input
                    id="keyword"
                    className="text-input"
                    value={state.settings.keyword}
                    onChange={(event) => updateSettings({ keyword: event.target.value })}
                  />
                </div>

                <div className="draw-preview">
                  <div><span>Prêmio desta rodada</span><strong>{prizeLabel(state.settings.prizeType, state.settings.amount, state.settings.description)}</strong></div>
                  <div><span>Participantes elegíveis</span><strong>{eligibleParticipants.length}</strong></div>
                </div>
                <button className="button button-primary draw-button" type="button" onClick={drawWinner} disabled={eligibleParticipants.length === 0}>
                  <Dices size={17} /> REALIZAR SORTEIO <ArrowRight size={16} />
                </button>
                <button className="undo-button" type="button" onClick={undoLastDraw} disabled={state.winners.length === 0}>
                  <History size={14} /> Desfazer último sorteio
                </button>
              </div>

              <div className="right-column">
                <div className="panel participants-panel">
                  <div className="panel-heading participant-heading">
                    <div>
                      <div className="panel-kicker">LISTA DE INSCRITOS</div>
                      <h2>Participantes <span className="count-bubble">{state.participants.length}</span></h2>
                    </div>
                    <button className="icon-button" type="button" onClick={addParticipant} title="Adicionar participante manualmente">
                      <Plus size={17} />
                    </button>
                  </div>

                  <div className="participant-toolbar">
                    <div className="search-box">
                      <Search size={15} />
                      <input
                        aria-label="Buscar participante"
                        placeholder="Buscar participante..."
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                      />
                      {search && <button type="button" onClick={() => setSearch("")}><X size={13} /></button>}
                    </div>
                    <button className="filter-button" type="button" onClick={() => setParticipantFilter(participantFilter === "all" ? "eligible" : participantFilter === "eligible" ? "blocked" : "all")} title="Alternar filtro">
                      <ListFilter size={15} />
                    </button>
                  </div>

                  <div className="participant-tabs">
                    <button className={participantFilter === "all" ? "active" : ""} type="button" onClick={() => setParticipantFilter("all")}>Todos <span>{state.participants.length}</span></button>
                    <button className={participantFilter === "eligible" ? "active" : ""} type="button" onClick={() => setParticipantFilter("eligible")}>Elegíveis <span>{eligibleParticipants.length}</span></button>
                    <button className={participantFilter === "blocked" ? "active" : ""} type="button" onClick={() => setParticipantFilter("blocked")}>Em pausa <span>{blockedParticipants.length}</span></button>
                  </div>

                  <div className="participant-list">
                    {filteredParticipants.length > 0 ? filteredParticipants.map(renderParticipant) : (
                      <div className="empty-state compact-empty">
                        <Users size={24} />
                        <strong>Nenhum participante encontrado</strong>
                        <span>Altere o filtro ou a busca.</span>
                      </div>
                    )}
                  </div>
                  <div className="participant-list-footer">
                    <span>Exibindo {filteredParticipants.length} de {state.participants.length}</span>
                    <button type="button" className="text-danger-button" onClick={clearParticipants}><Trash2 size={13} /> Limpar lista</button>
                  </div>
                </div>

                <div className="panel blocked-panel">
                  <div className="panel-heading compact-heading">
                    <div>
                      <div className="panel-kicker">RETORNO AUTOMÁTICO</div>
                      <h2>Bloqueio temporário <span className="count-bubble amber-bubble">{blockedParticipants.length}</span></h2>
                    </div>
                    <LockKeyhole size={17} className="muted-icon" />
                  </div>
                  {blockedParticipants.length > 0 ? (
                    <div className="blocked-list">{blockedParticipants.map(renderBlocked)}</div>
                  ) : (
                    <div className="empty-inline"><Check size={15} /> Ninguém está bloqueado no momento.</div>
                  )}
                </div>
              </div>
            </section>

            <section className="panel recent-panel">
              <div className="panel-heading">
                <div>
                  <div className="panel-kicker">RESULTADOS RECENTES</div>
                  <h2>Últimos ganhadores</h2>
                </div>
                <button className="button button-ghost small-button" type="button" onClick={() => setView("history")}>
                  Ver histórico completo <ArrowRight size={14} />
                </button>
              </div>
              <div className="recent-winners">
                {sortedWinners.slice(0, 4).map((winner) => (
                  <div className="winner-row" key={winner.id}>
                    <div className="winner-medal"><Trophy size={16} /></div>
                    <div className="winner-main">
                      <strong>{winner.participantName}</strong>
                      <span>Rodada #{String(winner.roundNumber).padStart(2, "0")} · {formatTime(winner.createdAt)}</span>
                    </div>
                    {winner.isSub && <span className="sub-tag"><Crown size={11} /> SUB</span>}
                    <strong className="winner-prize">{winner.prizeLabel}</strong>
                  </div>
                ))}
                {sortedWinners.length === 0 && <div className="empty-inline">Os resultados aparecerão aqui após o primeiro sorteio.</div>}
              </div>
            </section>
          </>
        ) : (
          <section className="history-page">
            <div className="page-heading">
              <div>
                <div className="eyebrow"><History size={13} /> REGISTROS E PREMIAÇÕES</div>
                <h1>Histórico de sorteios</h1>
                <p>Consulte os resultados do dia ou o acumulado geral do evento.</p>
              </div>
              <button className="button button-ghost" type="button" onClick={() => setHistoryMode("all")}>
                <History size={15} /> Histórico geral
              </button>
            </div>

            <section className="history-summary-grid">
              <div className="history-summary-card"><span>KK distribuídos</span><strong>{formatNumber(totals.kk)} <small>KK</small></strong></div>
              <div className="history-summary-card"><span>DD distribuídos</span><strong>{formatNumber(totals.dd)} <small>DD</small></strong></div>
              <div className="history-summary-card"><span>Pokémon sorteados</span><strong>{totals.pokemon}</strong></div>
              <div className="history-summary-card"><span>Itens sorteados</span><strong>{totals.items}</strong></div>
            </section>

            <div className="panel history-table-panel">
              <div className="history-toolbar">
                <div>
                  <div className="panel-kicker">LISTA DE RESULTADOS</div>
                  <h2>Ganhadores</h2>
                </div>
                <div className="history-controls">
                  <div className="segmented-control">
                    <button className={historyMode === "today" ? "selected" : ""} type="button" onClick={() => setHistoryMode("today")}>Por dia</button>
                    <button className={historyMode === "all" ? "selected" : ""} type="button" onClick={() => setHistoryMode("all")}>Geral</button>
                  </div>
                  {historyMode === "today" && (
                    <input
                      className="date-input"
                      aria-label="Selecionar dia do histórico"
                      type="date"
                      value={historyDate}
                      onChange={(event) => setHistoryDate(event.target.value)}
                    />
                  )}
                </div>
              </div>
              <div className="history-table-wrap">
                <table className="history-table">
                  <thead><tr><th>RODADA</th><th>GANHADOR</th><th>PRÊMIO</th><th>DATA / HORÁRIO</th><th>BLOQUEIO</th></tr></thead>
                  <tbody>
                    {visibleWinners.map((winner) => (
                      <tr key={winner.id}>
                        <td><span className="round-cell">#{String(winner.roundNumber).padStart(2, "0")}</span></td>
                        <td><div className="table-user"><span className="table-avatar">{winner.participantName.slice(0, 1)}</span><strong>{winner.participantName}</strong>{winner.isSub && <span className="sub-tag"><Crown size={10} /> SUB</span>}</div></td>
                        <td><span className="table-prize">{winner.prizeLabel}</span><small className="prize-category">{prizeTypeName(winner.prizeType)}</small></td>
                        <td>{formatTime(winner.createdAt)}</td>
                        <td>{winner.cooldownRounds > 0 ? winner.cooldownRounds + (winner.cooldownRounds === 1 ? " rodada" : " rodadas") : "Nenhum"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {visibleWinners.length === 0 && (
                  <div className="empty-state">
                    <CalendarDays size={28} />
                    <strong>Nenhum sorteio encontrado</strong>
                    <span>Não há resultados para a data selecionada.</span>
                  </div>
                )}
              </div>
            </div>

            <div className="panel leaderboard-panel">
              <div className="panel-heading">
                <div><div className="panel-kicker">ACUMULADO POR PARTICIPANTE</div><h2>Ranking de ganhadores</h2></div>
                <Award size={19} className="muted-icon" />
              </div>
              {leaderboard.length > 0 ? (
                <div className="leaderboard-list">
                  {leaderboard.map((player, index) => (
                    <div className="leaderboard-row" key={player.participantId}>
                      <span className="leaderboard-rank">{String(index + 1).padStart(2, "0")}</span>
                      <div className="leaderboard-name"><strong>{player.name}</strong><span>{player.wins} {player.wins === 1 ? "vitória" : "vitórias"}</span></div>
                      <div className="leaderboard-prizes">
                        {player.kk > 0 && <span className="kk-text">{formatNumber(player.kk)} KK</span>}
                        {player.dd > 0 && <span className="dd-text">{formatNumber(player.dd)} DD</span>}
                        {player.pokemon > 0 && <span>{player.pokemon} Pokémon</span>}
                        {player.items > 0 && <span>{player.items} itens</span>}
                      </div>
                    </div>
                  ))}
                </div>
              ) : <div className="empty-inline">Ainda não há ganhadores registrados.</div>}
            </div>
          </section>
        )}

        <footer className="app-footer">
          <span>PIW SORTEIOS <span className="footer-dot">·</span> Versão 0.1.0</span>
          <span>Os dados desta demonstração ficam salvos neste navegador.</span>
        </footer>
      </main>

      {toast && (
        <div className="toast-message" role="status">
          <Check size={16} /> {toast}
          <button type="button" onClick={() => setToast("")} aria-label="Fechar aviso"><X size={14} /></button>
        </div>
      )}
    </div>
  );
}

function GemIcon() {
  return <CircleDollarSign size={17} />;
}

export default App;