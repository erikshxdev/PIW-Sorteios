import { useEffect, useRef, useState } from "react";
import { Flag, Pause, Play, RotateCcw, Trophy, Users } from "lucide-react";
import "./RacingGame.css";

interface RaceParticipant {
  id: string;
  name: string;
}

interface Props {
  participants: RaceParticipant[];
  chatConnected: boolean;
}

type RaceStatus = "countdown" | "running" | "paused" | "finished";
type RaceEvent = "oil" | "barrier" | "offtrack" | "flip" | "explosion" | "banana";

interface Racer {
  id: string;
  name: string;
  number: number;
  color: string;
  lane: number;
  skill: number;
  phase: number;
  finalPosition: number;
  progress: number;
  penalty: number;
  event: RaceEvent | null;
  eventStart: number;
  eventUntil: number;
}

interface RaceRun {
  status: RaceStatus;
  racers: Racer[];
  winnerId: string;
  durationMs: number;
  elapsedMs: number;
  countdownMs: number;
  nextEventAt: number;
  eventText: string;
  eventUntil: number;
  eventLog: string[];
}

const WIDTH = 1200;
const HEIGHT = 680;
const CENTER_X = 600;
const CENTER_Y = 345;
const RADIUS_X = 445;
const RADIUS_Y = 225;
const COLORS = [
  "#e85a4f", "#27a6df", "#f3c34e", "#52c58b", "#a77bea",
  "#f08b45", "#e76cab", "#8fa3b8", "#d4e0e9", "#9dce54",
  "#56c5c4", "#d87cdb", "#ef8354", "#6d91ec", "#c4a36a",
  "#7bc4ef", "#e7a85e", "#8acb9a", "#dc6d57", "#b6a3ed",
];

const EVENT_COPY: Record<RaceEvent, string[]> = {
  oil: ["derrapou na poça de óleo!", "perdeu o controle na curva!", "fez um drift que não estava no plano!"],
  barrier: ["beijou a barreira de pneus!", "acertou os cones da curva!", "foi parar na proteção lateral!"],
  offtrack: ["saiu da pista e passeou na grama!", "cortou caminho... pelo lugar errado!", "foi conhecer a arquibancada de perto!"],
  flip: ["capotou e voltou como se nada tivesse acontecido!", "deu uma cambalhota digna de replay!", "aterrissou de cabeça para baixo!"],
  explosion: ["explodiu em uma nuvem de fumaça e confete!", "fez uma parada técnica com efeitos especiais!", "virou um desenho animado por dois segundos!"],
  banana: ["escorregou na casca de banana!", "perdeu a traseira na banana!", "descobriu que banana não é item de velocidade!"],
};

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function shuffle<T,>(items: T[]): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}

function smoothStep(value: number): number {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

function formatTime(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  return String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
}

function createRace(participants: RaceParticipant[], durationMinutes: number): RaceRun {
  const winner = participants[Math.floor(Math.random() * participants.length)];
  const finalOrder = [winner, ...shuffle(participants.filter((person) => person.id !== winner.id))];
  const finalPositions = new Map(finalOrder.map((person, index) => [person.id, index + 1]));
  const racers = participants.map((person, index): Racer => ({
    id: person.id,
    name: person.name,
    number: index + 1,
    color: COLORS[index % COLORS.length],
    lane: ((index % 5) - 2) * 15 + randomBetween(-3, 3),
    // The chosen winner starts with a modest pace. The last sprint is hidden until the end.
    skill: person.id === winner.id ? randomBetween(0.82, 0.94) : randomBetween(0.91, 1.15),
    phase: randomBetween(0, Math.PI * 2),
    finalPosition: finalPositions.get(person.id) ?? participants.length,
    progress: randomBetween(-0.018, 0.012) - Math.floor(index / 5) * 0.012,
    penalty: 0,
    event: null,
    eventStart: 0,
    eventUntil: 0,
  }));

  return {
    status: "countdown",
    racers,
    winnerId: winner.id,
    durationMs: durationMinutes * 60_000,
    elapsedMs: 0,
    countdownMs: 0,
    nextEventAt: randomBetween(5_000, 8_000),
    eventText: "",
    eventUntil: 0,
    eventLog: ["Os motores estão aquecendo. O grid está pronto!"],
  };
}

function trackPoint(progress: number, laneOffset = 0) {
  const angle = -Math.PI / 2 + (((progress % 1) + 1) % 1) * Math.PI * 2;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  let normalX = cosine / RADIUS_X;
  let normalY = sine / RADIUS_Y;
  const length = Math.hypot(normalX, normalY) || 1;
  normalX /= length;
  normalY /= length;
  return {
    x: CENTER_X + RADIUS_X * cosine + normalX * laneOffset,
    y: CENTER_Y + RADIUS_Y * sine + normalY * laneOffset,
    angle: Math.atan2(RADIUS_Y * cosine, -RADIUS_X * sine),
  };
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number) {
  const r = Math.min(radius, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawStadium(ctx: CanvasRenderingContext2D) {
  const grass = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  grass.addColorStop(0, "#39734d");
  grass.addColorStop(0.55, "#2d6243");
  grass.addColorStop(1, "#1d4935");
  ctx.fillStyle = grass;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  for (let row = 0; row < 18; row += 1) {
    for (let col = 0; col < 60; col += 1) {
      const x = 10 + col * 20;
      const y = 12 + row * 2.2;
      ctx.fillStyle = (row + col) % 3 === 0 ? "rgba(218,238,186,.10)" : "rgba(5,30,23,.07)";
      ctx.fillRect(x, y, 9, 1);
      ctx.fillRect(x, HEIGHT - y, 9, 1);
    }
  }

  roundedRect(ctx, 300, 12, 600, 55, 12);
  ctx.fillStyle = "#172a32";
  ctx.fill();
  ctx.strokeStyle = "#78918b";
  ctx.lineWidth = 2;
  ctx.stroke();
  roundedRect(ctx, 300, 613, 600, 55, 12);
  ctx.fillStyle = "#172a32";
  ctx.fill();
  ctx.stroke();

  const crowd = ["#e5b65c", "#e36b5f", "#79c4a3", "#80a6d8", "#d1b0df"];
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 50; col += 1) {
      const x = 319 + col * 11.4;
      ctx.fillStyle = crowd[(col * 3 + row) % crowd.length];
      [24 + row * 12, 624 + row * 12].forEach((y) => {
        ctx.beginPath();
        ctx.arc(x, y, 2.3, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }

  [[48, 90], [1152, 90], [48, 590], [1152, 590]].forEach(([x, y]) => {
    ctx.fillStyle = "#253b3b";
    ctx.fillRect(x - 5, y - 26, 10, 52);
    ctx.shadowColor = "rgba(255,239,174,.8)";
    ctx.shadowBlur = 15;
    ctx.fillStyle = "#f4e6a5";
    ctx.beginPath();
    ctx.arc(x, y - 29, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  });
}

function drawTrack(ctx: CanvasRenderingContext2D, now: number) {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(CENTER_X + 4, CENTER_Y + 7, RADIUS_X, RADIUS_Y, 0, 0, Math.PI * 2);
  ctx.lineWidth = 154;
  ctx.strokeStyle = "rgba(5,14,18,.40)";
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(CENTER_X, CENTER_Y, RADIUS_X, RADIUS_Y, 0, 0, Math.PI * 2);
  ctx.lineWidth = 146;
  ctx.strokeStyle = "#aeb8b1";
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(CENTER_X, CENTER_Y, RADIUS_X, RADIUS_Y, 0, 0, Math.PI * 2);
  ctx.lineWidth = 136;
  ctx.strokeStyle = "#303b45";
  ctx.stroke();

  for (let index = 0; index < 72; index += 1) {
    const point = trackPoint(index / 72, 75);
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.rotate(point.angle);
    ctx.fillStyle = index % 2 === 0 ? "#f5eee0" : "#d95a4e";
    roundedRect(ctx, -13, -4, 26, 8, 2);
    ctx.fill();
    ctx.restore();
  }

  [-44, 0, 44].forEach((offset) => {
    ctx.beginPath();
    ctx.ellipse(
      CENTER_X + offset * 0.14,
      CENTER_Y + offset * 0.14,
      RADIUS_X + offset,
      RADIUS_Y + offset * 0.72,
      0, 0, Math.PI * 2,
    );
    ctx.lineWidth = offset === 0 ? 2.4 : 1.4;
    ctx.strokeStyle = offset === 0 ? "rgba(255,255,255,.50)" : "rgba(230,237,234,.22)";
    ctx.setLineDash(offset === 0 ? [22, 18] : [12, 22]);
    ctx.lineDashOffset = -now * 0.024;
    ctx.stroke();
  });
  ctx.setLineDash([]);

  const infield = ctx.createRadialGradient(600, 315, 30, 600, 345, 286);
  infield.addColorStop(0, "#427c51");
  infield.addColorStop(1, "#28583d");
  ctx.beginPath();
  ctx.ellipse(CENTER_X, CENTER_Y, RADIUS_X - 70, RADIUS_Y - 70, 0, 0, Math.PI * 2);
  ctx.fillStyle = infield;
  ctx.fill();
  ctx.strokeStyle = "rgba(220,239,202,.16)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(600, 345, 276, 87, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(600, 345, 240, 68, 0, 0, Math.PI * 2);
  ctx.stroke();

  roundedRect(ctx, 468, 302, 264, 84, 16);
  ctx.fillStyle = "rgba(15,39,31,.68)";
  ctx.fill();
  ctx.strokeStyle = "rgba(221,239,202,.34)";
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#f1dfad";
  ctx.font = "900 23px Inter, system-ui, sans-serif";
  ctx.fillText("PIW GRAND PRIX", 600, 337);
  ctx.fillStyle = "rgba(237,246,220,.75)";
  ctx.font = "800 9px Inter, system-ui, sans-serif";
  ctx.fillText("RACE • DODGE • WIN", 600, 358);

  // The checkered strip crosses the full width of the asphalt.
  for (let row = 0; row < 18; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      ctx.fillStyle = (row + col) % 2 === 0 ? "#f6f5e9" : "#17232a";
      ctx.fillRect(590 + col * 7, 113 + row * 8, 7, 8);
    }
  }
  ctx.fillStyle = "#f5e2a5";
  ctx.font = "900 9px Inter, system-ui, sans-serif";
  ctx.fillText("START / FINISH", 600, 101);

  const glow = 0.55 + Math.sin(now / 480) * 0.18;
  ctx.shadowColor = "rgba(255,220,137,.7)";
  ctx.shadowBlur = 12;
  [[125, 345], [1075, 345], [600, 22], [600, 660]].forEach(([x, y], index) => {
    ctx.fillStyle = index % 2 === 0 ? "rgba(255,219,137," + glow + ")" : "rgba(130,220,190," + glow + ")";
    ctx.beginPath();
    ctx.arc(x, y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.shadowBlur = 0;
  ctx.restore();
}

function drawCone(ctx: CanvasRenderingContext2D, x: number, y: number, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = "rgba(0,0,0,.28)";
  ctx.beginPath();
  ctx.ellipse(2, 7, 10, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f07d35";
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(8, 8);
  ctx.lineTo(-8, 8);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#ffe2b2";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#fff3d6";
  ctx.fillRect(-5, 1, 10, 3);
  ctx.restore();
}

function drawOil(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.25);
  ctx.fillStyle = "rgba(8,13,20,.76)";
  ctx.beginPath();
  ctx.ellipse(0, 0, 22, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(120,180,202,.55)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "rgba(117,187,201,.55)";
  ctx.beginPath();
  ctx.ellipse(-5, -2, 7, 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTires(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.save();
  [-12, 0, 12].forEach((offset, index) => {
    ctx.fillStyle = "#11191e";
    ctx.beginPath();
    ctx.arc(x + offset, y + (index % 2 ? -3 : 3), 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#6e7980";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#3a454c";
    ctx.beginPath();
    ctx.arc(x + offset, y + (index % 2 ? -3 : 3), 3, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

function drawObstacles(ctx: CanvasRenderingContext2D, now: number) {
  const coneA = trackPoint(0.14, -46);
  const oil = trackPoint(0.34, 42);
  const tires = trackPoint(0.63, -44);
  const coneB = trackPoint(0.83, 42);
  drawCone(ctx, coneA.x, coneA.y, 0.9);
  drawOil(ctx, oil.x, oil.y);
  drawTires(ctx, tires.x, tires.y);
  drawCone(ctx, coneB.x, coneB.y, 0.75);
  const banana = trackPoint(0.49, 49);
  ctx.save();
  ctx.translate(banana.x, banana.y);
  ctx.rotate(Math.sin(now / 240) * 0.12);
  ctx.font = "20px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("🍌", 0, 7);
  ctx.restore();
}

function drawExplosion(ctx: CanvasRenderingContext2D, x: number, y: number, progress: number) {
  ctx.save();
  const radius = 16 + progress * 38;
  const alpha = Math.max(0, 1 - progress);
  const gradient = ctx.createRadialGradient(x, y, 2, x, y, radius);
  gradient.addColorStop(0, "rgba(255,250,199," + alpha + ")");
  gradient.addColorStop(0.34, "rgba(255,159,67," + alpha + ")");
  gradient.addColorStop(1, "rgba(226,76,52,0)");
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(39,47,51," + (alpha * 0.72) + ")";
  [-19, 0, 19].forEach((offset, index) => {
    ctx.beginPath();
    ctx.arc(x + offset * progress, y - progress * (18 + index * 5), 11 + progress * 6, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.fillStyle = "rgba(255,245,215," + alpha + ")";
  ctx.font = "900 17px Inter, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("POW!", x, y - radius - 3);
  ctx.restore();
}

function drawCar(
  ctx: CanvasRenderingContext2D,
  racer: Racer,
  now: number,
  elapsed: number,
  rank: number,
  showLabel: boolean,
) {
  const activeEvent = racer.event !== null && elapsed < racer.eventUntil;
  const eventProgress = racer.event
    ? Math.max(0, Math.min(1, (elapsed - racer.eventStart) / Math.max(1, racer.eventUntil - racer.eventStart)))
    : 1;
  const laneOffset = racer.lane +
    (racer.event === "offtrack" && activeEvent ? 75 * Math.sin(eventProgress * Math.PI) : 0) +
    (racer.event === "barrier" && activeEvent ? 18 : 0);
  const point = trackPoint(racer.progress, laneOffset);

  if (racer.event === "explosion" && activeEvent && eventProgress < 0.55) {
    drawExplosion(ctx, point.x, point.y, eventProgress / 0.55);
    return;
  }

  ctx.save();
  ctx.translate(point.x, point.y);
  let rotation = point.angle;
  if (racer.event === "flip" && activeEvent) {
    rotation += Math.sin(now / 65) * 1.3 + eventProgress * Math.PI * 2;
  } else if ((racer.event === "oil" || racer.event === "banana") && activeEvent) {
    rotation += Math.sin(now / 58) * 0.58;
  }
  ctx.rotate(rotation);

  // Tire smoke and a short skid mark.
  if ((racer.event === "oil" || racer.event === "banana") && activeEvent) {
    ctx.fillStyle = "rgba(231,241,236,.22)";
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(-18 - i * 8, 0, 5 + i * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Kart tires.
  ctx.fillStyle = "#10171d";
  [[-8, -10], [8, -10], [-8, 10], [8, 10]].forEach(([x, y]) => {
    roundedRect(ctx, x - 4, y - 3, 8, 6, 2);
    ctx.fill();
    ctx.strokeStyle = "#68747c";
    ctx.lineWidth = 1;
    ctx.stroke();
  });

  // Spoiler and chassis.
  roundedRect(ctx, -14, -8, 5, 16, 2);
  ctx.fillStyle = "#202a31";
  ctx.fill();
  roundedRect(ctx, -13, -7, 27, 14, 4);
  ctx.fillStyle = racer.color;
  ctx.fill();
  ctx.strokeStyle = "rgba(10,18,24,.9)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Nose, cockpit and driver helmet.
  ctx.beginPath();
  ctx.moveTo(14, -5);
  ctx.lineTo(19, -2);
  ctx.lineTo(19, 2);
  ctx.lineTo(14, 5);
  ctx.closePath();
  ctx.fillStyle = racer.color;
  ctx.fill();
  roundedRect(ctx, 0, -5, 8, 10, 3);
  ctx.fillStyle = "#cce5ee";
  ctx.fill();
  ctx.strokeStyle = "rgba(9,22,30,.65)";
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-5, 0, 4.2, 0, Math.PI * 2);
  ctx.fillStyle = "#f0d0a0";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-5, -1, 4, Math.PI, Math.PI * 2);
  ctx.fillStyle = "#27384a";
  ctx.fill();

  // Racing stripe and number.
  ctx.fillStyle = "rgba(255,255,255,.8)";
  ctx.fillRect(-1, -1, 12, 2);
  ctx.fillStyle = "#101820";
  ctx.font = "900 6px Inter, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(String(racer.number), 4, 2.1);

  if (racer.event === "barrier" && activeEvent && eventProgress < 0.4) {
    ctx.strokeStyle = "#ffe17b";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(16, -13);
    ctx.lineTo(23, -19);
    ctx.moveTo(20, -8);
    ctx.lineTo(29, -10);
    ctx.stroke();
  }
  if (racer.event === "flip" && activeEvent && eventProgress > 0.6) {
    ctx.fillStyle = "rgba(255,255,255,.9)";
    ctx.font = "900 10px Inter, system-ui, sans-serif";
    ctx.fillText("!", 0, -17);
  }
  ctx.restore();

  if (showLabel) {
    ctx.save();
    ctx.font = "800 10px Inter, system-ui, sans-serif";
    const label = racer.name.length > 20 ? racer.name.slice(0, 18) + "…" : racer.name;
    const labelWidth = Math.min(150, ctx.measureText(label).width + 27);
    const labelX = Math.max(8, Math.min(WIDTH - labelWidth - 8, point.x - labelWidth / 2));
    const labelY = Math.max(8, point.y - 28);
    roundedRect(ctx, labelX, labelY, labelWidth, 19, 6);
    ctx.fillStyle = "rgba(10,18,25,.88)";
    ctx.fill();
    ctx.fillStyle = racer.color;
    ctx.beginPath();
    ctx.arc(labelX + 9, labelY + 9.5, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f5f7f8";
    ctx.textAlign = "left";
    ctx.fillText(label, labelX + 17, labelY + 13);
    ctx.restore();
  }
  void rank;
}

function drawScene(ctx: CanvasRenderingContext2D, race: RaceRun | null, now: number) {
  drawStadium(ctx);
  drawTrack(ctx, now);
  drawObstacles(ctx, now);

  if (!race) {
    ctx.save();
    ctx.fillStyle = "rgba(8,18,23,.62)";
    roundedRect(ctx, 420, 275, 360, 125, 18);
    ctx.fill();
    ctx.fillStyle = "#f3dfaf";
    ctx.textAlign = "center";
    ctx.font = "900 24px Inter, system-ui, sans-serif";
    ctx.fillText("PIW GRAND PRIX", 600, 326);
    ctx.fillStyle = "#d0dfd7";
    ctx.font = "700 13px Inter, system-ui, sans-serif";
    ctx.fillText("A pista está pronta para a largada", 600, 354);
    ctx.restore();
    return;
  }

  const ranking = [...race.racers].sort((a, b) => b.progress - a.progress);
  const rankById = new Map(ranking.map((racer, index) => [racer.id, index + 1]));
  const labelLimit = race.racers.length <= 12 ? race.racers.length : 7;
  const drawOrder = [...race.racers].sort((a, b) => a.progress - b.progress);
  drawOrder.forEach((racer) => {
    const rank = rankById.get(racer.id) ?? race.racers.length;
    drawCar(ctx, racer, now, race.elapsedMs, rank, rank <= labelLimit);
  });

  if (race.status === "countdown") {
    const count = Math.max(1, 3 - Math.floor(race.countdownMs / 1000));
    ctx.save();
    ctx.fillStyle = "rgba(8,15,20,.68)";
    ctx.beginPath();
    ctx.arc(600, 340, 70, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#f6d98e";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = "#fff5d8";
    ctx.textAlign = "center";
    ctx.font = "900 58px Inter, system-ui, sans-serif";
    ctx.fillText(String(count), 600, 360);
    ctx.restore();
  }

  if (race.status === "finished") {
    ctx.save();
    ctx.fillStyle = "rgba(8,15,20,.66)";
    roundedRect(ctx, 405, 272, 390, 132, 18);
    ctx.fill();
    ctx.strokeStyle = "rgba(244,211,141,.8)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#f7d98e";
    ctx.font = "900 24px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("BANDEIRADA!", 600, 325);
    ctx.fillStyle = "#f4f6f4";
    ctx.font = "800 16px Inter, system-ui, sans-serif";
    const champion = race.racers.find((racer) => racer.id === race.winnerId);
    ctx.fillText(champion?.name ?? "Campeão", 600, 356);
    ctx.restore();
  }
}

export default function RacingGame({ participants, chatConnected }: Props) {
  const [durationMinutes, setDurationMinutes] = useState(1);
  const [race, setRace] = useState<RaceRun | null>(null);
  const [showRanking, setShowRanking] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const raceRef = useRef<RaceRun | null>(null);
  const lastTickRef = useRef(0);
  raceRef.current = race;

  const activeCount = participants.length;
  const winner = race?.racers.find((racer) => racer.id === race.winnerId) ?? null;
  const finalRanking = race
    ? [...race.racers].sort((a, b) => a.finalPosition - b.finalPosition)
    : [];
  const leader = race
    ? [...race.racers].sort((a, b) => b.progress - a.progress)[0]
    : null;

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(WIDTH * ratio);
      canvas.height = Math.round(HEIGHT * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);
    let frame = 0;
    const render = (now: number) => {
      drawScene(context, raceRef.current, now);
      frame = window.requestAnimationFrame(render);
    };
    frame = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, []);

  useEffect(() => {
    if (!race || (race.status !== "countdown" && race.status !== "running")) return;
    lastTickRef.current = Date.now();
    const timer = window.setInterval(() => {
      setRace((current) => {
        if (!current || (current.status !== "countdown" && current.status !== "running")) return current;
        const now = Date.now();
        const delta = Math.min(100, Math.max(0, now - lastTickRef.current));
        lastTickRef.current = now;

        if (current.status === "countdown") {
          const countdownMs = current.countdownMs + delta;
          return countdownMs >= 3000
            ? { ...current, status: "running", countdownMs: 3000, eventText: "VALENDO! Os motores rugem na largada!" }
            : { ...current, countdownMs };
        }

        const elapsedMs = Math.min(current.durationMs, current.elapsedMs + delta);
        const progress = elapsedMs / current.durationMs;
        let racers = current.racers.map((racer) => {
          const natural = 0.025 + progress * 2.78 * (0.92 + racer.skill * 0.12) +
            Math.sin(progress * 10 + racer.phase) * 0.038 +
            Math.sin(progress * 23 + racer.phase * 0.7) * 0.014;
          const finishOrderBias = ((current.racers.length - racer.finalPosition) / Math.max(1, current.racers.length - 1)) * 0.15;
          const sprint = racer.id === current.winnerId
            ? 0.65 * smoothStep((progress - 0.70) / 0.30)
            : finishOrderBias * smoothStep((progress - 0.78) / 0.22);
          return {
            ...racer,
            progress: Math.max(0, natural + sprint - racer.penalty),
            event: racer.eventUntil > elapsedMs ? racer.event : null,
          };
        });

        let nextEventAt = current.nextEventAt;
        let eventText = current.eventUntil > elapsedMs ? current.eventText : "";
        let eventUntil = current.eventUntil;
        let eventLog = current.eventLog;
        if (elapsedMs >= nextEventAt && racers.length > 1) {
          const standings = [...racers].sort((a, b) => b.progress - a.progress);
          const selected = Math.random() < 0.42
            ? standings[0]
            : Math.random() < 0.7
              ? standings[Math.floor(Math.random() * Math.min(5, standings.length))]
              : racers[Math.floor(Math.random() * racers.length)];
          const types: RaceEvent[] = ["oil", "barrier", "offtrack", "flip", "explosion", "banana"];
          const event = types[Math.floor(Math.random() * types.length)];
          const phrase = EVENT_COPY[event][Math.floor(Math.random() * EVENT_COPY[event].length)];
          const message = selected.name + " " + phrase;
          const penalty = event === "explosion" ? 0.19 : event === "offtrack" ? 0.14 : event === "flip" ? 0.12 : 0.075;
          racers = racers.map((racer) => racer.id === selected.id
            ? { ...racer, event, eventStart: elapsedMs, eventUntil: elapsedMs + randomBetween(1800, 3000), penalty: racer.penalty + penalty }
            : racer);
          eventText = message;
          eventUntil = elapsedMs + 4200;
          eventLog = [message, ...eventLog].slice(0, 4);
          nextEventAt = elapsedMs + randomBetween(5200, 8700);
        }

        // The preselected winner is deliberately allowed to trail for most of the race.
        // In the final stretch they make a visible comeback and are guaranteed to reach the line first.
        if (progress > 0.86) {
          const otherLeader = Math.max(0, ...racers
            .filter((racer) => racer.id !== current.winnerId)
            .map((racer) => racer.progress));
          const finalCatchup = 0.07 * smoothStep((progress - 0.86) / 0.14);
          racers = racers.map((racer) => racer.id === current.winnerId
            ? { ...racer, progress: Math.max(racer.progress, otherLeader + finalCatchup) }
            : racer);
        }

        if (elapsedMs >= current.durationMs) {
          const champion = racers.find((racer) => racer.id === current.winnerId);
          eventText = (champion?.name ?? "O vencedor") + " cruzou a linha de chegada em 1º lugar!";
          return {
            ...current,
            status: "finished",
            elapsedMs: current.durationMs,
            racers,
            eventText,
            eventUntil: current.durationMs + 5000,
            eventLog: [eventText, ...eventLog].slice(0, 4),
            nextEventAt,
          };
        }

        return { ...current, elapsedMs, racers, nextEventAt, eventText, eventUntil, eventLog };
      });
    }, 50);
    return () => window.clearInterval(timer);
  }, [race?.status]);

  const startRace = () => {
    if (!chatConnected || activeCount < 2) return;
    setShowRanking(false);
    setRace(createRace(participants, durationMinutes));
  };

  const togglePause = () => {
    setRace((current) => {
      if (!current) return current;
      if (current.status === "running") return { ...current, status: "paused" };
      if (current.status === "paused") return { ...current, status: "running" };
      return current;
    });
  };

  const resetRace = () => {
    setRace(null);
    setShowRanking(false);
  };

  const countdownNumber = race?.status === "countdown"
    ? Math.max(1, 3 - Math.floor(race.countdownMs / 1000))
    : null;

  return (
    <section className="racing-game">
      <div className="racing-intro">
        <div>
          <span className="eyebrow">JOGO 02 · CORRIDA ARCADE</span>
          <h2>PIW Grand Prix</h2>
          <p>Uma corrida imprevisível, com ultrapassagens, obstáculos e acidentes dignos de replay. A liderança pode mudar até a bandeirada final.</p>
        </div>
        <div className="racing-participant-count"><Users size={16} /><strong>{activeCount}</strong><span>corredores</span></div>
      </div>

      <section className="panel racing-controls">
        <div className="racing-control-copy">
          <label htmlFor="race-duration">Duração da corrida</label>
          <select id="race-duration" value={durationMinutes} disabled={!!race && race.status !== "finished"} onChange={(event) => setDurationMinutes(Number(event.target.value))}>
            {[1, 2, 3, 4].map((minutes) => (
              <option key={minutes} value={minutes}>{minutes} {minutes === 1 ? "minuto" : "minutos"}</option>
            ))}
          </select>
          <small>Tempo padrão de 1 minuto. Aumente para 2, 3 ou 4 minutos.</small>
        </div>
        <div className="racing-actions">
          {race && race.status === "running" && (
            <button type="button" className="racing-secondary-button" onClick={togglePause}><Pause size={15} /> Pausar</button>
          )}
          {race && race.status === "paused" && (
            <button type="button" className="racing-secondary-button" onClick={togglePause}><Play size={15} /> Continuar</button>
          )}
          {race && race.status !== "countdown" && race.status !== "finished" && (
            <button type="button" className="racing-secondary-button" onClick={resetRace}><RotateCcw size={15} /> Nova corrida</button>
          )}
          {!race && (
            <button type="button" className="racing-start-button" onClick={startRace} disabled={!chatConnected || activeCount < 2}>
              <Flag size={16} /> Largar corrida
            </button>
          )}
          {race?.status === "finished" && (
            <button type="button" className="racing-start-button" onClick={startRace}><RotateCcw size={16} /> Correr novamente</button>
          )}
        </div>
      </section>

      {!race && (!chatConnected || activeCount < 2) && (
        <div className="panel racing-empty">
          <Users size={27} />
          <strong>{!chatConnected ? "Conecte a Twitch ou ative o modo de teste" : "São necessários pelo menos 2 participantes"}</strong>
          <span>{!chatConnected
            ? "Na aba Sorteio, conecte o chat ou ative os participantes de teste globais."
            : "A corrida usará os participantes atuais disponíveis para os jogos."}</span>
        </div>
      )}

      <section className="panel racing-arena-panel">
        <div className="racing-arena-header">
          <div>
            <span className="eyebrow">CIRCUITO PRINCIPAL</span>
            <h3>{!race ? "Pista de corrida" : race.status === "finished" ? "Bandeirada final" : race.status === "paused" ? "Corrida pausada" : race.status === "countdown" ? "Preparando a largada" : "Disputa em andamento"}</h3>
          </div>
          <div className="racing-live-stats">
            <span><strong>{race ? formatTime(race.elapsedMs) : "01:00"}</strong> tempo</span>
            <span><strong>{race ? race.racers.length : activeCount}</strong> karts</span>
            <span><strong>{race ? race.durationMs / 60_000 : durationMinutes} min</strong> alvo</span>
          </div>
        </div>
        {race && race.status === "running" && leader && (
          <div className="racing-leader-strip">
            <span className="racing-live-dot" />
            <span>Na liderança agora:</span>
            <strong>{leader.name}</strong>

          </div>
        )}
        {race?.eventText && race.eventUntil >= race.elapsedMs && race.status !== "finished" && (
          <div className="racing-event-banner" key={race.eventText}>💥 {race.eventText}</div>
        )}
        {race && race.status === "countdown" && <div className="racing-countdown-label">LARGADA EM {countdownNumber}...</div>}
        <div className="racing-canvas-wrap">
          <canvas ref={canvasRef} className="racing-canvas" aria-label="Pista de corrida vista de cima com carrinhos vetoriais, obstáculos e arquibancadas" />
        </div>
        <div className="racing-track-legend">
          <span><i className="legend-cone" /> Cones</span>
          <span><i className="legend-oil" /> Óleo</span>
          <span><i className="legend-tires" /> Pneus</span>
          <span>🍌 Casca de banana</span>
        </div>
        {race && race.eventLog.length > 0 && (
          <div className="racing-event-log">
            <strong>Momentos da corrida</strong>
            {race.eventLog.map((event, index) => <span key={event + index}>{event}</span>)}
          </div>
        )}
      </section>

      {race?.status === "paused" && <div className="racing-paused-note">A corrida está pausada. Continue para retomar a disputa.</div>}

      {race?.status === "finished" && winner && !showRanking && (
        <section className="racing-winner-panel">
          <div className="racing-winner-cup"><Trophy size={32} /></div>
          <span className="eyebrow">BANDEIRADA · 1º LUGAR</span>
          <h2>{winner.name}</h2>
          <p>Grande campeão do PIW Grand Prix! A corrida terminou em {formatTime(race.durationMs)}.</p>
          <button type="button" onClick={() => setShowRanking(true)}>OK · Ver ranking completo</button>
        </section>
      )}

      {race?.status === "finished" && showRanking && (
        <section className="panel racing-ranking">
          <div className="racing-ranking-heading">
            <div><span className="eyebrow">CLASSIFICAÇÃO FINAL</span><h3>Ranking completo</h3></div>
            <Trophy size={24} />
          </div>
          <div className="racing-ranking-list">
            {finalRanking.map((racer) => (
              <div className={"racing-ranking-row" + (racer.id === race.winnerId ? " champion" : "")} key={racer.id}>
                <strong className="racing-rank-position">{racer.finalPosition === 1 ? "🥇" : racer.finalPosition === 2 ? "🥈" : racer.finalPosition === 3 ? "🥉" : String(racer.finalPosition).padStart(2, "0")}</strong>
                <span className="racing-rank-car" style={{ background: racer.color }} />
                <span className="racing-rank-name">{racer.name}</span>
                {racer.id === race.winnerId && <span className="racing-champion-tag">CAMPEÃO</span>}
              </div>
            ))}
          </div>
          <button type="button" className="racing-start-button" onClick={startRace}><RotateCcw size={16} /> Nova corrida</button>
        </section>
      )}
    </section>
  );
}
