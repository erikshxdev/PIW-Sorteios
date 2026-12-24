import { useEffect, useMemo, useRef, useState } from "react";
import {
  Award, CalendarDays, Check, ChevronRight, Clock3, Crown, Dices,
  Flag, Gift, History, Plus, Search, Star, Swords, Trash2, Trophy, Users, Wallet, X,
} from "lucide-react";
import {
  beginTwitchAuthorization,
  completeTwitchAuthorization,
  TWITCH_CLIENT_ID,
  connectTwitchEventSub,
  extractTwitchChannel,
  getTwitchChannel,
  validateTwitchToken,
  type TwitchAuthSession,
  type TwitchChatMessage,
} from "./twitch";
import ElementalBattleGame from "./ElementalBattleGame";
import RacingGame from "./RacingGame";

type PrizeType = "KK" | "DD" | "POKEMON" | "ITEM";
type View = "draw" | "history" | "games";
type ResultStage = "idle" | "drawing" | "waiting" | "expired";

interface Participant {
  id: string;
  twitchUserId?: string;
  name: string;
  isSub: boolean;
  returnRound: number | null;
  joinedAt: string;
  isTest?: boolean;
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
interface Settings {
  prizeType: PrizeType;
  amount: string;
  description: string;
  subMultiplier: number;
  subsOnly: boolean;
  spinDurationOption: string;
  manualSpinDuration: string;
  cooldownRounds: number;
  twitchChatUrl: string;
  keyword: string;
  anyMessageJoins: boolean;
}
interface AppState {
  participants: Participant[];
  winners: Winner[];
  nextRoundNumber: number;
  settings: Settings;
}
interface Candidate {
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
  deadlineAt: number;
  isTest?: boolean;
}

const STORAGE_KEY = "piw-sorteios-local-v3";

function dateKey(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
function formatNumber(value: number): string {
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(value);
}
function formatDate(value: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
  }).format(new Date(value));
}
function formatPrize(type: PrizeType, amount: string, description: string): string {
  if (type === "KK" || type === "DD") return formatNumber(Number(amount)) + " " + type;
  return "1x " + (description.trim() || (type === "POKEMON" ? "Pokémon" : "Item"));
}
function typeLabel(type: PrizeType): string {
  if (type === "KK") return "KK";
  if (type === "DD") return "Diamantes";
  if (type === "POKEMON") return "Pokémon";
  return "Item";
}

function blocked(participant: Participant, round: number): boolean {
  return participant.returnRound !== null && participant.returnRound > round;
}

function makeInitialState(): AppState {
  return {
    participants: [],
    winners: [],
    nextRoundNumber: 1,
    settings: {
      prizeType: "KK",
      amount: "15",
      description: "",
      subMultiplier: 2,
      subsOnly: false,
      spinDurationOption: "10",
      manualSpinDuration: "120",
      cooldownRounds: 3,
      twitchChatUrl: "",
      keyword: "!sorteio",
      anyMessageJoins: false,
    },
  };
}

function loadState(): AppState {
  try {
    // The previous key contained only demonstration names and seeded results.
    localStorage.removeItem("piw-sorteios-demo-v2");
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppState>;
      if (Array.isArray(parsed.participants) && Array.isArray(parsed.winners)) {
        const defaults = makeInitialState();
        return {
          ...defaults,
          ...parsed,
          settings: {
            ...defaults.settings,
            ...(parsed.settings ?? {}),
          },
        };
      }
    }
  } catch {
    // Invalid local data starts with an empty participant and winner list.
  }
  return makeInitialState();
}

export default function App() {
  const [data, setData] = useState<AppState>(loadState);
  const [view, setView] = useState<View>("draw");
  const [testMode, setTestMode] = useState(() => localStorage.getItem("piw-sorteios-test-mode") === "true");
  const [testPlayerCount, setTestPlayerCount] = useState(() => localStorage.getItem("piw-sorteios-test-count") ?? "50");
  const [selectedGame, setSelectedGame] = useState<"battle" | "racing">("battle");
  const [showBlocked, setShowBlocked] = useState(false);
  const [search, setSearch] = useState("");
  const [historyMode, setHistoryMode] = useState<"day" | "all">("day");
  const [historyDate, setHistoryDate] = useState(dateKey(new Date()));
  const [stage, setStage] = useState<ResultStage>("idle");
  const [candidate, setCandidate] = useState<Candidate | null>(null);
  const [rollingName, setRollingName] = useState("");
  const [secondsLeft, setSecondsLeft] = useState(20);
  const [excludedThisRound, setExcludedThisRound] = useState<string[]>([]);
  const [toast, setToast] = useState("");
  const [twitchStatus, setTwitchStatus] = useState("Desconectado");
  const [twitchConnected, setTwitchConnected] = useState(false);
  const [twitchLogin, setTwitchLogin] = useState("");
  const [twitchUserId, setTwitchUserId] = useState("");
  const spinTimer = useRef<number | null>(null);
  const finishTimer = useRef<number | null>(null);
  const chatSocket = useRef<WebSocket | null>(null);
  const accessToken = useRef<string | null>(null);
  const tokenValidationTimer = useRef<number | null>(null);
  const oauthCallbackHandled = useRef(false);
  const dataRef = useRef(data);
  const stageRef = useRef(stage);
  const candidateRef = useRef(candidate);
  const confirmWinnerRef = useRef<() => void>(() => undefined);
  dataRef.current = data;
  stageRef.current = stage;
  candidateRef.current = candidate;

  const round = data.nextRoundNumber;
  const parsedTestCount = Number(testPlayerCount);
  const testCountValid = Number.isInteger(parsedTestCount) && parsedTestCount >= 2 && parsedTestCount <= 200;
  const testParticipants = useMemo<Participant[]>(() => {
    if (!testMode || !testCountValid) return [];
    return Array.from({ length: parsedTestCount }, (_, index) => ({
      id: "test-player-" + String(index + 1),
      name: "Player " + String(index + 1).padStart(3, "0"),
      isSub: (index + 1) % 5 === 0,
      returnRound: null,
      joinedAt: "test",
      isTest: true,
    }));
  }, [testMode, testCountValid, parsedTestCount]);
  const blockedPeople = useMemo(
    () => data.participants.filter((person) => blocked(person, round)),
    [data.participants, round],
  );
  const eligible = useMemo(
    () => data.participants.filter((person) =>
      Boolean(person.twitchUserId) &&
      !blocked(person, round) &&
      !excludedThisRound.includes(person.id) &&
      (!data.settings.subsOnly || person.isSub),
    ),
    [data.participants, data.settings.subsOnly, round, excludedThisRound],
  );
  const drawEligible = useMemo(
    () => [...(twitchConnected ? eligible : []), ...testParticipants.filter((person) => !data.settings.subsOnly || person.isSub)],
    [eligible, testParticipants, twitchConnected, data.settings.subsOnly],
  );
  const gameParticipants = useMemo(
    () => [
      ...(twitchConnected ? data.participants
        .filter((person) => Boolean(person.twitchUserId))
        .map((person) => ({ id: person.id, name: person.name })) : []),
      ...testParticipants.map((person) => ({ id: person.id, name: person.name })),
    ],
    [data.participants, testParticipants, twitchConnected],
  );
  const gameConnected = twitchConnected || testParticipants.length >= 2;
  const filteredPeople = useMemo(() => {
    const query = search.trim().toLowerCase();
    return data.participants
      .filter((person) => showBlocked ? blocked(person, round) : !blocked(person, round))
      .filter((person) => !query || person.name.toLowerCase().includes(query))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [data.participants, search, showBlocked, round]);

  const totals = useMemo(() => data.winners.reduce(
    (sum, winner) => {
      if (winner.prizeType === "KK") sum.kk += winner.prizeAmount;
      if (winner.prizeType === "DD") sum.dd += winner.prizeAmount;
      if (winner.prizeType === "POKEMON") sum.pokemon += 1;
      if (winner.prizeType === "ITEM") sum.items += 1;
      return sum;
    },
    { kk: 0, dd: 0, pokemon: 0, items: 0 },
  ), [data.winners]);

  const dailyWinners = useMemo(
    () => [...data.winners]
      .filter((winner) => historyMode === "all" || winner.date === historyDate)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [data.winners, historyMode, historyDate],
  );

  const leaderboard = useMemo(() => {
    const rows = new Map<string, { id: string; name: string; kk: number; dd: number; pokemon: number; items: number; wins: number }>();
    data.winners.forEach((winner) => {
      const row = rows.get(winner.participantId) ?? {
        id: winner.participantId, name: winner.participantName, kk: 0, dd: 0, pokemon: 0, items: 0, wins: 0,
      };
      if (winner.prizeType === "KK") row.kk += winner.prizeAmount;
      if (winner.prizeType === "DD") row.dd += winner.prizeAmount;
      if (winner.prizeType === "POKEMON") row.pokemon += 1;
      if (winner.prizeType === "ITEM") row.items += 1;
      row.wins += 1;
      rows.set(winner.participantId, row);
    });
    return Array.from(rows.values()).sort((a, b) => (b.kk + b.dd) - (a.kk + a.dd) || b.wins - a.wins);
  }, [data.winners]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }, [data]);
  useEffect(() => {
    localStorage.setItem("piw-sorteios-test-mode", String(testMode));
    localStorage.setItem("piw-sorteios-test-count", testPlayerCount);
  }, [testMode, testPlayerCount]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);
  useEffect(() => () => {
    if (spinTimer.current !== null) window.clearTimeout(spinTimer.current);
    if (finishTimer.current !== null) window.clearTimeout(finishTimer.current);
    if (tokenValidationTimer.current !== null) window.clearInterval(tokenValidationTimer.current);
    chatSocket.current?.close();
  }, []);
  useEffect(() => {
    if (stage !== "waiting" || !candidate || candidate.isTest) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((candidate.deadlineAt - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) {
        setExcludedThisRound((previous) =>
          previous.includes(candidate.participantId) ? previous : [...previous, candidate.participantId],
        );
        setStage("expired");
      }
    };
    tick();
    const timer = window.setInterval(tick, 200);
    return () => window.clearInterval(timer);
  }, [stage, candidate]);

  const updateSettings = (patch: Partial<Settings>) => {
    setData((previous) => ({ ...previous, settings: { ...previous.settings, ...patch } }));
  };
  const stopSpin = () => {
    if (spinTimer.current !== null) window.clearTimeout(spinTimer.current);
    if (finishTimer.current !== null) window.clearTimeout(finishTimer.current);
    spinTimer.current = null;
    finishTimer.current = null;
  };
  const startDraw = (excluded = excludedThisRound) => {
    if (stage === "drawing" || stage === "waiting") return;
    if (!twitchConnected && testParticipants.length === 0) {
      setToast("Conecte a Twitch ou ative os players de teste para sortear.");
      return;
    }
    const pool = [
      ...(twitchConnected ? data.participants.filter((person) =>
        Boolean(person.twitchUserId) &&
        !blocked(person, round) &&
        !excluded.includes(person.id) &&
        (!data.settings.subsOnly || person.isSub),
      ) : []),
      ...testParticipants.filter((person) =>
        !excluded.includes(person.id) && (!data.settings.subsOnly || person.isSub),
      ),
    ];
    if (pool.length === 0) {
      setToast("Não há mais participantes elegíveis neste sorteio.");
      return;
    }
    const currency = data.settings.prizeType === "KK" || data.settings.prizeType === "DD";
    const spinSeconds = data.settings.spinDurationOption === "manual"
      ? Number(data.settings.manualSpinDuration)
      : Number(data.settings.spinDurationOption);
    if (!Number.isInteger(spinSeconds) || spinSeconds < 1 || spinSeconds > 3600) {
      setToast("Informe um tempo da roleta entre 1 e 3600 segundos.");
      return;
    }
    if (currency && (!Number.isFinite(Number(data.settings.amount)) || Number(data.settings.amount) <= 0)) {
      setToast("Informe um valor válido para o prêmio.");
      return;
    }
    if (!currency && !data.settings.description.trim()) {
      setToast("Informe o nome do Pokémon ou do item.");
      return;
    }
    stopSpin();
    const weighted = pool.map((person) => ({
      person, weight: person.isSub ? data.settings.subMultiplier : 1,
    }));
    const totalWeight = weighted.reduce((sum, item) => sum + item.weight, 0);
    let roll = Math.random() * totalWeight;
    let winner = weighted[weighted.length - 1].person;
    for (const item of weighted) {
      roll -= item.weight;
      if (roll < 0) {
        winner = item.person;
        break;
      }
    }
    const prize = formatPrize(data.settings.prizeType, data.settings.amount, data.settings.description);
    const nextCandidate: Candidate = {
      id: crypto.randomUUID(),
      roundNumber: round,
      participantId: winner.id,
      participantName: winner.name,
      isSub: winner.isSub,
      prizeType: data.settings.prizeType,
      prizeAmount: currency ? Number(data.settings.amount) : 1,
      prizeDescription: data.settings.description.trim(),
      prizeLabel: prize,
      cooldownRounds: data.settings.cooldownRounds,
      deadlineAt: 0,
      isTest: Boolean(winner.isTest),
    };
    setCandidate(nextCandidate);
    setStage("drawing");
    setRollingName(pool[0].name);
    const spinStartedAt = Date.now();
    const spinDuration = spinSeconds * 1000;
    const advanceRoulette = () => {
      const progress = Math.min((Date.now() - spinStartedAt) / spinDuration, 1);
      setRollingName(pool[Math.floor(Math.random() * pool.length)].name);

      if (progress < 0.995) {
        // Fast at the beginning; the interval becomes much longer near the end.
        const nextDelay = 45 + Math.pow(progress, 4.5) * 1250;
        spinTimer.current = window.setTimeout(advanceRoulette, nextDelay);
      }
    };
    spinTimer.current = window.setTimeout(advanceRoulette, 45);
    finishTimer.current = window.setTimeout(() => {
      stopSpin();
      setRollingName(winner.name);
      setCandidate({ ...nextCandidate, deadlineAt: Date.now() + 20_000 });
      setSecondsLeft(20);
      setStage("waiting");
    }, spinDuration);
  };
  const confirmWinner = () => {
    if (!candidate || stage !== "waiting") return;
    if (candidate.isTest) {
      setCandidate(null);
      setStage("idle");
      setExcludedThisRound([]);
      setToast("Teste concluído: " + candidate.participantName + ". Nenhum prêmio, bloqueio ou histórico foi salvo.");
      return;
    }
    if (Date.now() >= candidate.deadlineAt) {
      setExcludedThisRound((previous) =>
        previous.includes(candidate.participantId) ? previous : [...previous, candidate.participantId],
      );
      setStage("expired");
      setToast(candidate.participantName + " respondeu após o prazo. O prêmio não foi registrado.");
      return;
    }
    const returnRound = candidate.cooldownRounds > 0
      ? candidate.roundNumber + candidate.cooldownRounds + 1
      : null;
    const winner: Winner = {
      id: candidate.id,
      roundNumber: candidate.roundNumber,
      participantId: candidate.participantId,
      participantName: candidate.participantName,
      isSub: candidate.isSub,
      prizeType: candidate.prizeType,
      prizeAmount: candidate.prizeAmount,
      prizeDescription: candidate.prizeDescription,
      prizeLabel: candidate.prizeLabel,
      cooldownRounds: candidate.cooldownRounds,
      returnRound,
      createdAt: new Date().toISOString(),
      date: dateKey(new Date()),
    };
    setData((previous) => ({
      ...previous,
      participants: previous.participants.map((person) =>
        person.id === candidate.participantId ? { ...person, returnRound } : person,
      ),
      winners: [...previous.winners, winner],
      nextRoundNumber: previous.nextRoundNumber + 1,
    }));
    setExcludedThisRound([]);
    setCandidate(null);
    setStage("idle");
    setToast(candidate.participantName + " confirmou o prêmio: " + candidate.prizeLabel + ".");
  };
  confirmWinnerRef.current = confirmWinner;

  const openTwitchChat = async (session: TwitchAuthSession, channel: string) => {
    if (tokenValidationTimer.current !== null) window.clearInterval(tokenValidationTimer.current);
    chatSocket.current?.close();
    accessToken.current = session.accessToken;
    setTwitchLogin(session.login);
    setTwitchUserId(session.userId);
    setTwitchConnected(false);
    setTwitchStatus("Localizando o canal na Twitch...");

    try {
      const channelInfo = await getTwitchChannel(TWITCH_CLIENT_ID, session.accessToken, channel);
      setTwitchStatus("Conectando ao chat #" + channelInfo.login + "...");

      const socket = connectTwitchEventSub(
        session.accessToken,
        TWITCH_CLIENT_ID,
        session.userId,
        channelInfo.id,
        channelInfo.login,
        (message: TwitchChatMessage) => {
          const activeCandidate = candidateRef.current;
          if (
            stageRef.current === "waiting" &&
            activeCandidate?.participantId === "twitch:" + message.userId
          ) {
            confirmWinnerRef.current();
            return;
          }

          const settings = dataRef.current.settings;
          const normalizedMessage = message.text.trim().toLocaleLowerCase("pt-BR");
          const normalizedKeyword = settings.keyword.trim().toLocaleLowerCase("pt-BR");
          const shouldJoin = settings.anyMessageJoins
            ? normalizedMessage.length > 0
            : normalizedKeyword.length > 0 && normalizedMessage === normalizedKeyword;
          const participantId = "twitch:" + message.userId;
          const joinedAt = new Date().toISOString();

          if (!shouldJoin) {
            setData((previous) => {
              if (!previous.participants.some((person) => person.id === participantId)) return previous;
              return {
                ...previous,
                participants: previous.participants.map((person) =>
                  person.id === participantId
                    ? { ...person, twitchUserId: message.userId, name: message.username, isSub: message.isSub }
                    : person,
                ),
              };
            });
            return;
          }

          setData((previous) => {
            const existing = previous.participants.find((person) => person.id === participantId);
            const manualMatch = previous.participants.find((person) =>
              !person.twitchUserId &&
              person.name.trim().toLocaleLowerCase("pt-BR") === message.username.trim().toLocaleLowerCase("pt-BR"),
            );
            if (existing) {
              return {
                ...previous,
                participants: previous.participants.map((person) =>
                  person.id === participantId
                    ? { ...person, twitchUserId: message.userId, name: message.username, isSub: message.isSub }
                    : person,
                ),
              };
            }
            if (manualMatch) {
              return {
                ...previous,
                participants: previous.participants.map((person) =>
                  person.id === manualMatch.id
                    ? { ...person, id: participantId, twitchUserId: message.userId, name: message.username, isSub: message.isSub }
                    : person,
                ),
              };
            }
            return {
              ...previous,
              participants: [...previous.participants, {
                id: participantId,
                twitchUserId: message.userId,
                name: message.username,
                isSub: message.isSub,
                returnRound: null,
                joinedAt,
              }],
            };
          });
        },
        (status: string) => {
          setTwitchStatus(status);
          if (status.startsWith("Conectado ao chat")) setTwitchConnected(true);
          if (/(falha|revogou|reconex|encerrad|erro|não foi possível)/i.test(status)) {
            setTwitchConnected(false);
          }
        },
      );
      chatSocket.current = socket;

      tokenValidationTimer.current = window.setInterval(() => {
        const currentToken = accessToken.current;
        if (!currentToken) return;
        void validateTwitchToken(currentToken).catch((error: unknown) => {
          chatSocket.current?.close();
          chatSocket.current = null;
          accessToken.current = null;
          setTwitchLogin("");
          setTwitchUserId("");
          setTwitchConnected(false);
          setTwitchStatus(error instanceof Error ? error.message : "A autorização Twitch expirou.");
          if (tokenValidationTimer.current !== null) window.clearInterval(tokenValidationTimer.current);
          tokenValidationTimer.current = null;
        });
      }, 60 * 60 * 1000);
    } catch (error) {
      accessToken.current = null;
      setTwitchLogin("");
      setTwitchUserId("");
      setTwitchConnected(false);
      setTwitchStatus(error instanceof Error ? error.message : "Não foi possível conectar ao canal.");
    }
  };

  const handleTwitchConnection = async () => {
    const channel = extractTwitchChannel(data.settings.twitchChatUrl);
    if (!channel) {
      setTwitchStatus("Informe um link válido do chat da Twitch.");
      return;
    }
    if (accessToken.current && twitchLogin && twitchUserId) {
      void openTwitchChat({
        accessToken: accessToken.current,
        login: twitchLogin,
        userId: twitchUserId,
        expiresIn: 0,
      }, channel);
      return;
    }
    setTwitchStatus("Abrindo autorização da Twitch...");
    try {
      await beginTwitchAuthorization(TWITCH_CLIENT_ID);
    } catch (error) {
      setTwitchStatus(error instanceof Error ? error.message : "Não foi possível iniciar a autorização.");
    }
  };

  const disconnectTwitch = () => {
    if (tokenValidationTimer.current !== null) window.clearInterval(tokenValidationTimer.current);
    tokenValidationTimer.current = null;
    accessToken.current = null;
    chatSocket.current?.close();
    chatSocket.current = null;
    setTwitchConnected(false);
    setTwitchLogin("");
    setTwitchUserId("");
    setTwitchStatus("Desconectado");
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if ((!params.has("code") && !params.has("error")) || oauthCallbackHandled.current) return;
    oauthCallbackHandled.current = true;
    setTwitchStatus("Validando autorização da Twitch...");
    void completeTwitchAuthorization(TWITCH_CLIENT_ID).then((session) => {
      if (!session) return;
      accessToken.current = session.accessToken;
      setTwitchLogin(session.login);
      setTwitchUserId(session.userId);
      const channel = extractTwitchChannel(data.settings.twitchChatUrl);
      if (!channel) {
        setTwitchStatus("Conta autorizada. Informe o link do chat para começar a leitura.");
        return;
      }
      void openTwitchChat(session, channel);
    }).catch((error: unknown) => {
      window.history.replaceState({}, document.title, window.location.pathname);
      setTwitchStatus(error instanceof Error ? error.message : "Falha na autorização Twitch.");
    });
  }, []);

  const drawAgain = () => {
    const excluded = candidate && !excludedThisRound.includes(candidate.participantId)
      ? [...excludedThisRound, candidate.participantId]
      : excludedThisRound;
    setCandidate(null);
    setStage("idle");
    startDraw(excluded);
  };
  const cancelCurrentDraw = () => {
    stopSpin();
    setCandidate(null);
    setStage("idle");
    setToast("Animação encerrada. Nenhum prêmio foi registrado.");
  };
  const clearParticipants = () => {
    if (!window.confirm("Limpar a lista atual? O histórico de ganhadores será preservado.")) return;
    setData((previous) => ({ ...previous, participants: [] }));
    setToast("Lista limpa. O histórico foi preservado.");
  };
  const removePerson = (id: string) => {
    const person = data.participants.find((entry) => entry.id === id);
    setData((previous) => ({
      ...previous,
      participants: previous.participants.filter((entry) => entry.id !== id),
    }));
    setToast((person?.name ?? "Participante") + " removido.");
  };
  const releasePerson = (id: string) => {
    setData((previous) => ({
      ...previous,
      participants: previous.participants.map((person) =>
        person.id === id ? { ...person, returnRound: null } : person,
      ),
    }));
    setToast("Bloqueio removido. Participante liberado.");
  };
  const addPerson = () => {
    const value = window.prompt("Nome do participante:");
    const name = value?.trim();
    if (!name) return;
    if (data.participants.some((person) => person.name.toLowerCase() === name.toLowerCase())) {
      setToast("Esse participante já está na lista.");
      return;
    }
    setData((previous) => ({
      ...previous,
      participants: [...previous.participants, {
        id: "manual-" + crypto.randomUUID(), name, isSub: false,
        returnRound: null, joinedAt: new Date().toISOString(),
      }],
    }));
    setToast(name + " adicionado à lista.");
  };
  const undoLastDraw = () => {
    const last = data.winners[data.winners.length - 1];
    if (!last) return;
    if (!window.confirm("Desfazer o último sorteio e retirar o prêmio do acumulado?")) return;
    const previousWinnerForSamePerson = [...data.winners]
      .slice(0, -1)
      .reverse()
      .find((winner) => winner.participantId === last.participantId);
    const previousReturnRound = previousWinnerForSamePerson?.returnRound ?? null;
    setData((previous) => ({
      ...previous,
      winners: previous.winners.slice(0, -1),
      participants: previous.participants.map((person) =>
        person.id === last.participantId ? { ...person, returnRound: previousReturnRound } : person,
      ),
      nextRoundNumber: last.roundNumber,
    }));
    setExcludedThisRound([]);
    setToast("Último sorteio desfeito.");
  };

  const participantRow = (person: Participant) => {
    const isOnPause = blocked(person, round);
    return (
      <div className="participant-row" key={person.id}>
        <span className="avatar">{person.name.charAt(0).toUpperCase()}</span>
        <div className="person-info">
          <div className="person-name">
            <strong>{person.name}</strong>
            {person.isSub && <span className="sub-badge"><Crown size={11} /> SUB</span>}
          </div>
          <small className={isOnPause ? "pause-text" : ""}>
            {isOnPause
              ? "Retorna no sorteio #" + String(person.returnRound).padStart(2, "0")
              : person.twitchUserId ? "Inscrito pelo chat" : "Aguardando identificação no chat"}
          </small>
        </div>
        <button className="remove-button" type="button" title={"Remover " + person.name} aria-label={"Remover " + person.name} onClick={() => removePerson(person.id)}>
          <X size={15} />
        </button>
      </div>
    );
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" type="button" onClick={() => setView("draw")}>
          <span className="brand-icon"><Dices size={21} /></span>
          <span><strong>PIW SORTEIOS</strong><small>POKE IDLE WORLD</small></span>
        </button>
        <nav className="main-nav">
          <button className={view === "draw" ? "nav-link active" : "nav-link"} onClick={() => setView("draw")} type="button"><Dices size={15} /> Sorteio</button>
          <button className={view === "history" ? "nav-link active" : "nav-link"} onClick={() => setView("history")} type="button"><History size={15} /> Histórico</button>
          <button className={view === "games" ? "nav-link active" : "nav-link"} onClick={() => setView("games")} type="button"><Swords size={15} /> Jogos</button>
        </nav>

      </header>

      {view === "draw" ? (
        <main className="page">
          <section className="page-heading">
            <div>
              <span className="eyebrow">PAINEL DO ORGANIZADOR</span>
              <h1>Sorteio ao vivo</h1>
              <p>Configure o prêmio, confira os participantes e sorteie.</p>
            </div>
            <div className="round-pill">SORTEIO <strong>#{String(round).padStart(2, "0")}</strong></div>
          </section>

          <section className={"panel test-mode-panel" + (testMode ? " is-active" : "")}>
            <div className="test-mode-main">
              <div>
                <span className="eyebrow">FERRAMENTAS DE TESTE</span>
                <h2>Players de teste</h2>
                <p>Use participantes fictícios na roleta, na Batalha Elemental e na Corrida, sem precisar conectar a Twitch.</p>
              </div>
              <label className="test-mode-toggle">
                <input type="checkbox" checked={testMode} onChange={(event) => setTestMode(event.target.checked)} />
                <span className="test-mode-switch" />
                <strong>Adicionar players de teste</strong>
              </label>
            </div>
            <div className="test-mode-count">
              <label htmlFor="test-player-count">Quantidade de players</label>
              <input
                id="test-player-count"
                type="number"
                min="2"
                max="200"
                step="1"
                value={testPlayerCount}
                onChange={(event) => setTestPlayerCount(event.target.value)}
              />
              {testMode && testCountValid && <strong>{testParticipants.length} players ativos</strong>}
            </div>
            {!testCountValid && <small className="test-mode-warning">Informe um número inteiro entre 2 e 200.</small>}
            {testMode && <small className="test-mode-notice">Modo teste ligado: os players fictícios também podem ganhar a roleta, mas resultados de teste não são registrados.</small>}
          </section>

          <section className="content-grid">
            <div className="panel settings-panel">
              <div className="panel-title"><div><span className="eyebrow">NOVO SORTEIO</span><h2>Prêmio e regras</h2></div></div>

              <div className="field">
                <label htmlFor="prize-type">Prêmio</label>
                <select id="prize-type" value={data.settings.prizeType} onChange={(event) => updateSettings({ prizeType: event.target.value as PrizeType })}>
                  <option value="KK">KK — Dinheiro do jogo</option>
                  <option value="DD">DD — Diamantes</option>
                  <option value="POKEMON">Pokémon</option>
                  <option value="ITEM">Outro item</option>
                </select>
              </div>
              {(data.settings.prizeType === "KK" || data.settings.prizeType === "DD") ? (
                <div className="field">
                  <label htmlFor="amount">Quantidade</label>
                  <div className="amount-input"><input id="amount" type="number" min="0.01" step="0.01" value={data.settings.amount} onChange={(event) => updateSettings({ amount: event.target.value })} /><b>{data.settings.prizeType}</b></div>
                </div>
              ) : (
                <div className="field">
                  <label htmlFor="description">{data.settings.prizeType === "POKEMON" ? "Nome do Pokémon" : "Nome do item"}</label>
                  <input id="description" value={data.settings.description} onChange={(event) => updateSettings({ description: event.target.value })} placeholder={data.settings.prizeType === "POKEMON" ? "Ex.: Gengar" : "Ex.: Papel"} />
                </div>
              )}

              <div className="field">
                <div className="field-label"><label htmlFor="multiplier">Chance dos SUBs</label><strong>x{data.settings.subMultiplier}</strong></div>
                <input className="range" id="multiplier" type="range" min="1" max="10" value={data.settings.subMultiplier} onChange={(event) => updateSettings({ subMultiplier: Number(event.target.value) })} />
                <div className="range-caption"><span>Normal: 1 chance</span><span>SUB: x{data.settings.subMultiplier} chances</span></div>
                <small className="help-text">SUB x{data.settings.subMultiplier} significa {data.settings.subMultiplier} chances no sorteio; cada participante normal tem 1.</small>
              </div>

              <label className="toggle-row">
                <span><strong>Somente SUBs</strong><small>Excluir participantes normais deste sorteio.</small></span>
                <input type="checkbox" checked={data.settings.subsOnly} onChange={(event) => updateSettings({ subsOnly: event.target.checked })} />
                <i />
              </label>

            <label className="toggle-row">
                <span><strong>Aceitar qualquer mensagem no chat</strong><small>Qualquer mensagem não vazia inscreve a pessoa, sem precisar da palavra-chave.</small></span>
                <input type="checkbox" checked={data.settings.anyMessageJoins} onChange={(event) => updateSettings({ anyMessageJoins: event.target.checked })} />
                <i />
              </label>

              <div className="field">
                <label htmlFor="spin-duration">Tempo da roleta</label>
                <select id="spin-duration" value={data.settings.spinDurationOption} onChange={(event) => updateSettings({ spinDurationOption: event.target.value })}>
                  {[10, 20, 30, 40, 50, 60].map((seconds) => <option key={seconds} value={String(seconds)}>{seconds} segundos</option>)}
                  <option value="manual">Personalizado</option>
                </select>
                {data.settings.spinDurationOption === "manual" && (
                  <div className="duration-custom">
                    <input
                      type="number"
                      min="1"
                      max="3600"
                      step="1"
                      aria-label="Tempo personalizado em segundos"
                      value={data.settings.manualSpinDuration}
                      onChange={(event) => updateSettings({ manualSpinDuration: event.target.value })}
                    />
                    <span>segundos</span>
                  </div>
                )}
                <small className="help-text">Começa rápida e desacelera bastante perto do resultado. O sorteio termina exatamente no tempo escolhido.</small>
              </div>

              <div className="field">
                <label htmlFor="cooldown">Bloqueio após ganhar</label>
                <select id="cooldown" value={data.settings.cooldownRounds} onChange={(event) => updateSettings({ cooldownRounds: Number(event.target.value) })}>
                  {Array.from({ length: 11 }, (_, index) => <option key={index} value={index}>{index === 0 ? "Não bloquear" : index + (index === 1 ? " sorteio" : " sorteios")}</option>)}
                </select>
                <small className="help-text">3 sorteios de bloqueio: volta no #05 se ganhar no #01.</small>
              </div>

              <div className="prize-preview"><span>Prêmio deste sorteio</span><strong>{formatPrize(data.settings.prizeType, data.settings.amount, data.settings.description)}</strong></div>
              {!twitchConnected && !testMode && <small className="help-text draw-connect-hint">Conecte o chat da Twitch ou ative os players de teste.</small>}
              {testMode && <small className="help-text draw-connect-hint">{testParticipants.length} players fictícios disponíveis para sorteios de teste.</small>}
              <button className="draw-button" type="button" onClick={() => startDraw()} disabled={drawEligible.length === 0 || (!twitchConnected && testParticipants.length === 0) || stage === "drawing" || stage === "waiting"}>
                <Dices size={18} /> Sortear ganhador <ChevronRight size={17} />
              </button>
              <button className="undo-button" type="button" onClick={undoLastDraw} disabled={!data.winners.length}><History size={14} /> Desfazer último sorteio</button>
            </div>

            <div className="panel participants-panel">
                <div className="panel-title participant-title">
                  <div><span className="eyebrow">LISTA DE INSCRITOS</span><h2>Participantes <span className="count">{data.participants.length - blockedPeople.length}</span></h2></div>
                  <button className="add-button" type="button" onClick={addPerson}><Plus size={15} /> Adicionar</button>
                </div>
                <div className="list-tools">
                  <div className="search-field"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar participante..." /></div>
                  <button className={showBlocked ? "filter-button active" : "filter-button"} type="button" onClick={() => setShowBlocked((value) => !value)}>
                    {showBlocked ? "Em pausa" : "Ativos"}
                  </button>
                </div>
                <div className="participant-list">
                  {filteredPeople.length ? filteredPeople.map(participantRow) : (
                    <div className="empty-state"><Users size={25} /><strong>Nenhum participante</strong><small>Adicione alguém ou conecte o chat da Twitch.</small></div>
                  )}
                </div>
                <div className="list-footer"><span>{filteredPeople.length} de {showBlocked ? blockedPeople.length : data.participants.length - blockedPeople.length} participantes</span><button type="button" onClick={clearParticipants}><Trash2 size={13} /> Limpar lista</button></div>
              </div>

              <div className="panel blocked-panel">
                <div className="panel-title"><div><span className="eyebrow">GANHADORES EM PAUSA</span><h2>Retorno automático <span className="count amber">{blockedPeople.length}</span></h2></div></div>
                {blockedPeople.length ? blockedPeople.map((person) => (
                  <div className="blocked-row" key={person.id}>
                    <span className="avatar muted">{person.name.charAt(0)}</span>
                    <div className="person-info"><div className="person-name"><strong>{person.name}</strong>{person.isSub && <span className="sub-badge"><Crown size={11} /> SUB</span>}</div><small className="pause-text">Volta no sorteio #{String(person.returnRound).padStart(2, "0")}</small></div>
                    <button className="release-button" type="button" onClick={() => releasePerson(person.id)}><Check size={13} /> Liberar</button>
                  </div>
                )) : <p className="empty-inline"><Check size={15} /> Ninguém está bloqueado.</p>}
            </div>
          </section>

          <section className="panel twitch-panel">
            <div className="panel-title">
              <div><span className="eyebrow">ENTRADA AUTOMÁTICA</span><h2>Conexão com o chat da Twitch</h2></div>
              <span className={twitchConnected ? "twitch-status connected" : "twitch-status"}>{twitchStatus}</span>
            </div>
            <div className="twitch-grid">
              <div className="field">
                <label htmlFor="twitch-chat-url">Link do chat da Twitch</label>
                <input
                  id="twitch-chat-url"
                  value={data.settings.twitchChatUrl}
                  onChange={(event) => updateSettings({ twitchChatUrl: event.target.value })}
                  placeholder="https://www.twitch.tv/popout/seucanal/chat"
                />
                <small className="help-text">Cole o link popout do canal. O nome do canal será identificado automaticamente.</small>
                {data.settings.twitchChatUrl && extractTwitchChannel(data.settings.twitchChatUrl) && (
                  <a className="chat-open-link" href={data.settings.twitchChatUrl} target="_blank" rel="noreferrer">Abrir chat em outra aba</a>
                )}
              </div>
              <div className="field">
                <label htmlFor="entry-keyword">Palavra-chave para entrar</label>
                <input
                  id="entry-keyword"
                  value={data.settings.keyword}
                  disabled={data.settings.anyMessageJoins}
                  onChange={(event) => updateSettings({ keyword: event.target.value })}
                  placeholder="!sorteio"
                />
                <small className="help-text">A mensagem precisa ser igual à palavra-chave, sem diferenciar maiúsculas de minúsculas.</small>
              </div>
            </div>

            <div className="twitch-actions">
              <div>
                <strong>{twitchLogin ? "Conta autorizada: " + twitchLogin : "Autorização necessária"}</strong>
                <small>Conecte com sua própria conta Twitch, que precisa conseguir entrar no chat do canal. O PIW Sorteios apenas lê mensagens e não envia nada ao chat.</small>
              </div>
              <div className="twitch-buttons">
                <button className="draw-button twitch-connect-button" type="button" onClick={twitchConnected ? disconnectTwitch : handleTwitchConnection}>
                  {twitchConnected ? "Desconectar Twitch" : accessToken.current && twitchUserId ? "Reconectar chat" : "Conectar com Twitch"}
                </button>
              </div>
            </div>
          </section>

          {(totals.kk > 0 || totals.dd > 0 || totals.pokemon > 0 || totals.items > 0) && (
            <section className="totals-strip">
              {totals.kk > 0 && <div><Wallet size={16} /><span>KK distribuídos</span><strong>{formatNumber(totals.kk)} KK</strong></div>}
              {totals.dd > 0 && <div><span className="diamond">◆</span><span>DD distribuídos</span><strong>{formatNumber(totals.dd)} DD</strong></div>}
              {totals.pokemon > 0 && <div><Star size={16} /><span>Pokémon</span><strong>{totals.pokemon}</strong></div>}
              {totals.items > 0 && <div><Gift size={16} /><span>Outros itens</span><strong>{totals.items}</strong></div>}
            </section>
          )}
        </main>
      ) : view === "history" ? (
        <main className="page history-page">
          <section className="page-heading">
            <div><span className="eyebrow">RESULTADOS SALVOS</span><h1>Histórico</h1><p>Consulte os sorteios por dia ou veja o acumulado geral.</p></div>
          </section>
          {(totals.kk > 0 || totals.dd > 0 || totals.pokemon > 0 || totals.items > 0) && (
            <section className="history-totals">
              {totals.kk > 0 && <div><span>KK distribuídos</span><strong>{formatNumber(totals.kk)} KK</strong></div>}
              {totals.dd > 0 && <div><span>DD distribuídos</span><strong>{formatNumber(totals.dd)} DD</strong></div>}
              {totals.pokemon > 0 && <div><span>Pokémon</span><strong>{totals.pokemon}</strong></div>}
              {totals.items > 0 && <div><span>Outros itens</span><strong>{totals.items}</strong></div>}
            </section>
          )}
          <section className="panel history-panel">
            <div className="history-head">
              <div className="segmented">
                <button className={historyMode === "day" ? "selected" : ""} onClick={() => setHistoryMode("day")} type="button">Por dia</button>
                <button className={historyMode === "all" ? "selected" : ""} onClick={() => setHistoryMode("all")} type="button">Geral</button>
              </div>
              {historyMode === "day" && <input aria-label="Data do histórico" type="date" value={historyDate} onChange={(event) => setHistoryDate(event.target.value)} />}
            </div>
            <div className="table-wrap">
              <table><thead><tr><th>SORTEIO</th><th>GANHADOR</th><th>PRÊMIO</th><th>DATA</th><th>BLOQUEIO</th></tr></thead>
                <tbody>{dailyWinners.map((winner) => (
                  <tr key={winner.id}>
                    <td>#{String(winner.roundNumber).padStart(2, "0")}</td>
                    <td><div className="table-person"><strong>{winner.participantName}</strong>{winner.isSub && <span className="sub-badge"><Crown size={10} /> SUB</span>}</div></td>
                    <td className="prize-cell">{winner.prizeLabel}<small>{typeLabel(winner.prizeType)}</small></td>
                    <td>{formatDate(winner.createdAt)}</td>
                    <td>{winner.cooldownRounds ? winner.cooldownRounds + " sorteios" : "Nenhum"}</td>
                  </tr>
                ))}</tbody>
              </table>
              {!dailyWinners.length && <div className="empty-state"><CalendarDays size={25} /><strong>Nenhum sorteio nesta data</strong></div>}
            </div>
          </section>
          <section className="panel ranking-panel">
            <div className="panel-title"><div><span className="eyebrow">ACUMULADO GERAL</span><h2>Ganhadores</h2></div><Award size={19} /></div>
            {leaderboard.length ? leaderboard.map((player, index) => (
              <div className="ranking-row" key={player.id}>
                <span className="rank-number">{String(index + 1).padStart(2, "0")}</span>
                <div className="person-info"><strong>{player.name}</strong><small>{player.wins} {player.wins === 1 ? "vitória" : "vitórias"}</small></div>
                <div className="ranking-prizes">
                  {player.kk > 0 && <span>{formatNumber(player.kk)} KK</span>}
                  {player.dd > 0 && <span>{formatNumber(player.dd)} DD</span>}
                  {player.pokemon > 0 && <span>{player.pokemon} Pokémon</span>}
                  {player.items > 0 && <span>{player.items} itens</span>}
                </div>
              </div>
            )) : <p className="empty-inline">Ainda não há ganhadores.</p>}
          </section>
        </main>
      ) : null}

      <main className="page games-page" hidden={view !== "games"} aria-hidden={view !== "games"}>
        <section className="panel games-switcher">
          <button className={selectedGame === "battle" ? "games-switch-button active" : "games-switch-button"} type="button" onClick={() => setSelectedGame("battle")}>
            <Swords size={16} /> Batalha Elemental
          </button>
          <button className={selectedGame === "racing" ? "games-switch-button active" : "games-switch-button"} type="button" onClick={() => setSelectedGame("racing")}>
            <Flag size={16} /> PIW Grand Prix
          </button>
          {testMode && <span className="games-test-pill">{testParticipants.length} players de teste ativos</span>}
        </section>
        {selectedGame === "battle"
          ? <ElementalBattleGame participants={gameParticipants} chatConnected={gameConnected} testMode={testMode} />
          : <RacingGame participants={gameParticipants} chatConnected={gameConnected} />}
      </main>

      {stage !== "idle" && (
        <div className="modal-backdrop">
          <section className={stage === "drawing" ? "result-modal spinning" : "result-modal"} role="dialog" aria-modal="true" aria-labelledby="result-title">
            <button className="modal-close" type="button" onClick={cancelCurrentDraw} aria-label="Fechar"><X size={18} /></button>
            {stage === "drawing" ? (
              <>
                <div className="modal-icon spin-icon"><Dices size={26} /></div>
                <span className="eyebrow">SORTEIO EM ANDAMENTO</span>
                <h2 id="result-title">Quem será o ganhador?</h2>
                <div className="rolling-name">{rollingName}</div>
                <div className="rolling-caption">Boa sorte a todos!</div>
              </>
            ) : stage === "waiting" && candidate ? (
              <>
                <div className="winner-crown"><Trophy size={28} /></div>
                <span className="eyebrow">TEMOS UM GANHADOR</span>
                <h2 id="result-title">Parabéns!</h2>
                <div className="winner-name">{candidate.participantName}</div>
                {candidate.isSub && <span className="sub-badge big"><Crown size={12} /> SUB</span>}
                <div className="winner-prize-box"><small>PRÊMIO DO SORTEIO #{String(candidate.roundNumber).padStart(2, "0")}</small><strong>{candidate.prizeLabel}</strong></div>
                {candidate.isTest ? (
                  <>
                    <div className="countdown"><Users size={17} /><strong>TESTE</strong><span>vencedor fictício</span></div>
                    <p className="modal-note">Este é um resultado simulado. Clique abaixo para encerrar o teste; nenhum prêmio, bloqueio ou registro será salvo no histórico.</p>
                    <button className="confirm-button" type="button" onClick={confirmWinner}>Encerrar teste</button>
                  </>
                ) : (
                  <>
                    <div className="countdown"><Clock3 size={17} /><strong>{secondsLeft}s</strong><span>para responder no chat</span></div>
                    <p className="modal-note">O ganhador precisa enviar uma mensagem no chat conectado em até 20 segundos. A confirmação será feita automaticamente pelo ID da conta Twitch.</p>
                  </>
                )}
              </>
            ) : (
              <>
                <div className="expired-icon"><Clock3 size={27} /></div>
                <span className="eyebrow">PRAZO ENCERRADO</span>
                <h2 id="result-title">Sem resposta</h2>
                <div className="winner-name expired-name">{candidate?.participantName}</div>
                <p className="modal-note">O participante foi retirado deste sorteio. Nenhum prêmio foi registrado e ele não recebe bloqueio temporário.</p>
                <button className="confirm-button" type="button" onClick={drawAgain}><Dices size={17} /> Sortear outra pessoa</button>
                <button className="miss-button" type="button" onClick={cancelCurrentDraw}>Encerrar sem ganhador</button>
              </>
            )}
          </section>
        </div>
      )}

      {toast && <div className="toast" role="status"><Check size={16} /> {toast}<button type="button" onClick={() => setToast("")}><X size={14} /></button></div>}
      <footer className="app-footer"><span>PIW SORTEIOS · VERSÃO 0.4.0</span><span>Dados salvos neste navegador</span></footer>
    </div>
  );
}

