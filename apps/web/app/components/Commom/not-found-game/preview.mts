/**
 * Renderiza os sprites em uma imagem de contato (PNG) p/ validação visual.
 * Uso: node preview.mts  (Node >= 23 roda TS nativamente)
 */
import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { SPRITES, type PixelGrid, type Sprite } from "./sprites.ts";

// --- minimal PNG encoder ----------------------------------------------------
const crcTable: number[] = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}
function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = Buffer.alloc(8 + data.length + 4);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  out.set(data, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), Buffer.from(data)])), 8 + data.length);
  return out;
}
function encodePNG(pixels: Uint8Array, w: number, h: number): Uint8Array {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0; // filtro none
    Buffer.from(pixels.subarray(y * w * 4, (y + 1) * w * 4)).copy(raw, y * (w * 4 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", new Uint8Array(0)),
  ]);
}

// --- render -----------------------------------------------------------------
const SCALE = 4;
const PAD = 8;
type Entry = { name: string; sprite: Sprite; color: [number, number, number] };

const entries: Entry[] = [
  { name: "ciclistaIdle", sprite: SPRITES.ciclistaIdle, color: [83, 83, 83] },
  { name: "ciclistaRide0", sprite: SPRITES.ciclistaRide[0], color: [83, 83, 83] },
  { name: "ciclistaRide1", sprite: SPRITES.ciclistaRide[1], color: [83, 83, 83] },
  { name: "ciclistaJump", sprite: SPRITES.ciclistaJump, color: [83, 83, 83] },
  { name: "ciclistaDuck0", sprite: SPRITES.ciclistaDuck[0], color: [83, 83, 83] },
  { name: "ciclistaDuck1", sprite: SPRITES.ciclistaDuck[1], color: [83, 83, 83] },
  { name: "ciclistaWheelie0", sprite: SPRITES.ciclistaWheelie[0], color: [83, 83, 83] },
  { name: "ciclistaWheelie1", sprite: SPRITES.ciclistaWheelie[1], color: [83, 83, 83] },
  { name: "ciclistaCrash", sprite: SPRITES.ciclistaCrash, color: [83, 83, 83] },
  { name: "cavalete", sprite: SPRITES.cavalete, color: [83, 83, 83] },
  { name: "cone", sprite: SPRITES.cone, color: [83, 83, 83] },
  { name: "buraco", sprite: SPRITES.buraco, color: [83, 83, 83] },
  { name: "espinho", sprite: SPRITES.espinho, color: [83, 83, 83] },
  { name: "tatu0", sprite: SPRITES.tatu[0], color: [83, 83, 83] },
  { name: "tatu1", sprite: SPRITES.tatu[1], color: [83, 83, 83] },
  { name: "tronco", sprite: SPRITES.tronco, color: [83, 83, 83] },
  { name: "onca0", sprite: SPRITES.onca[0], color: [83, 83, 83] },
  { name: "onca1", sprite: SPRITES.onca[1], color: [83, 83, 83] },
  { name: "carro", sprite: SPRITES.carro, color: [83, 83, 83] },
  { name: "galho0", sprite: SPRITES.galho[0], color: [83, 83, 83] },
  { name: "galho1", sprite: SPRITES.galho[1], color: [83, 83, 83] },
  { name: "passaro0", sprite: SPRITES.passaro[0], color: [83, 83, 83] },
  { name: "passaro1", sprite: SPRITES.passaro[1], color: [83, 83, 83] },
  { name: "rampa", sprite: SPRITES.rampa, color: [83, 83, 83] },
  { name: "cacto", sprite: SPRITES.cacto, color: [83, 83, 83] },
  { name: "arvore", sprite: SPRITES.arvore, color: [83, 83, 83] },
  { name: "predioA", sprite: SPRITES.predioA, color: [83, 83, 83] },
  { name: "predioB", sprite: SPRITES.predioB, color: [83, 83, 83] },
  { name: "sol", sprite: SPRITES.sol, color: [83, 83, 83] },
  { name: "nuvem", sprite: SPRITES.nuvem, color: [83, 83, 83] },
];

// Layout: uma linha por sprite, todos alinhados pela base.
let width = 0;
for (const e of entries) width = Math.max(width, e.sprite.grid.w * SCALE + PAD * 2);
const rowH = (g: PixelGrid) => g.h * SCALE + PAD * 2;
let height = 0;
for (const e of entries) height += rowH(e.sprite.grid);

const px = new Uint8Array(width * height * 4);
function put(x: number, y: number, c: [number, number, number], a: number) {
  if (x < 0 || y < 0 || x >= width || y >= height) return;
  const i = (y * width + x) * 4;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
  px[i + 3] = a;
}

let y0 = 0;
const lines: Array<{ name: string; y: number }> = [];
for (const e of entries) {
  const g = e.sprite.grid;
  const x0 = PAD;
  const base = y0 + PAD + g.h * SCALE;
  lines.push({ name: e.name, y: base });
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      if (!g.get(x, y)) continue;
      for (let sy = 0; sy < SCALE; sy++)
        for (let sx = 0; sx < SCALE; sx++) put(x0 + x * SCALE + sx, base - g.h * SCALE + y * SCALE + sy, e.color, 255);
    }
  }
  // hitboxes em vermelho
  for (const b of e.sprite.boxes) {
    for (let x = 0; x < b.w * SCALE; x++) {
      put(x0 + b.x * SCALE + x, base - (g.h - b.y) * SCALE, [255, 0, 0], 120);
      put(x0 + b.x * SCALE + x, base - (g.h - b.y - b.h) * SCALE - 1, [255, 0, 0], 120);
    }
    for (let y = 0; y < b.h * SCALE; y++) {
      put(x0 + b.x * SCALE, base - (g.h - b.y) * SCALE + y, [255, 0, 0], 120);
      put(x0 + (b.x + b.w) * SCALE - 1, base - (g.h - b.y) * SCALE + y, [255, 0, 0], 120);
    }
  }
  // linha do chão
  for (let x = 0; x < width; x++) put(x, base + 1, [200, 200, 200], 255);
  y0 += rowH(g);
}

console.log("dims:", width, height, Number.isNaN(width), Number.isNaN(height));
const outPath = fileURLToPath(new URL("./sprites-preview.png", import.meta.url));
writeFileSync(outPath, encodePNG(px, width, height));
console.log(`ok: ${width}x${height} -> ${outPath}`);
for (const l of lines) console.log(`${l.name}: base y=${l.y}`);
