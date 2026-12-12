/**
 * Motor do jogo do 404: um endless runner no estilo do dinossauro do Chrome
 * (components/neterror do Chromium, licença BSD), reescrito em TypeScript e
 * adaptado para o tema ciclista/obstáculos urbanos da Ameciclo.
 *
 * Sprites em pixel art são desenhados em código (ver sprites.ts) e
 * pré-renderizados em canvases offscreen no momento da montagem.
 */

import {
  DIGITS,
  SPRITES,
  type BackdropSpriteKey,
  type Box,
  type PixelGrid,
  type Sprite,
} from "./sprites";

// ---------------------------------------------------------------------------
// Constantes (unidades: pixels lógicos, quadros de 60fps)
// ---------------------------------------------------------------------------

const W = 600;
const H = 150;
const GROUND_Y = 130; // linha do chão (topo)
const FRAME_MS = 1000 / 60;

const START_SPEED = 6;
const MAX_SPEED = 13;
const ACCELERATION = 0.001; // por quadro (velocidade base)
const FORWARD_BOOST = 3.5; // extra enquanto acelera (→)
const SPEED_LERP = 0.06; // suavização da velocidade efetiva
const RAMP_LAUNCH_MIN_SPEED = 8.5; // precisa acelerar p/ saltar na rampa

const GRAVITY = 0.6;
const INITIAL_JUMP_VELOCITY = -8.6;
const JUMP_CUT_VELOCITY = -4; // soltar o botão corta o pulo
const SPEED_DROP_COEFFICIENT = 3; // seta p/ baixo no ar = queda rápida

const CYCLIST_X = 24;
const SCORE_COEFFICIENT = 0.025; // px percorridos -> pontos
const MILESTONE = 100;

/** Altura do pássaro: caixa na altura da cabeça de quem pedala em pé
 * (deixa margem pro boné de quem está abaixado). */
const BIRD_YTOP = 88;
/** Alturas do galho (distância da folha mais baixa até o chão). */
const GALHO_HEIGHTS = [30, 48];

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
// Cenários e obstáculos
// ---------------------------------------------------------------------------

export type ScenarioId = "caatinga" | "mata" | "cidade";

type ObstacleKind =
  | "cavalete"
  | "cone"
  | "buraco"
  | "espinho"
  | "tatu"
  | "tronco"
  | "onca"
  | "carro"
  | "galho"
  | "passaro"
  | "rampa";

/** Velocidade mínima p/ cada tipo começar a aparecer. */
const OBSTACLE_MIN_SPEED: Record<ObstacleKind, number> = {
  cavalete: 6,
  cone: 6.5,
  buraco: 6.5,
  espinho: 6.5,
  rampa: 6.5,
  tatu: 7,
  carro: 7,
  passaro: 7,
  tronco: 7,
  onca: 7.5,
  galho: 7.5,
};

/**
 * Obstáculos de cada cenário e seus pesos. A rampa fica em todos
 * (é o gatilho do 360 acelerando).
 */
const SCENARIO_WEIGHTS: Record<ScenarioId, Partial<Record<ObstacleKind, number>>> = {
  caatinga: { espinho: 28, tatu: 26, passaro: 24, rampa: 14 },
  mata: { buraco: 24, onca: 22, tronco: 18, passaro: 20, rampa: 16 },
  cidade: { cone: 24, cavalete: 18, carro: 28, passaro: 18, rampa: 12 },
};

/** Obstáculos que correm ao encontro do ciclista (mais rápido que o mundo). */
const OBSTACLE_EXTRA_SPEED: Partial<Record<ObstacleKind, number>> = {
  onca: 2.5,
};

/** Fundo de cada cenário (parallax lento). */
const SCENARIO_BACKDROPS: Record<ScenarioId, Array<{ key: BackdropSpriteKey; bottom: number }>> = {
  caatinga: [{ key: "cacto", bottom: 0 }],
  mata: [{ key: "arvore", bottom: 0 }],
  cidade: [
    { key: "predioA", bottom: 0 },
    { key: "predioB", bottom: 0 },
  ],
};

interface Obstacle {
  kind: ObstacleKind;
  x: number;
  /** Topo do sprite (y absoluto no canvas). */
  yTop: number;
  w: number;
  h: number;
  boxes: Box[];
  /** Quadros de animação (asas, patas, folhas). */
  animated: boolean;
  /** Rampa já usada p/ saltar. */
  consumed: boolean;
  /** Velocidade extra (obstáculos que correm ao encontro). */
  extraSpeed: number;
}

interface BackdropItem {
  key: BackdropSpriteKey;
  x: number;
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

  /** Salto na rampa. */
  ramp(): void {
    this.beep(500, 0, 0.06, "square", 0.05);
    this.beep(750, 0.07, 0.1, "square", 0.05);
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

type CyclistState = "waiting" | "riding" | "jumping" | "ducking" | "wheelie" | "crashed";

// ---------------------------------------------------------------------------
// O jogo
// ---------------------------------------------------------------------------

export interface NotFoundGameCallbacks {
  onStart?: () => void;
  onGameOver?: (score: number, highScore: number) => void;
  /** Disparado em qualquer reinício (espaço, Enter, botão), p/ a UI limpar overlays. */
  onRestart?: () => void;
}

export class NotFoundGame {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly cb: NotFoundGameCallbacks;
  private readonly sfx = new Sfx();

  // Sprites pré-renderizados
  private readonly img: Record<string, HTMLCanvasElement | HTMLCanvasElement[]>;
  private readonly glyphs: Record<string, HTMLCanvasElement>;

  // Estado
  private state: CyclistState = "waiting";
  private rafId = 0;
  private lastTime = 0;
  private time = 0; // relógio do jogo (em quadros de 1/60s)
  private scenario: ScenarioId = "caatinga";
  private baseSpeed = START_SPEED;
  private speed = START_SPEED;
  private distance = 0;
  private score = 0;
  private highScore = 0;
  private flashTimer = 0;

  private vy = 0;
  private jumpHeld = false;
  private speedDrop = false;
  private duckHeld = false;
  private wheelieHeld = false;
  private forwardHeld = false;
  private rideFrame = 0;

  // 360 no ar: salto grande da rampa girando o ciclista
  private flipActive = false;
  private flipAngle = 0;
  private flipPerFrame = 0;

  private obstacles: Obstacle[] = [];
  private backdrops: BackdropItem[] = [];
  private backdropTimer = 60;
  private clouds: Array<{ x: number; y: number }> = [];
  private cloudTimer = 100;

  private groundX = 0;
  /** Textura do chão de cada cenário. */
  private grounds: Record<ScenarioId, HTMLCanvasElement>;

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
      wheelie: SPRITES.ciclistaWheelie.map((s) => renderGrid(s.grid, FG_COLOR)),
      crash: renderGrid(SPRITES.ciclistaCrash.grid, FG_COLOR),
      cavalete: renderGrid(SPRITES.cavalete.grid, FG_COLOR),
      cone: renderGrid(SPRITES.cone.grid, FG_COLOR),
      buraco: renderGrid(SPRITES.buraco.grid, FG_COLOR),
      espinho: renderGrid(SPRITES.espinho.grid, FG_COLOR),
      tatu: SPRITES.tatu.map((s) => renderGrid(s.grid, FG_COLOR)),
      tronco: renderGrid(SPRITES.tronco.grid, FG_COLOR),
      onca: SPRITES.onca.map((s) => renderGrid(s.grid, FG_COLOR)),
      carro: renderGrid(SPRITES.carro.grid, FG_COLOR),
      galho: SPRITES.galho.map((s) => renderGrid(s.grid, FG_COLOR)),
      passaro: SPRITES.passaro.map((s) => renderGrid(s.grid, FG_COLOR)),
      rampa: renderGrid(SPRITES.rampa.grid, FG_COLOR),
      cacto: renderGrid(SPRITES.cacto.grid, FG_COLOR),
      arvore: renderGrid(SPRITES.arvore.grid, FG_COLOR),
      predioA: renderGrid(SPRITES.predioA.grid, FG_COLOR),
      predioB: renderGrid(SPRITES.predioB.grid, FG_COLOR),
      sol: renderGrid(SPRITES.sol.grid, FG_COLOR),
      nuvem: renderGrid(SPRITES.nuvem.grid, CLOUD_COLOR),
    };
    this.glyphs = {};
    for (const [ch, pattern] of Object.entries(DIGITS)) {
      this.glyphs[ch] = renderGlyph(pattern, 2, FG_COLOR);
    }
    this.grounds = {
      caatinga: this.buildGround("caatinga"),
      mata: this.buildGround("barro"),
      cidade: this.buildGround("asfalto"),
    };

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
    if (this.state === "riding" || this.state === "ducking" || this.state === "wheelie") {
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
    if (active && this.state === "jumping") {
      this.speedDrop = true;
    }
  }

  /** Seta p/ a esquerda: empina a bike (dar o grau). */
  setWheelie(active: boolean): void {
    this.wheelieHeld = active;
  }

  /** Seta p/ a direita: acelera (necessário p/ saltar nas rampas). */
  setForward(active: boolean): void {
    this.forwardHeld = active;
  }

  /** Escolhe o cenário (deserto, mata ou cidade). */
  setScenario(id: ScenarioId): void {
    this.scenario = id;
  }

  toggleSound(): boolean {
    this.sfx.setMuted(!this.sfx.muted);
    return this.sfx.muted;
  }

  restart(): void {
    this.state = "riding";
    this.groundOffset = 0;
    this.baseSpeed = START_SPEED;
    this.speed = START_SPEED;
    this.distance = 0;
    this.score = 0;
    this.vy = 0;
    this.speedDrop = false;
    this.flipActive = false;
    this.flipAngle = 0;
    this.obstacles = [];
    this.flashTimer = 0;
    this.sfx.press();
    this.cb.onRestart?.();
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

    if (this.state !== "waiting" && this.state !== "crashed") {
      this.update(dt);
    }
    this.draw();
  }

  private update(dt: number): void {
    this.time += dt;

    // Velocidade base cresce sozinha; acelerar (→) dá um boost temporário.
    if (this.baseSpeed < MAX_SPEED) {
      this.baseSpeed = Math.min(MAX_SPEED, this.baseSpeed + ACCELERATION * dt);
    }
    const targetSpeed = this.baseSpeed + (this.forwardHeld ? FORWARD_BOOST : 0);
    this.speed += (targetSpeed - this.speed) * Math.min(1, SPEED_LERP * dt);

    // Postura no chão: abaixar tem prioridade sobre dar o grau.
    if (this.state === "riding" || this.state === "ducking" || this.state === "wheelie") {
      this.state = this.duckHeld ? "ducking" : this.wheelieHeld ? "wheelie" : "riding";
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
      if (this.flipActive) {
        this.flipAngle += this.flipPerFrame * dt;
      }
      if (this.groundOffset >= 0) {
        // Pousou
        this.groundOffset = 0;
        this.vy = 0;
        this.speedDrop = false;
        this.flipActive = false;
        this.flipAngle = 0;
        this.state = this.duckHeld ? "ducking" : this.wheelieHeld ? "wheelie" : "riding";
      }
    }

    // Animação do pedal
    if (this.state === "riding" || this.state === "ducking" || this.state === "wheelie") {
      this.rideFrame = Math.floor(this.time / 6) % 2;
    }

    // Chão e nuvens
    this.groundX = (this.groundX + this.speed * dt) % this.grounds[this.scenario].width;
    this.cloudTimer -= dt;
    if (this.cloudTimer <= 0) {
      this.clouds.push({ x: W + 20, y: 15 + Math.random() * 35 });
      this.cloudTimer = 240 + Math.random() * 240;
    }
    for (const c of this.clouds) c.x -= (0.4 + this.speed * 0.08) * dt;
    this.clouds = this.clouds.filter((c) => c.x > -60);

    // Fundo do cenário (parallax lento)
    this.backdropTimer -= this.speed * dt;
    if (this.backdropTimer <= 0) {
      const items = SCENARIO_BACKDROPS[this.scenario];
      const item = items[Math.floor(Math.random() * items.length)];
      this.backdrops.push({ key: item.key, x: W + 30 });
      this.backdropTimer = 260 + Math.random() * 320;
    }
    for (const b of this.backdrops) b.x -= this.speed * 0.25 * dt;
    this.backdrops = this.backdrops.filter((b) => b.x > -80);

    // Obstáculos
    const last = this.obstacles[this.obstacles.length - 1];
    // Sem obstáculos (lastRight = -Infinity) -> spawn imediato.
    const lastRight = last ? last.x + last.w : -Infinity;
    const minGap = 170 + this.speed * 26;
    if (lastRight < W - minGap) {
      this.spawnObstacle();
    }
    for (const o of this.obstacles) o.x -= (this.speed + o.extraSpeed) * dt;
    this.obstacles = this.obstacles.filter((o) => o.x + o.w > -20);

    // Rampas: encostar dispara o salto (grande se estiver rápido).
    this.checkRamps();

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
      case "wheelie": {
        const s = SPRITES.ciclistaWheelie[this.rideFrame];
        const frames = this.img.wheelie as HTMLCanvasElement[];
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

  /** Rampas nunca derrubam: encostar dispara um salto proporcional à velocidade. */
  private checkRamps(): void {
    if (this.state !== "riding" && this.state !== "ducking" && this.state !== "wheelie") return;
    const cBoxes = this.cyclistBoxes();
    for (const o of this.obstacles) {
      if (o.kind !== "rampa" || o.consumed) continue;
      const hit = o.boxes.some((b) =>
        cBoxes.some((cb) => boxesOverlap(cb, { x: o.x + b.x, y: b.y, w: b.w, h: b.h })),
      );
      if (!hit) continue;
      o.consumed = true;
      this.state = "jumping";
      this.jumpHeld = false;
      // Rápido (acelerando): salto grande girando 360. Devagar: pulinho.
      if (this.speed >= RAMP_LAUNCH_MIN_SPEED) {
        this.vy = -(5.5 + Math.min(this.speed, 12) * 0.42);
        this.flipActive = true;
        this.flipAngle = 0;
        // gira exatamente uma volta durante o tempo de voo estimado
        const flightFrames = (2 * -this.vy) / GRAVITY;
        this.flipPerFrame = (Math.PI * 2) / Math.max(1, flightFrames);
      } else {
        this.vy = -(4 + this.speed * 0.2);
      }
      this.sfx.ramp();
    }
  }

  private checkCollisions(): void {
    const cBoxes = this.cyclistBoxes();
    for (const o of this.obstacles) {
      if (o.kind === "rampa") continue; // rampa não derruba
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
    this.flipActive = false;
    this.flipAngle = 0;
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

  private obstacleSprite(kind: ObstacleKind): Sprite {
    switch (kind) {
      case "cavalete":
        return SPRITES.cavalete;
      case "cone":
        return SPRITES.cone;
      case "buraco":
        return SPRITES.buraco;
      case "espinho":
        return SPRITES.espinho;
      case "tatu":
        return SPRITES.tatu[0];
      case "tronco":
        return SPRITES.tronco;
      case "onca":
        return SPRITES.onca[0];
      case "carro":
        return SPRITES.carro;
      case "rampa":
        return SPRITES.rampa;
      case "passaro":
        return SPRITES.passaro[0];
      default:
        return SPRITES.galho[0];
    }
  }

  /** Posição vertical de cada tipo de obstáculo. */
  private obstacleYTop(kind: ObstacleKind, h: number): number {
    if (kind === "galho") {
      // Baixo: exige abaixar (ou pular). Alto: passa por baixo.
      const d = GALHO_HEIGHTS[Math.random() < 0.7 ? 0 : 1];
      return GROUND_Y - d - h + 3;
    }
    if (kind === "passaro") {
      // Na altura da cabeça de quem pedala em pé: abaixa!
      return BIRD_YTOP;
    }
    if (kind === "buraco") {
      // Afundado 2px na linha do chão.
      return GROUND_Y - h + 2;
    }
    return GROUND_Y - h;
  }

  private spawnObstacle(): void {
    const weights = SCENARIO_WEIGHTS[this.scenario];
    const eligible = (Object.keys(weights) as ObstacleKind[]).filter(
      (kind) => (weights[kind] ?? 0) > 0 && this.speed >= OBSTACLE_MIN_SPEED[kind],
    );
    if (eligible.length === 0) return;

    const total = eligible.reduce((sum, kind) => sum + (weights[kind] ?? 0), 0);
    let pick = Math.random() * total;
    let kind = eligible[0];
    for (const k of eligible) {
      pick -= weights[k] ?? 0;
      if (pick <= 0) {
        kind = k;
        break;
      }
    }

    const sprite = this.obstacleSprite(kind);
    const g = sprite.grid;
    const yTop = this.obstacleYTop(kind, g.h);
    this.obstacles.push({
      kind,
      x: W + 10,
      yTop,
      w: g.w,
      h: g.h,
      boxes: boxesAt(sprite.boxes, 0, yTop),
      animated: kind === "galho" || kind === "passaro" || kind === "onca" || kind === "tatu",
      consumed: false,
      extraSpeed: OBSTACLE_EXTRA_SPEED[kind] ?? 0,
    });
  }

  // -- Desenho ----------------------------------------------------------------

  /** Textura do chão de cada cenário (8px de altura, repetindo). */
  private buildGround(style: "caatinga" | "barro" | "asfalto"): HTMLCanvasElement {
    const width = 1200;
    const c = document.createElement("canvas");
    c.width = width;
    c.height = 8;
    const ctx = c.getContext("2d");
    if (!ctx) return c;
    ctx.fillStyle = FG_COLOR;
    for (let x = 0; x < width; x++) {
      if (style === "caatinga") {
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
      } else if (style === "barro") {
        // Barro batido: linha grossa e irregular com sulcos
        const h = hash01(Math.floor(x / 2) + 700);
        if (h > 0.3) {
          ctx.fillRect(x, 1, 1, 1);
        }
        if (h > 0.55) {
          ctx.fillRect(x, 2, 1, 1); // sobreposição grossa
        }
        if (h > 0.95) {
          ctx.fillRect(x, 0, 1, 1); // torrões
        }
        if (h < 0.12) {
          ctx.fillRect(x, 4, 1, 1); // sulcos
          ctx.fillRect(x, 5, 1, 1);
        }
      } else {
        // Asfalto: linha quase contínua com rachaduras e tiques de faixa
        const h = hash01(Math.floor(x / 2) + 200);
        if (h > 0.04) {
          ctx.fillRect(x, 1, 1, 1);
        } else {
          ctx.fillRect(x, 2, 1, 1); // rachadura desloca a linha
        }
        const seg = Math.floor(x / 16);
        if (seg % 2 === 0 && x % 16 < 9) {
          ctx.fillRect(x, 5, 1, 1); // tiques de faixa de rolamento
        }
      }
    }
    return c;
  }

  private drawGround(): void {
    const ground = this.grounds[this.scenario];
    const x = -this.groundX;
    this.ctx.drawImage(ground, x, GROUND_Y);
    if (x + ground.width < W) {
      this.ctx.drawImage(ground, x + ground.width, GROUND_Y);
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

    // Sol (só na caatinga)
    if (this.scenario === "caatinga") {
      ctx.drawImage(this.img.sol as HTMLCanvasElement, W - 110, 14);
    }

    // Nuvens
    for (const c of this.clouds) {
      ctx.drawImage(this.img.nuvem as HTMLCanvasElement, Math.round(c.x), Math.round(c.y));
    }

    // Fundo do cenário (parallax)
    for (const b of this.backdrops) {
      const img = this.img[b.key] as HTMLCanvasElement;
      ctx.drawImage(img, Math.round(b.x), GROUND_Y - img.height);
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

    // Ciclista (girando 360 durante o salto grande da rampa)
    const { img, sprite } = this.currentSprite();
    const cy = GROUND_Y + this.groundOffset - sprite.grid.h;
    if (this.flipActive) {
      const cx = CYCLIST_X + sprite.grid.w / 2;
      const cyc = cy + sprite.grid.h / 2;
      ctx.save();
      ctx.translate(cx, cyc);
      ctx.rotate(this.flipAngle);
      ctx.drawImage(img, -sprite.grid.w / 2, -sprite.grid.h / 2);
      ctx.restore();
    } else {
      ctx.drawImage(img, CYCLIST_X, Math.round(cy));
    }

    // Linhas de velocidade: rápido o bastante p/ o 360 da rampa
    if (
      this.speed >= RAMP_LAUNCH_MIN_SPEED &&
      (this.state === "riding" || this.state === "ducking" || this.state === "wheelie")
    ) {
      const flick = Math.floor(this.time / 4) % 2;
      ctx.fillStyle = FG_COLOR;
      ctx.fillRect(CYCLIST_X - 13 - flick * 3, GROUND_Y - 21, 6, 1);
      ctx.fillRect(CYCLIST_X - 17, GROUND_Y - 13, 8, 1);
      ctx.fillRect(CYCLIST_X - 13 - flick * 3, GROUND_Y - 6, 6, 1);
    }

    this.drawScore();
  }
}
