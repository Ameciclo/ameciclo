/**
 * Motor do jogo do 404: um endless runner no estilo do dinossauro do Chrome
 * (components/neterror do Chromium, licença BSD), reescrito em TypeScript e
 * adaptado para o tema ciclista/obstáculos urbanos da Ameciclo.
 *
 * Sprites em pixel art são desenhados em código (ver sprites.ts) e
 * pré-renderizados em canvases offscreen no momento da montagem.
 */

import { DIGITS, SPRITES, type Box, type PixelGrid, type Sprite } from "./sprites";

// ---------------------------------------------------------------------------
// Constantes (unidades: pixels lógicos, quadros de 60fps)
// ---------------------------------------------------------------------------

const W = 600;
const H = 150;
const GROUND_Y = 130; // linha do chão (topo)
const FRAME_MS = 1000 / 60;

const START_SPEED = 6;
const MAX_SPEED = 13;
const ACCELERATION = 0.001; // por quadro

const GRAVITY = 0.6;
const INITIAL_JUMP_VELOCITY = -8.6;
const JUMP_CUT_VELOCITY = -4; // soltar o botão corta o pulo
const SPEED_DROP_COEFFICIENT = 3; // seta p/ baixo no ar = queda rápida

const CYCLIST_X = 24;
const SCORE_COEFFICIENT = 0.025; // px percorridos -> pontos
const MILESTONE = 100;

const FG_COLOR = "#535353";
const CLOUD_COLOR = "#c4c8ca";

const HI_STORAGE_KEY = "ameciclo:notfound:hiscore";
const MUTED_STORAGE_KEY = "ameciclo:notfound:muted";

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

/** PRNG determinístico p/ textura do chão (seed fixa). */
function hash01(x: number): number {
  const s = Math.sin(x * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/** Pré-renderiza um grid de pixels em um canvas offscreen. */
function renderGrid(grid: PixelGrid, color: string): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = grid.w;
  c.height = grid.h;
  const ctx = c.getContext("2d");
  if (!ctx) return c;
  ctx.fillStyle = color;
  for (let y = 0; y < grid.h; y++) {
    for (let x = 0; x < grid.w; x++) {
      if (grid.get(x, y)) ctx.fillRect(x, y, 1, 1);
    }
  }
  return c;
}

/** Glifo de dígito (3x5) pré-renderizado em escala 2. */
function renderGlyph(pattern: string[], scale: number, color: string): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 3 * scale;
  c.height = 5 * scale;
  const ctx = c.getContext("2d");
  if (!ctx) return c;
  ctx.fillStyle = color;
  for (let y = 0; y < 5; y++) {
    for (let x = 0; x < 3; x++) {
      if (pattern[y][x] === "1") ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  return c;
}

/** Caixas de colisão em coordenadas absolutas do canvas. */
function boxesAt(boxes: Box[], dx: number, dy: number): Box[] {
  return boxes.map((b) => ({ x: b.x + dx, y: b.y + dy, w: b.w, h: b.h }));
}

function boxesOverlap(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

// ---------------------------------------------------------------------------
// Obstáculos
// ---------------------------------------------------------------------------

type ObstacleKind = "cavalete" | "buraco" | "carro" | "galho";

interface ObstacleDef {
  kind: ObstacleKind;
  /** Velocidade mínima p/ começar a aparecer. */
  minSpeed: number;
  /** Grupos (obstáculos justapostos), se houver. */
  multiplicity?: number;
  /** Deslocamento do topo do sprite em relação à linha do chão. */
  groundOffset: number;
  /** Peso relativo no sorteio. */
  weight: number;
}

const OBSTACLE_DEFS: ObstacleDef[] = [
  { kind: "cavalete", minSpeed: START_SPEED, multiplicity: 2, groundOffset: 0, weight: 34 },
  { kind: "buraco", minSpeed: 6.5, groundOffset: 2, weight: 26 },
  { kind: "carro", minSpeed: 8, groundOffset: 0, weight: 20 },
  { kind: "galho", minSpeed: 9.5, groundOffset: 0, weight: 20 },
];

/** Alturas do galho (distância da folha mais baixa até o chão). */
const GALHO_HEIGHTS = [30, 48];

interface Obstacle {
  kind: ObstacleKind;
  x: number;
  /** Topo do sprite (y absoluto no canvas). */
  yTop: number;
  w: number;
  h: number;
  boxes: Box[];
  /** Galho tem 2 quadros de animação (folhas balançando). */
  animated: boolean;
}

// ---------------------------------------------------------------------------
// Efeitos sonoros (WebAudio, sem assets)
// ---------------------------------------------------------------------------

class Sfx {
  private ctx: AudioContext | null = null;
  muted = false;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTED_STORAGE_KEY) === "1";
    } catch {
      /* localStorage indisponível (modo privado etc.) */
    }
  }

  private ensure(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      const Ctor =
        globalThis.AudioContext ??
        (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  private beep(freq: number, startIn: number, dur: number, type: OscillatorType, vol: number): void {
    const ctx = this.ensure();
    if (!ctx) return;
    const t0 = ctx.currentTime + startIn;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur);
  }

  /** Pulo / botão. */
  press(): void {
    this.beep(420, 0, 0.08, "square", 0.04);
  }

  /** Marcador de pontos. */
  milestone(): void {
    this.beep(880, 0, 0.08, "square", 0.05);
    this.beep(1174, 0.1, 0.12, "square", 0.05);
  }

  /** Batida. */
  hit(): void {
    this.beep(120, 0, 0.25, "sawtooth", 0.08);
    this.beep(90, 0.05, 0.2, "sawtooth", 0.08);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      localStorage.setItem(MUTED_STORAGE_KEY, muted ? "1" : "0");
    } catch {
      /* ignora */
    }
  }
}

// ---------------------------------------------------------------------------
// Estado do ciclista
// ---------------------------------------------------------------------------

type CyclistState = "waiting" | "riding" | "jumping" | "ducking" | "crashed";

// ---------------------------------------------------------------------------
// O jogo
// ---------------------------------------------------------------------------

export interface NotFoundGameCallbacks {
  onStart?: () => void;
  onGameOver?: (score: number, highScore: number) => void;
}

export class NotFoundGame {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly cb: NotFoundGameCallbacks;
  private readonly sfx = new Sfx();

  // Sprites pré-renderizados
  private readonly img: Record<string, HTMLCanvasElement | HTMLCanvasElement[]>;
  private readonly glyphs: Record<string, HTMLCanvasElement>;
  private readonly ground: HTMLCanvasElement;

  // Estado
  private state: CyclistState = "waiting";
  private rafId = 0;
  private lastTime = 0;
  private time = 0; // relógio do jogo (em quadros de 1/60s)
  private speed = START_SPEED;
  private distance = 0;
  private score = 0;
  private highScore = 0;
  private flashTimer = 0;

  private vy = 0;
  private jumpHeld = false;
  private speedDrop = false;
  private duckHeld = false;
  private rideFrame = 0;

  private obstacles: Obstacle[] = [];
  private clouds: Array<{ x: number; y: number }> = [];
  private cloudTimer = 100;

  private groundX = 0;

  constructor(canvas: HTMLCanvasElement, callbacks: NotFoundGameCallbacks = {}) {
    this.canvas = canvas;
    this.cb = callbacks;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D indisponível");
    this.ctx = ctx;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;

    this.img = {
      idle: renderGrid(SPRITES.ciclistaIdle.grid, FG_COLOR),
      ride: SPRITES.ciclistaRide.map((s) => renderGrid(s.grid, FG_COLOR)),
      jump: renderGrid(SPRITES.ciclistaJump.grid, FG_COLOR),
      duck: SPRITES.ciclistaDuck.map((s) => renderGrid(s.grid, FG_COLOR)),
      crash: renderGrid(SPRITES.ciclistaCrash.grid, FG_COLOR),
      cavalete: renderGrid(SPRITES.cavalete.grid, FG_COLOR),
      buraco: renderGrid(SPRITES.buraco.grid, FG_COLOR),
      carro: renderGrid(SPRITES.carro.grid, FG_COLOR),
      galho: SPRITES.galho.map((s) => renderGrid(s.grid, FG_COLOR)),
      nuvem: renderGrid(SPRITES.nuvem.grid, CLOUD_COLOR),
    };
    this.glyphs = {};
    for (const [ch, pattern] of Object.entries(DIGITS)) {
      this.glyphs[ch] = renderGlyph(pattern, 2, FG_COLOR);
    }
    this.ground = this.buildGround();

    try {
      this.highScore = Number(localStorage.getItem(HI_STORAGE_KEY) ?? 0) || 0;
    } catch {
      /* ignora */
    }

    this.loop = this.loop.bind(this);
    this.rafId = requestAnimationFrame(this.loop);
  }

  // -- API pública ----------------------------------------------------------

  get muted(): boolean {
    return this.sfx.muted;
  }

  /** Espaço / seta cima / toque: inicia, pula ou reinicia. */
  press(): void {
    if (this.state === "crashed") {
      this.restart();
      return;
    }
    if (this.state === "waiting") {
      this.start();
    }
    if (this.state === "riding" || this.state === "ducking") {
      this.beginJump();
    }
  }

  /** Solta o botão de pulo (corta o pulo). */
  release(): void {
    this.jumpHeld = false;
    if (this.state === "jumping" && this.vy < JUMP_CUT_VELOCITY) {
      this.vy = JUMP_CUT_VELOCITY;
    }
  }

  /** Seta p/ baixo: abaixa no chão, cai rápido no ar. */
  setDuck(active: boolean): void {
    this.duckHeld = active;
    if (this.state === "crashed" || this.state === "waiting") return;
    if (active) {
      if (this.state === "riding") {
        this.state = "ducking";
      } else if (this.state === "jumping") {
        this.speedDrop = true;
      }
    } else if (this.state === "ducking") {
      this.state = "riding";
    }
  }

  toggleSound(): boolean {
    this.sfx.setMuted(!this.sfx.muted);
    return this.sfx.muted;
  }

  restart(): void {
    this.state = "riding";
    this.groundOffset = 0;
    this.speed = START_SPEED;
    this.distance = 0;
    this.score = 0;
    this.vy = 0;
    this.speedDrop = false;
    this.obstacles = [];
    this.clouds = [];
    this.flashTimer = 0;
    this.sfx.press();
  }

  destroy(): void {
    cancelAnimationFrame(this.rafId);
  }

  // -- Física e ciclo --------------------------------------------------------

  private start(): void {
    this.state = this.duckHeld ? "ducking" : "riding";
    this.sfx.press();
    this.cb.onStart?.();
  }

  private beginJump(): void {
    this.state = "jumping";
    this.vy = INITIAL_JUMP_VELOCITY;
    this.jumpHeld = true;
    this.speedDrop = false;
    this.sfx.press();
  }

  private loop(now: number): void {
    this.rafId = requestAnimationFrame(this.loop);
    if (!this.lastTime) this.lastTime = now;
    // Normaliza para quadros de 60fps (limite p/ abas em segundo plano)
    let dt = (now - this.lastTime) / FRAME_MS;
    this.lastTime = now;
    if (dt > 5) dt = 5;

    if (this.state === "riding" || this.state === "jumping" || this.state === "ducking") {
      this.update(dt);
    }
    this.draw();
  }

  private update(dt: number): void {
    this.time += dt;
    if (this.speed < MAX_SPEED) {
      this.speed = Math.min(MAX_SPEED, this.speed + ACCELERATION * dt);
    }

    // Distância / placar
    this.distance += this.speed * dt;
    const newScore = Math.floor(this.distance * SCORE_COEFFICIENT);
    if (newScore > this.score) {
      if (Math.floor(newScore / MILESTONE) > Math.floor(this.score / MILESTONE)) {
        this.flashTimer = 1000 / FRAME_MS;
        this.sfx.milestone();
      }
      this.score = newScore;
    }
    if (this.flashTimer > 0) this.flashTimer -= dt;

    // Física do pulo
    if (this.state === "jumping") {
      const g = GRAVITY * (this.speedDrop ? SPEED_DROP_COEFFICIENT : 1);
      this.vy += g * dt;
      this.groundOffset += this.vy * dt;
      if (this.groundOffset >= 0) {
        // Pousou
        this.groundOffset = 0;
        this.vy = 0;
        this.speedDrop = false;
        this.state = this.duckHeld ? "ducking" : "riding";
      }
    }

    // Animação do pedal
    if (this.state === "riding" || this.state === "ducking") {
      this.rideFrame = Math.floor(this.time / 6) % 2;
    }

    // Chão e nuvens
    this.groundX = (this.groundX + this.speed * dt) % this.ground.width;
    this.cloudTimer -= dt;
    if (this.cloudTimer <= 0) {
      this.clouds.push({ x: W + 20, y: 15 + Math.random() * 35 });
      this.cloudTimer = 240 + Math.random() * 240;
    }
    for (const c of this.clouds) c.x -= (0.4 + this.speed * 0.08) * dt;
    this.clouds = this.clouds.filter((c) => c.x > -60);

    // Obstáculos
    const last = this.obstacles[this.obstacles.length - 1];
    // Sem obstáculos (lastRight = -Infinity) -> spawn imediato.
    const lastRight = last ? last.x + last.w : -Infinity;
    const minGap = 110 + this.speed * 14;
    if (lastRight < W - minGap) {
      this.spawnObstacle();
    }
    for (const o of this.obstacles) o.x -= this.speed * dt;
    this.obstacles = this.obstacles.filter((o) => o.x + o.w > -20);

    // Colisão
    this.checkCollisions();
  }

  /** Deslocamento vertical do ciclista (0 = no chão, negativo = no ar). */
  private groundOffset = 0;

  private currentSprite(): { img: HTMLCanvasElement; boxes: Box[]; sprite: Sprite } {
    switch (this.state) {
      case "waiting":
        return { img: this.img.idle as HTMLCanvasElement, boxes: SPRITES.ciclistaIdle.boxes, sprite: SPRITES.ciclistaIdle };
      case "jumping":
        return { img: this.img.jump as HTMLCanvasElement, boxes: SPRITES.ciclistaJump.boxes, sprite: SPRITES.ciclistaJump };
      case "ducking": {
        const s = SPRITES.ciclistaDuck[this.rideFrame];
        const frames = this.img.duck as HTMLCanvasElement[];
        return { img: frames[this.rideFrame], boxes: s.boxes, sprite: s };
      }
      case "crashed":
        return {
          img: this.img.crash as HTMLCanvasElement,
          boxes: SPRITES.ciclistaCrash.boxes,
          sprite: SPRITES.ciclistaCrash,
        };
      default: {
        const s = SPRITES.ciclistaRide[this.rideFrame];
        const frames = this.img.ride as HTMLCanvasElement[];
        return { img: frames[this.rideFrame], boxes: s.boxes, sprite: s };
      }
    }
  }

  private cyclistBoxes(): Box[] {
    const { sprite } = this.currentSprite();
    const dy = GROUND_Y + this.groundOffset - sprite.grid.h;
    return boxesAt(sprite.boxes, CYCLIST_X, dy);
  }

  private checkCollisions(): void {
    const cBoxes = this.cyclistBoxes();
    for (const o of this.obstacles) {
      // Margem de 1px de tolerância nas laterais; offset x do obstáculo
      const oBoxes = o.boxes.map((b) => ({ ...b, x: o.x + b.x + 1, w: b.w - 2 }));
      for (const cb of cBoxes) {
        for (const ob of oBoxes) {
          if (boxesOverlap(cb, ob)) {
            this.crash();
            return;
          }
        }
      }
    }
  }

  private crash(): void {
    this.state = "crashed";
    this.sfx.hit();
    if (this.score > this.highScore) {
      this.highScore = this.score;
      try {
        localStorage.setItem(HI_STORAGE_KEY, String(this.highScore));
      } catch {
        /* ignora */
      }
    }
    this.cb.onGameOver?.(this.score, this.highScore);
  }

  private spawnObstacle(): void {
    const eligible = OBSTACLE_DEFS.filter((d) => this.speed >= d.minSpeed);
    const total = eligible.reduce((sum, d) => sum + d.weight, 0);
    let pick = Math.random() * total;
    let def = eligible[0];
    for (const d of eligible) {
      pick -= d.weight;
      if (pick <= 0) {
        def = d;
        break;
      }
    }

    const sprite =
      def.kind === "cavalete"
        ? SPRITES.cavalete
        : def.kind === "buraco"
          ? SPRITES.buraco
          : def.kind === "carro"
            ? SPRITES.carro
            : SPRITES.galho[0];

    let count = 1;
    if (def.multiplicity && Math.random() < 0.35) {
      count = def.multiplicity;
    }

    // Altura do galho: a baixa exige abaixar (ou pular); a alta só assusta.
    const galhoD = def.kind === "galho" ? GALHO_HEIGHTS[Math.random() < 0.7 ? 0 : 1] : 0;

    let x = W + 10;
    for (let i = 0; i < count; i++) {
      const g = sprite.grid;
      const yTop =
        def.kind === "galho"
          ? GROUND_Y - galhoD - g.h + 3
          : GROUND_Y - g.h + (def.kind === "buraco" ? def.groundOffset : 0);
      this.obstacles.push({
        kind: def.kind,
        x,
        yTop,
        w: g.w,
        h: g.h,
        boxes: boxesAt(sprite.boxes, 0, yTop),
        animated: def.kind === "galho",
      });
      x += g.w + 2;
    }
  }

  // -- Desenho ----------------------------------------------------------------

  /** Textura do chão: linha principal com lombadas + linha secundária. */
  private buildGround(): HTMLCanvasElement {
    const width = 1200;
    const c = document.createElement("canvas");
    c.width = width;
    c.height = 8;
    const ctx = c.getContext("2d");
    if (!ctx) return c;
    ctx.fillStyle = FG_COLOR;
    for (let x = 0; x < width; x++) {
      const h = hash01(Math.floor(x / 3));
      if (h > 0.55) {
        ctx.fillRect(x, 1, 1, 1); // linha principal tracejada
      }
      if (h > 0.93) {
        ctx.fillRect(x, 0, 1, 2); // lombada
      }
      if (h < 0.18) {
        ctx.fillRect(x, 3, 1, 1); // pedrinhas
        ctx.fillRect(x + 1, 3, 1, 1);
      }
      if (hash01(Math.floor(x / 4) + 500) > 0.75) {
        ctx.fillRect(x, 6, 1, 1); // linha secundária
      }
    }
    return c;
  }

  private drawGround(): void {
    const x = -this.groundX;
    this.ctx.drawImage(this.ground, x, GROUND_Y);
    if (x + this.ground.width < W) {
      this.ctx.drawImage(this.ground, x + this.ground.width, GROUND_Y);
    }
  }

  private drawText(text: string, x: number, y: number): number {
    const scale = 2;
    const glyphW = 3 * scale + 2; // 6px + espaço
    let cx = x;
    for (const ch of text) {
      const glyph = this.glyphs[ch];
      if (glyph) this.ctx.drawImage(glyph, cx, y);
      cx += glyphW;
    }
    return cx;
  }

  private drawScore(): void {
    const scoreStr = String(this.score).padStart(5, "0");
    const hiStr = `HI${String(this.highScore).padStart(5, "0")}`;
    const glyphW = 8;

    // Piscar o placar quando bate um marcador
    const hidden = this.flashTimer > 0 && Math.floor(this.flashTimer / 15) % 2 === 0;
    const scoreX = W - 50 - scoreStr.length * glyphW;
    if (!hidden) {
      this.drawText(scoreStr, scoreX, 12);
    }
    const hiX = scoreX - 4 - hiStr.length * glyphW;
    this.drawText(hiStr, hiX, 12);
  }

  private draw(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, W, H);

    // Nuvens
    for (const c of this.clouds) {
      ctx.drawImage(this.img.nuvem as HTMLCanvasElement, Math.round(c.x), Math.round(c.y));
    }

    this.drawGround();

    // Obstáculos
    for (const o of this.obstacles) {
      const source = this.img[o.kind];
      const frame = o.animated
        ? (source as HTMLCanvasElement[])[Math.floor(this.time / 12) % 2]
        : (source as HTMLCanvasElement);
      ctx.drawImage(frame, Math.round(o.x), Math.round(o.yTop));
    }

    // Ciclista
    const { img, sprite } = this.currentSprite();
    const cy = GROUND_Y + this.groundOffset - sprite.grid.h;
    ctx.drawImage(img, CYCLIST_X, Math.round(cy));

    this.drawScore();
  }
}
