/** Renderiza os sprites como ASCII art no terminal p/ validação visual. */
import { SPRITES, type PixelGrid } from "./sprites.ts";

function ascii(g: PixelGrid, title: string): string {
  const lines: string[] = [`${title} (${g.w}x${g.h})`];
  for (let y = 0; y < g.h; y++) {
    let row = "";
    for (let x = 0; x < g.w; x++) row += g.get(x, y) ? "██" : "··";
    lines.push(row);
  }
  return lines.join("\n");
}

const out: string[] = [];
for (const [name, v] of Object.entries(SPRITES)) {
  const arr = Array.isArray(v) ? v : [v];
  arr.forEach((s, i) => {
    out.push(ascii(s.grid, arr.length > 1 ? `${name}[${i}]` : name));
  });
}
console.log(out.join("\n\n"));
