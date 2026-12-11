/**
 * Pixel art do jogo do 404 (ciclista + obstáculos urbanos).
 *
 * Sprites monocromáticos desenhados em código (grid de pixels), sem assets
 * binários, no estilo do jogo do dinossauro do Chrome (Chromium, licença BSD).
 */

/** Grid de pixels 1-bit usado para desenhar e consultar os sprites. */
export class PixelGrid {
  readonly w: number;
  readonly h: number;
  readonly data: Uint8Array;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.data = new Uint8Array(w * h);
  }

  set(x: number, y: number): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.data[y * this.w + x] = 1;
  }

  unset(x: number, y: number): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.data[y * this.w + x] = 0;
  }

  get(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    return this.data[y * this.w + x];
  }

  rect(x: number, y: number, w: number, h: number): void {
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) this.set(x + dx, y + dy);
  }

  clearRect(x: number, y: number, w: number, h: number): void {
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) this.unset(x + dx, y + dy);
  }

  /** Disco preenchido. */
  disc(cx: number, cy: number, r: number): void {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy <= r * r + 0.4) this.set(x, y);
      }
    }
  }

  /** Anel (circunferência) — pneus, rodas. */
  ring(cx: number, cy: number, r: number, thickness = 1): void {
    const rOuter = r;
    const rInner = r - thickness;
    for (let y = Math.floor(cy - rOuter); y <= Math.ceil(cy + rOuter); y++) {
      for (let x = Math.floor(cx - rOuter); x <= Math.ceil(cx + rOuter); x++) {
        const d = (x - cx) * (x - cx) + (y - cy) * (y - cy);
        if (d <= rOuter * rOuter + 0.4 && d >= rInner * rInner - 0.4) this.set(x, y);
      }
    }
  }

  /** Linha de Bresenham com espessura. */
  line(x0: number, y0: number, x1: number, y1: number, thickness = 1): void {
    const t = Math.max(1, Math.round(thickness));
    const half = (t - 1) / 2;
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= steps; i++) {
      const x = x0 + ((x1 - x0) * i) / steps;
      const y = y0 + ((y1 - y0) * i) / steps;
      if (t === 1) {
        this.set(Math.round(x), Math.round(y));
      } else {
        this.rect(
          Math.round(x - half),
          Math.round(y - half),
          t,
          t,
        );
      }
    }
  }

  paste(other: PixelGrid, dx: number, dy: number): void {
    for (let y = 0; y < other.h; y++) {
      for (let x = 0; x < other.w; x++) {
        if (other.get(x, y)) this.set(x + dx, y + dy);
      }
    }
  }
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Sprite {
  grid: PixelGrid;
  /** Caixas de colisão relativas ao sprite. */
  boxes: Box[];
}

function box(x: number, y: number, w: number, h: number): Box {
  return { x, y, w, h };
}

function sprite(grid: PixelGrid, boxes: Box[]): Sprite {
  return { grid, boxes };
}

// ---------------------------------------------------------------------------
// Ciclista
// ---------------------------------------------------------------------------

const CYCLE_W = 52;
const CYCLE_H = 34;

// Geometria compartilhada da bicicleta (chão = linha 33).
const REAR = { x: 11, y: 27 };
const FRONT = { x: 41, y: 27 };
const BB = { x: 26, y: 29 };
const SEAT_CLUSTER = { x: 22, y: 17 };
const HEAD = { x: 36, y: 17 };
const HIP = { x: 18, y: 13 };

/** Desenha a bicicleta (rodas + quadro + selim + guidão). */
function drawBike(g: PixelGrid): void {
  // Rodas
  g.ring(REAR.x, REAR.y, 5);
  g.ring(FRONT.x, FRONT.y, 5);
  g.set(REAR.x, REAR.y);
  g.set(FRONT.x, FRONT.y); // cubos
  g.set(REAR.x - 2, REAR.y - 2);
  g.set(REAR.x + 2, REAR.y + 2);
  g.set(FRONT.x - 2, FRONT.y - 2);
  g.set(FRONT.x + 2, FRONT.y + 2); // raios

  // Quadro (losango)
  g.line(BB.x, BB.y, SEAT_CLUSTER.x, SEAT_CLUSTER.y); // tubo do selim
  g.line(SEAT_CLUSTER.x, SEAT_CLUSTER.y, HEAD.x, HEAD.y); // tubo superior
  g.line(BB.x, BB.y, HEAD.x, HEAD.y + 3); // tubo diagonal
  g.line(BB.x, BB.y, REAR.x, REAR.y); // chainstay
  g.line(SEAT_CLUSTER.x, SEAT_CLUSTER.y, REAR.x, REAR.y); // seatstay
  g.line(HEAD.x, HEAD.y, HEAD.x, HEAD.y + 3); // caixa de direção
  g.line(HEAD.x, HEAD.y + 3, FRONT.x, FRONT.y); // garfo

  // Selim
  g.rect(16, 14, 7, 2);
  g.set(21, 15); // cano do selim

  // Guidão (caixa de direção -> haste -> curva)
  g.set(HEAD.x, HEAD.y - 1);
  g.set(HEAD.x + 1, HEAD.y - 2);
  g.set(HEAD.x + 2, HEAD.y - 2);
  g.set(HEAD.x + 3, HEAD.y - 1);
  g.set(HEAD.x + 3, HEAD.y);
}

/** Cabeça com capacete. */
function drawHead(g: PixelGrid, cx: number, cy: number): void {
  g.disc(cx, cy, 2.5); // cabeça
  // Capacete: cúpula sobre a cabeça
  g.line(cx - 2, cy - 1, cx + 3, cy - 1);
  g.line(cx - 2, cy - 2, cx + 2, cy - 2);
  g.set(cx - 1, cy - 3);
  g.set(cx, cy - 3);
  g.set(cx + 1, cy - 3);
  g.set(cx + 3, cy - 2); // bico frontal do capacete
  g.unset(cx + 1, cy); // olho
}

/** Perna: quadril -> joelho -> pedal. */
function drawLeg(g: PixelGrid, kneeX: number, kneeY: number, footX: number, footY: number): void {
  g.line(HIP.x, HIP.y, kneeX, kneeY, 2);
  g.line(kneeX, kneeY, footX, footY, 2);
  g.set(footX, footY);
}

/** Tronco + braço + cabeça na posição normal (de costas, inclinado). */
function drawTorso(g: PixelGrid): void {
  g.line(HIP.x, HIP.y, 31, 7, 2); // tronco
  g.line(31, 7, 35, 10); // braço (ombro -> cotovelo)
  g.line(35, 10, 39, 12); // braço (cotovelo -> mão no guidão)
  drawHead(g, 35, 5);
}

const CICLISTA_BOXES: Box[] = [
  box(6, 22, 11, 6), // roda traseira
  box(36, 22, 11, 6), // roda dianteira
  box(15, 12, 26, 8), // tronco + braço
  box(32, 0, 9, 8), // cabeça + capacete
];

/** Fases do pedal: 0 = pedal próximo embaixo, 1 = pedal próximo em cima. */
function cyclistRide(phase: 0 | 1): Sprite {
  const g = new PixelGrid(CYCLE_W, CYCLE_H);
  drawBike(g);

  const down = { x: BB.x + 3, y: BB.y + 1 };
  const up = { x: BB.x - 3, y: BB.y - 2 };
  const near = phase === 0 ? down : up;
  const far = phase === 0 ? up : down;

  // Perna distante (mais curta visualmente)
  drawLeg(g, far.x - 4, far.y - 9, far.x, far.y);
  drawTorso(g);
  // Perna próxima (na frente do quadro)
  drawLeg(g, near.x - 1, near.y - 9, near.x, near.y);

  return sprite(g, CICLISTA_BOXES);
}

/** No ar: pedais nivelados, pernas recolhidas. */
function cyclistJump(): Sprite {
  const g = new PixelGrid(CYCLE_W, CYCLE_H);
  drawBike(g);

  drawLeg(g, 23, 20, 29, 28);
  drawTorso(g);
  drawLeg(g, 23, 20, 23, 28);

  return sprite(g, CICLISTA_BOXES);
}

/** Agachado (posição aero): corpo baixo para passar por baixo dos galhos. */
function cyclistDuck(phase: 0 | 1): Sprite {
  const g = new PixelGrid(CYCLE_W, CYCLE_H);
  drawBike(g);

  const down = { x: BB.x + 3, y: BB.y + 1 };
  const up = { x: BB.x - 3, y: BB.y - 2 };
  const near = phase === 0 ? down : up;
  const far = phase === 0 ? up : down;

  // Perna distante
  drawLeg(g, far.x - 4, far.y - 9, far.x, far.y);
  // Tronco quase horizontal
  g.line(HIP.x, HIP.y, 33, 10, 2);
  g.line(33, 10, 37, 12); // braço esticado no guidão
  drawHead(g, 38, 11);
  // Perna próxima
  drawLeg(g, near.x - 1, near.y - 9, near.x, near.y);

  return sprite(g, [
    box(6, 22, 11, 6),
    box(36, 22, 11, 6),
    box(16, 10, 22, 6), // corpo abaixado
    box(35, 8, 9, 8), // cabeça
  ]);
}

/** Batida: ciclista caído no chão. */
function cyclistCrash(): Sprite {
  const g = new PixelGrid(56, 26);

  // Bicicleta caída à frente
  g.ring(38, 20, 5);
  g.ring(49, 17, 5);
  g.line(38, 20, 49, 17); // quadro no chão
  g.line(43, 18, 46, 22);

  // Ciclista sentado atrás, atordoado
  g.disc(10, 15, 2.5); // cabeça
  g.set(12, 13); // capacete torto
  g.set(13, 12);
  g.set(12, 16); // olho X
  g.set(11, 15);
  g.line(12, 18, 24, 20, 2); // tronco no chão
  g.line(24, 20, 31, 16, 2); // pernas p/ cima
  g.line(24, 20, 30, 23, 2);
  g.line(13, 18, 19, 13); // braço apoiado atrás

  // Estrelas de tontura
  g.set(5, 8);
  g.set(15, 6);
  g.set(9, 11);

  return sprite(g, [
    box(4, 11, 28, 10),
    box(36, 12, 19, 10),
  ]);
}

// ---------------------------------------------------------------------------
// Obstáculos
// ---------------------------------------------------------------------------

/** Cavalete zebrado (obra na pista). */
function cavalete(): Sprite {
  const g = new PixelGrid(22, 25);

  // Bandeira zebrada
  for (let y = 3; y <= 9; y++) {
    for (let x = 0; x < 22; x++) {
      if ((x + y) % 4 < 2) g.set(x, y);
    }
  }
  // Pernas em A
  g.line(3, 10, 8, 24);
  g.line(18, 10, 13, 24);
  // Pés
  g.rect(7, 23, 3, 1);
  g.rect(12, 23, 3, 1);

  return sprite(g, [
    box(0, 3, 22, 7),
    box(4, 11, 14, 13),
  ]);
}

/** Cone de trânsito (cidade). */
function cone(): Sprite {
  const g = new PixelGrid(14, 16);

  // Corpo cônico
  for (let y = 2; y <= 12; y++) {
    const half = Math.round((y - 2) * 0.45);
    g.rect(6 - half, y, half * 2 + 1, 1);
  }
  // Faixas refletivas (recorte)
  g.clearRect(4, 5, 6, 1);
  g.clearRect(3, 8, 8, 1);
  // Base
  g.rect(1, 13, 12, 2);

  return sprite(g, [
    box(3, 4, 9, 10),
  ]);
}

/** Espinho/mandacaru seco no chão (caatinga): pulo curto. */
function espinho(): Sprite {
  const g = new PixelGrid(26, 12);

  const spikes: Array<[number, number]> = [
    [4, 6],
    [10, 9],
    [15, 7],
    [21, 10],
  ];
  for (const [cx, h] of spikes) {
    for (let dy = 0; dy < h; dy++) {
      const half = Math.round((h - 1 - dy) / 2);
      g.rect(cx - half, 11 - dy, half * 2 + 1, 1);
    }
  }

  return sprite(g, [
    box(2, 3, 23, 9),
  ]);
}

/** Tatu (caatinga): obstáculo baixo, pulinho resolve. */
function tatu(phase: 0 | 1): Sprite {
  const g = new PixelGrid(26, 14);

  // Casco em cúpula
  g.disc(13, 8, 5.5);
  g.clearRect(0, 12, 26, 2);
  // Faixas do casco
  for (const x of [8, 13, 18]) {
    for (let y = 4; y <= 11; y++) g.unset(x, y);
    g.set(x, 4);
  }
  // Cabeça (voltada p/ a esquerda)
  g.disc(3, 10, 2.5);
  g.set(1, 10);
  g.set(1, 11);
  // Cauda
  g.line(19, 8, 25, 6);
  // Patinhas (2 quadros)
  const legs = phase === 0 ? [6, 10, 17] : [8, 12, 19];
  for (const x of legs) {
    g.set(x, 12);
    g.set(x, 13);
  }

  return sprite(g, [
    box(1, 5, 22, 8),
  ]);
}

/** Tronco de árvore caído (mata atlântica). */
function tronco(): Sprite {
  const g = new PixelGrid(34, 14);

  // Corpo do tronco
  g.rect(0, 4, 26, 10);
  // Topo irregular
  g.clearRect(3, 4, 3, 1);
  g.clearRect(12, 4, 2, 1);
  g.clearRect(20, 4, 2, 1);
  // Textura da casca (riscos)
  for (let x = 4; x < 24; x += 5) {
    g.clearRect(x, 7 + (x % 6 === 0 ? 1 : 0), 2, 1);
  }
  // Anéis da ponta
  g.disc(30, 9, 4.5);
  g.ring(30, 9, 2.5);

  return sprite(g, [
    box(0, 4, 33, 10),
  ]);
}

/** Onça (mata atlântica): corre ao encontro do ciclista (2 quadros). */
function onca(phase: 0 | 1): Sprite {
  const g = new PixelGrid(40, 18);

  // Corpo
  g.rect(10, 6, 18, 8);
  g.disc(20, 9, 6);
  // Cabeça (voltada p/ a esquerda)
  g.disc(8, 8, 4);
  g.set(5, 4);
  g.set(6, 3);
  g.set(9, 4);
  g.set(10, 3); // orelhas
  g.set(2, 8);
  g.set(3, 9); // focinho
  g.unset(6, 7); // olho
  // Cauda
  g.line(28, 7, 37, 3);
  // Manchas
  g.unset(15, 8);
  g.unset(20, 11);
  g.unset(24, 7);
  g.unset(18, 12);
  // Patas em galope (2 quadros)
  if (phase === 0) {
    g.line(11, 14, 9, 17);
    g.line(25, 14, 27, 17);
    g.line(16, 14, 17, 17);
    g.line(21, 14, 20, 17);
  } else {
    g.line(11, 14, 13, 17);
    g.line(25, 14, 23, 17);
    g.line(16, 14, 15, 17);
    g.line(21, 14, 22, 17);
  }

  return sprite(g, [
    box(2, 3, 34, 14),
  ]);
}

/** Buraco (asfalto esburacado). */
function buraco(): Sprite {
  const g = new PixelGrid(30, 10);

  // Borda irregular acima da linha do chão
  g.set(3, 1);
  g.set(4, 1);
  g.set(11, 0);
  g.set(12, 0);
  g.set(20, 1);
  g.set(21, 1);
  g.set(26, 1);

  // Vala
  g.rect(2, 2, 26, 8);
  g.unset(2, 2);
  g.unset(27, 2);
  g.unset(5, 9);
  g.unset(24, 9);

  // Pedrinhas dentro do buraco (buracos brancos p/ textura)
  g.unset(8, 5);
  g.unset(9, 6);
  g.unset(16, 4);
  g.unset(17, 7);
  g.unset(23, 5);

  return sprite(g, [
    box(2, 1, 26, 9),
  ]);
}

/** Carro estacionado (perfil, virado p/ a direita). */
function carro(): Sprite {
  const g = new PixelGrid(50, 24);

  // Rodas
  g.ring(11, 19, 3.5);
  g.ring(38, 19, 3.5);

  // Cabine
  g.rect(14, 4, 18, 5);
  g.line(32, 4, 38, 8); // parabrisa
  g.line(14, 4, 8, 8); // vidro traseiro
  // Janelas (recorte)
  g.clearRect(16, 5, 6, 3);
  g.clearRect(24, 5, 6, 3);

  // Capô e porta-malas
  g.rect(36, 8, 10, 2);
  g.rect(4, 8, 10, 2);

  // Carroceria
  g.rect(2, 10, 46, 6);

  // Farol e lanterna
  g.rect(45, 10, 3, 2);
  g.rect(2, 10, 3, 2);

  // Fresta da porta
  g.clearRect(21, 10, 1, 6);

  return sprite(g, [
    box(2, 4, 46, 12),
  ]);
}

/** Galho de árvore pendurado (obstáculo aéreo, como o pterodátilo). */
function galho(phase: 0 | 1): Sprite {
  const g = new PixelGrid(42, 18);
  const off = phase === 0 ? 0 : 1;

  // Galho principal descendo da direita p/ a esquerda
  g.line(40, 1, 10, 3, 2);
  g.line(10, 3, 2, 7, 2);

  // Folhas penduradas
  g.disc(6, 10 + off, 3);
  g.disc(13, 8 + off, 2);
  g.disc(19, 11 + off, 3);
  g.disc(26, 8 + off, 2);
  g.disc(31, 12 + off, 3);
  g.disc(36, 6 + off, 2);

  return sprite(g, [
    box(2, 2, 38, 12),
  ]);
}

/** Nuvem. */
function nuvem(): Sprite {
  const g = new PixelGrid(48, 15);
  g.disc(10, 9, 5);
  g.disc(22, 6, 6);
  g.disc(35, 9, 4);
  g.clearRect(0, 12, 48, 3);

  return sprite(g, []);
}

/** Pássaro voando na altura da cabeça (2 quadros de batida de asa). */
function passaro(phase: 0 | 1): Sprite {
  const g = new PixelGrid(26, 16);

  // Corpo e cabeça (voltado p/ a esquerda)
  g.disc(13, 8, 3.5);
  g.disc(8, 7, 2.5);
  // Bico
  g.set(4, 7);
  g.set(3, 8);
  g.set(4, 8);
  // Cauda
  g.line(16, 8, 23, 6);
  g.line(16, 9, 23, 10);
  // Olho
  g.unset(8, 7);

  if (phase === 0) {
    // Asa p/ cima
    g.disc(14, 3, 2);
    g.line(10, 5, 14, 2);
    g.set(17, 4);
  } else {
    // Asa p/ baixo
    g.disc(14, 13, 2);
    g.line(10, 11, 14, 14);
    g.set(17, 12);
  }

  return sprite(g, [
    box(2, 4, 22, 7), // corpo (na altura da cabeça de quem pedala em pé)
  ]);
}

/** Rampa: cunha p/ saltar (anda de (0,13) subindo até (35,0)). */
function rampa(): Sprite {
  const g = new PixelGrid(36, 14);
  for (let x = 0; x < 36; x++) {
    const top = 13 - Math.round((13 * x) / 35);
    g.rect(x, top, 1, 13 - top + 1);
  }
  // Listras claras p/ textura
  for (let x = 4; x < 36; x += 10) {
    const top = 13 - Math.round((13 * x) / 35);
    g.clearRect(x, top + 1, 1, 3);
  }

  return sprite(g, [
    box(0, 1, 34, 12), // zona de disparo do salto
  ]);
}

/** Cacto (cenário deserto). */
function cacto(): Sprite {
  const g = new PixelGrid(18, 30);
  g.rect(7, 5, 4, 25); // tronco
  g.set(7, 4);
  g.set(8, 4);
  g.set(9, 4); // topo arredondado
  // Braços
  g.rect(2, 10, 2, 9);
  g.rect(2, 10, 5, 2);
  g.rect(14, 15, 2, 8);
  g.rect(11, 15, 5, 2);

  return sprite(g, []);
}

/** Árvore (cenário mata). */
function arvore(): Sprite {
  const g = new PixelGrid(32, 38);
  g.rect(14, 24, 4, 14); // tronco
  g.disc(10, 18, 7);
  g.disc(20, 14, 8);
  g.disc(24, 20, 6);
  g.disc(14, 10, 7);
  g.clearRect(0, 30, 32, 8);

  return sprite(g, []);
}

/** Prédio A (cenário cidade). */
function predioA(): Sprite {
  const g = new PixelGrid(36, 64);
  g.rect(0, 4, 36, 60);
  g.line(17, 4, 17, 0); // antena
  for (let y = 9; y < 60; y += 9) {
    for (let x = 3; x < 33; x += 7) {
      g.clearRect(x, y, 4, 5); // janelas
    }
  }

  return sprite(g, []);
}

/** Prédio B (cenário cidade). */
function predioB(): Sprite {
  const g = new PixelGrid(26, 44);
  g.rect(0, 4, 26, 40);
  for (let y = 9; y < 38; y += 9) {
    for (let x = 3; x < 23; x += 7) {
      g.clearRect(x, y, 4, 5);
    }
  }

  return sprite(g, []);
}

/** Sol (cenário deserto). */
function sol(): Sprite {
  const g = new PixelGrid(18, 18);
  g.ring(9, 9, 4);
  g.set(9, 9);
  // Raios
  g.set(9, 0);
  g.set(9, 17);
  g.set(0, 9);
  g.set(17, 9);
  g.set(3, 3);
  g.set(15, 3);
  g.set(3, 15);
  g.set(15, 15);

  return sprite(g, []);
}

/** Dar o grau: empinando com a roda traseira (2 quadros de pedal). */
function cyclistWheelie(phase: 0 | 1): Sprite {
  const g = new PixelGrid(CYCLE_W, CYCLE_H);

  // Roda traseira no chão
  g.ring(REAR.x, REAR.y, 5);
  g.set(REAR.x, REAR.y);
  g.set(REAR.x - 2, REAR.y - 2);
  g.set(REAR.x + 2, REAR.y + 2);

  // Bike empinada
  const bb = { x: 24, y: 21 };
  const front = { x: 40, y: 9 };
  const seat = { x: 17, y: 11 };
  const head = { x: 31, y: 12 };
  g.line(bb.x, bb.y, seat.x, seat.y);
  g.line(seat.x, seat.y, head.x, head.y);
  g.line(bb.x, bb.y, head.x, head.y + 3);
  g.line(bb.x, bb.y, REAR.x, REAR.y);
  g.line(seat.x, seat.y, REAR.x, REAR.y);
  g.line(head.x, head.y, head.x, head.y + 3);
  g.line(head.x, head.y + 3, front.x, front.y);

  // Roda dianteira no ar
  g.ring(front.x, front.y, 5);
  g.set(front.x, front.y);
  g.set(front.x - 2, front.y - 2);
  g.set(front.x + 2, front.y + 2);

  // Selim e guidão
  g.rect(11, 10, 7, 2);
  g.set(16, 11);
  g.set(head.x, head.y - 1);
  g.set(head.x + 1, head.y - 2);
  g.set(head.x + 2, head.y - 2);
  g.set(head.x + 3, head.y - 1);

  // Ciclista inclinado p/ trás
  const hip = { x: 13, y: 9 };
  g.line(hip.x, hip.y, 22, 3, 2); // tronco
  drawHead(g, 26, 3);
  g.line(22, 3, 28, 6); // braço
  g.line(28, 6, 33, 8);

  // Pernas
  const down = { x: bb.x + 3, y: bb.y + 1 };
  const up = { x: bb.x - 3, y: bb.y - 2 };
  const near = phase === 0 ? down : up;
  const far = phase === 0 ? up : down;
  g.line(hip.x, hip.y, far.x - 3, far.y - 6, 2);
  g.line(far.x - 3, far.y - 6, far.x, far.y, 2);
  g.set(far.x, far.y);
  g.line(hip.x, hip.y, near.x - 1, near.y - 8, 2);
  g.line(near.x - 1, near.y - 8, near.x, near.y, 2);
  g.set(near.x, near.y);

  return sprite(g, [
    box(6, 22, 11, 6), // roda traseira
    box(35, 4, 11, 6), // roda dianteira no ar
    box(10, 1, 28, 12), // corpo
  ]);
}

// ---------------------------------------------------------------------------
// Fonte de pixels (placar)
// ---------------------------------------------------------------------------

/** Dígitos 3x5. */
export const DIGITS: Record<string, string[]> = {
  "0": ["111", "101", "101", "101", "111"],
  "1": ["010", "110", "010", "010", "111"],
  "2": ["111", "001", "111", "100", "111"],
  "3": ["111", "001", "011", "001", "111"],
  "4": ["101", "101", "111", "001", "001"],
  "5": ["111", "100", "111", "001", "111"],
  "6": ["111", "100", "111", "101", "111"],
  "7": ["111", "001", "010", "010", "010"],
  "8": ["111", "101", "111", "101", "111"],
  "9": ["111", "101", "111", "001", "111"],
  H: ["101", "101", "111", "101", "101"],
  I: ["111", "010", "010", "010", "111"],
};

// ---------------------------------------------------------------------------
// Sprites exportados
// ---------------------------------------------------------------------------

export const SPRITES = {
  ciclistaIdle: cyclistRide(0),
  ciclistaRide: [cyclistRide(0), cyclistRide(1)],
  ciclistaJump: cyclistJump(),
  ciclistaDuck: [cyclistDuck(0), cyclistDuck(1)],
  ciclistaWheelie: [cyclistWheelie(0), cyclistWheelie(1)],
  ciclistaCrash: cyclistCrash(),
  cavalete: cavalete(),
  cone: cone(),
  buraco: buraco(),
  espinho: espinho(),
  tatu: [tatu(0), tatu(1)],
  tronco: tronco(),
  onca: [onca(0), onca(1)],
  carro: carro(),
  galho: [galho(0), galho(1)],
  passaro: [passaro(0), passaro(1)],
  rampa: rampa(),
  cacto: cacto(),
  arvore: arvore(),
  predioA: predioA(),
  predioB: predioB(),
  sol: sol(),
  nuvem: nuvem(),
} as const;

export type ObstacleSpriteKey =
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

export type BackdropSpriteKey = "cacto" | "arvore" | "predioA" | "predioB";
