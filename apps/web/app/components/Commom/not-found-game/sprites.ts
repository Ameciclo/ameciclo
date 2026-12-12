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
    const steps = Math.max(1, Math.abs(x1 - x0), Math.abs(y1 - y0));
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
type P = [number, number];
function path(g: PixelGrid, points: P[], t = 1): void {
  for (let i = 1; i < points.length; i++) g.line(...points[i-1], ...points[i], t);
}
function poly(g: PixelGrid, points: P[]): void {
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
    let inside = false;
    for (let i=0,j=points.length-1;i<points.length;j=i++) {
      const [a,b]=points[i], [c,d]=points[j];
      if ((b>y)!==(d>y) && x < (c-a)*(y-b)/(d-b)+a) inside=!inside;
    }
    if (inside) g.set(x,y);
  }
  path(g,[...points,points[0]]);
}
// Marcadores de raio alternam 45 graus, com as rodas fora de fase.
function wheel(g: PixelGrid, x:number,y:number, phase=0): void {
  g.ring(x,y,7,1.5); g.disc(x,y,1);
  const angle=phase*Math.PI/4;
  for(const offset of [0, Math.PI/2, Math.PI]) {
    const t=angle+offset;
    g.set(x+Math.round(4*Math.cos(t)),y+Math.round(4*Math.sin(t)));
  }
}
// Boné com aba frontal e cabelo preso, animado pelo vento.
function head(g: PixelGrid,x:number,y:number,phase=0): void {
  poly(g,[[x-3,y-1],[x+2,y-1],[x+3,y+1],[x+1,y+3],[x-2,y+2]]);
  g.unset(x+1,y);
  poly(g,[[x-4,y-2],[x-3,y-4],[x+1,y-4],[x+3,y-3],[x+3,y-2]]);
  g.rect(x-3,y-2,9,1);
  path(g,[[x-3,y],[x-6,y-1],[x-9,y+phase],[x-12,y+1+phase]],2);
}
function rider(phase:0|1, pose:'ride'|'jump'|'duck'|'wheelie'): Sprite {
  const g=new PixelGrid(CYCLE_W,CYCLE_H);
  const raised=pose==='wheelie';
  const rear:P=[10,26], front:P=raised?[37,12]:[41,26];
  const bb:P=raised?[23,21]:[25,26], seat:P=raised?[15,12]:[20,15], stem:P=raised?[29,8]:[35,15];
  const hand:P=raised?[32,5]:[39,12];
  wheel(g,...rear,phase); wheel(g,...front,phase+1);
  path(g,[rear,seat,bb,rear]); path(g,[seat,stem,[stem[0]+1,stem[1]+3],bb]);
  path(g,[front,[stem[0]+1,stem[1]+3],stem,[stem[0],stem[1]-3],hand]);
  g.rect(seat[0]-4,seat[1]-2,7,2); g.disc(...bb,2);
  const hip:P=[seat[0]-1,seat[1]-3];
  const shoulder:P=raised?[17,5]:pose==='duck'?[33,10]:pose==='jump'?[29,7]:[30,7];
  const h:P=raised?[21,4]:pose==='duck'?[38,9]:[34,4];
  const feet:P[]=pose==='jump'?[[bb[0]-4,bb[1]],[bb[0]+4,bb[1]]]:[[bb[0]-3,bb[1]-3],[bb[0]+3,bb[1]+3]];
  if(phase) feet.reverse();
  const leg=(foot:P,near:boolean)=>{const knee:P=[hip[0]+(near?9:6),Math.round((hip[1]+foot[1])/2)-2]; path(g,[hip,knee,foot],near?2:1); g.rect(foot[0]-1,foot[1],4,1);};
  leg(feet[0],false);
  poly(g,[[hip[0]-2,hip[1]-1],[shoulder[0]-2,shoulder[1]-2],[shoulder[0]+2,shoulder[1]+1],[hip[0]+3,hip[1]+3],[hip[0]-2,hip[1]+2]]);
  path(g,[shoulder,[hand[0]-5,hand[1]+4],hand],2); head(g,...h,phase); leg(feet[1],true);
  return sprite(g,[box(3,19,15,14),raised?box(30,5,15,14):box(34,19,15,14),raised?box(12,1,20,15):pose==='duck'?box(17,7,24,9):box(17,6,22,12),...(raised?[]:[pose==='duck'?box(35,5,8,8):box(31,0,8,8)])]);
}
function cyclistRide(p:0|1){return rider(p,'ride');}
function cyclistJump(){return rider(0,'jump');}
function cyclistDuck(p:0|1){return rider(p,'duck');}
function cyclistWheelie(p:0|1){return rider(p,'wheelie');}
function cyclistCrash():Sprite {
 const g=new PixelGrid(56,26); wheel(g,36,18); wheel(g,49,14); path(g,[[36,18],[41,9],[49,14],[43,20],[36,18],[49,14]]); path(g,[[41,9],[38,8]]); head(g,13,17); path(g,[[10,20],[20,22],[26,16],[30,20]],3); path(g,[[20,22],[29,24],[32,23]],2); path(g,[[12,20],[17,15],[21,16]],2); for(const [x,y] of [[5,5],[15,8],[23,3]]){g.line(x-1,y,x+1,y);g.line(x,y-1,x,y+1);} return sprite(g,[box(4,11,28,14),box(29,7,26,18)]);
}
function cavalete():Sprite {const g=new PixelGrid(22,25);g.rect(0,3,22,9);for(let y=4;y<11;y++)for(let x=1;x<21;x++)if((x+y)%7<3)g.unset(x,y);path(g,[[5,12],[2,24]],2);path(g,[[16,12],[19,24]],2);g.rect(1,24,5,1);g.rect(16,24,5,1);return sprite(g,[box(0,3,22,9),box(2,12,18,13)]);}
function cone():Sprite {const g=new PixelGrid(14,16);poly(g,[[6,1],[7,1],[11,12],[2,12]]);g.clearRect(5,5,4,2);g.clearRect(3,10,8,1);g.rect(1,13,12,3);return sprite(g,[box(3,4,9,10)]);}
function buraco():Sprite {const g=new PixelGrid(30,10);poly(g,[[0,3],[5,2],[8,0],[13,2],[19,1],[23,3],[29,2],[25,7],[20,9],[9,8],[4,6]]);path(g,[[4,3],[10,4],[17,3],[23,4]]);for(const [x,y] of [[6,4],[10,5],[11,5],[18,4],[22,5],[15,7]])g.unset(x,y);return sprite(g,[box(2,1,26,9)]);}
function espinho():Sprite {const g=new PixelGrid(26,12);for(const [x,h] of [[3,7],[9,11],[15,8],[22,10]]){poly(g,[[x-3,11],[x-1,6],[x,h===11?0:11-h],[x+2,7],[x+3,11]]);g.unset(x,9);}g.rect(1,11,24,1);return sprite(g,[box(2,3,23,9)]);}
function tatu(p:0|1):Sprite {const g=new PixelGrid(26,14);poly(g,[[5,9],[7,5],[10,3],[16,3],[20,6],[21,10],[18,11],[7,11]]);poly(g,[[0,10],[4,7],[7,8],[7,11],[2,12]]);g.set(4,6);g.unset(3,9);for(const x of [10,13,16]){g.unset(x,4);g.unset(x-1,5);g.clearRect(x-1,6,1,4);}path(g,[[20,9],[23,10],[25,8]]);for(const x of p?[7,12,19]:[5,10,17])path(g,[[x,11],[x+1,13],[x-1,13]]);return sprite(g,[box(1,5,22,8)]);}
function tronco():Sprite {const g=new PixelGrid(34,14);poly(g,[[1,4],[8,3],[15,4],[25,2],[30,4],[33,7],[33,11],[30,13],[2,13],[0,10]]);for(const [x,y,w] of [[3,6,12],[16,5,8],[5,10,9],[16,9,8]])g.clearRect(x,y,w,1);g.clearRect(26,4,5,8);g.ring(29,8,4,1);g.ring(29,8,2,1);return sprite(g,[box(0,4,33,10)]);}
function onca(p:0|1):Sprite {const g=new PixelGrid(40,18);poly(g,[[2,7],[4,4],[6,4],[6,2],[8,2],[10,5],[13,6],[19,5],[27,5],[30,8],[28,12],[22,13],[15,11],[10,13],[6,11],[2,10],[0,9]]);g.unset(4,7);g.unset(2,10);path(g,[[28,7],[33,5],[37,2],[39,3]],2);for(const [x,y] of [[12,8],[16,6],[18,10],[22,7],[25,10],[27,7]]){g.unset(x,y);g.unset(x+1,y+1);}const legs:P[][]=p?[[[10,11],[15,14],[12,17]],[[14,11],[10,14],[7,15]],[[25,11],[20,15],[23,17]],[[28,10],[32,13],[34,16]]]:[[[10,11],[5,15],[2,16]],[[14,11],[17,14],[15,17]],[[25,11],[29,15],[33,17]],[[28,11],[23,14],[21,17]]];for(const l of legs)path(g,l,2);return sprite(g,[box(2,3,34,14)]);}
function carro():Sprite {const g=new PixelGrid(50,24);poly(g,[[1,12],[5,9],[12,8],[17,3],[30,3],[37,8],[45,9],[48,12],[48,17],[43,19],[4,19],[1,17]]);poly(g,[[15,8],[18,4],[23,4],[23,8]]);for(let y=5;y<=8;y++)for(let x=15;x<=22;x++)if(x>=19-(y-4))g.unset(x,y);for(let y=5;y<=8;y++)for(let x=25;x<=35;x++)if(x<=30+(y-4))g.unset(x,y);g.clearRect(24,10,1,7);g.clearRect(27,11,4,1);g.clearRect(44,11,4,2);g.clearRect(2,11,3,2);for(const x of [11,38]){for(let y=14;y<24;y++)for(let a=x-5;a<=x+5;a++)if((a-x)**2+(y-19)**2<=25)g.unset(a,y);g.disc(x,19,4);g.clearRect(x-1,18,3,3);g.set(x,19);}return sprite(g,[box(2,4,46,12)]);}
function galho(p:0|1):Sprite {const g=new PixelGrid(42,18);path(g,[[41,1],[30,3],[17,3],[4,7],[0,7]],3);for(const [x,y] of [[6,8],[14,6],[22,9],[30,6],[36,8]]){path(g,[[x,y-4],[x,y+2+p]]);poly(g,[[x,y],[x-3,y+3+p],[x-2,y+6+p],[x+1,y+5+p],[x+3,y+1]]);g.unset(x,y+3+p);}return sprite(g,[box(2,2,38,12)]);}
function passaro(p:0|1):Sprite {const g=new PixelGrid(26,16);poly(g,[[1,8],[5,6],[7,4],[10,5],[13,7],[19,7],[25,4],[22,9],[25,10],[17,11],[11,11],[6,9]]);g.unset(7,6);if(p)poly(g,[[10,8],[15,10],[20,15],[16,14],[13,15],[10,11]]);else poly(g,[[10,8],[12,3],[19,0],[18,3],[22,2],[17,7],[14,9]]);return sprite(g,[box(2,4,22,7)]);}
function rampa():Sprite {const g=new PixelGrid(36,14);for(let x=0;x<36;x++){const y=13-Math.round(13*x/35);g.rect(x,y,1,14-y);}for(let x=10;x<34;x+=7){const y=13-Math.round(13*x/35);for(let j=0;j<5;j++)g.unset(x-j,y+3+j);}return sprite(g,[box(0,1,34,12)]);}
function cacto():Sprite {const g=new PixelGrid(18,30);g.rect(7,3,5,27);g.rect(8,1,3,2);path(g,[[8,18],[3,18],[3,9]],3);path(g,[[11,23],[15,23],[15,13]],3);g.set(3,7);g.set(15,11);for(let y=5;y<29;y+=4)g.unset(9,y);return sprite(g,[]);}
function arvore():Sprite {const g=new PixelGrid(32,38);poly(g,[[13,37],[14,23],[8,17],[11,16],[16,22],[22,15],[24,17],[18,25],[19,37]]);for(const [x,y,r] of [[7,17,6],[12,9,7],[21,9,8],[25,17,6],[17,19,8]])g.disc(x,y,r);for(const [x,y] of [[5,15],[10,7],[16,12],[23,6],[26,17],[13,21],[21,20]])g.clearRect(x,y,2,1);return sprite(g,[]);}
function predioA():Sprite {const g=new PixelGrid(36,64);g.rect(2,8,32,56);g.rect(6,4,24,5);g.rect(15,1,2,4);g.rect(0,10,36,2);for(let y=15;y<55;y+=8)for(let x=5;x<31;x+=7)g.clearRect(x,y,4,5);g.clearRect(14,55,8,9);return sprite(g,[]);}
function predioB():Sprite {const g=new PixelGrid(26,44);g.rect(1,8,24,36);g.rect(0,6,26,3);g.rect(4,3,18,3);for(let y=12;y<35;y+=8)for(let x=4;x<23;x+=7){g.clearRect(x,y,4,5);g.clearRect(x-1,y+5,6,1);}g.clearRect(10,36,6,8);return sprite(g,[]);}
function sol():Sprite {const g=new PixelGrid(18,18);g.ring(9,9,4,1.5);for(const [x,y,xx,yy] of [[9,0,9,2],[9,15,9,17],[0,9,2,9],[15,9,17,9],[2,2,4,4],[14,14,16,16],[2,16,4,14],[14,4,16,2]])g.line(x,y,xx,yy);return sprite(g,[]);}
function nuvem():Sprite {const g=new PixelGrid(48,15);for(const [x,y,r] of [[8,10,5],[16,7,6],[24,5,5],[32,8,6],[40,10,4]])g.disc(x,y,r);g.clearRect(0,13,48,2);return sprite(g,[]);}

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
