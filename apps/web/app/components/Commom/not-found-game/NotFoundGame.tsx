import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { NotFoundGame as Game, type ScenarioId } from "./engine";

const SCENARIOS: Array<{ id: ScenarioId; label: string }> = [
  { id: "caatinga", label: "🌵 Caatinga" },
  { id: "mata", label: "🌳 Mata Atlântica" },
  { id: "cidade", label: "🏙️ Cidade" },
];

/**
 * Jogo do 404: endless runner do ciclista (estilo dinossauro do Chrome).
 * Monta apenas no cliente (useEffect) — SSR-safe.
 */
export function NotFoundGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);

  const [scenario, setScenario] = useState<ScenarioId>("caatinga");
  const [started, setStarted] = useState(false);
  const [crashed, setCrashed] = useState(false);
  const [finalScore, setFinalScore] = useState(0);
  const [highScore, setHighScore] = useState(0);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const game = new Game(canvas, {
      onStart: () => setStarted(true),
      onGameOver: (score, hi) => {
        setCrashed(true);
        setFinalScore(score);
        setHighScore(hi);
      },
      // qualquer reinício (espaço, Enter, botões) limpa o overlay de game over
      onRestart: () => setCrashed(false),
    });
    gameRef.current = game;
    setMuted(game.muted);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) {
        return;
      }
      if (e.code === "Space" || e.code === "ArrowUp") {
        e.preventDefault();
        if (!e.repeat) game.press();
      } else if (e.code === "ArrowDown") {
        e.preventDefault();
        game.setDuck(true);
      } else if (e.code === "ArrowRight") {
        e.preventDefault();
        game.setForward(true);
      } else if (e.code === "ArrowLeft") {
        e.preventDefault();
        game.setWheelie(true);
      } else if (e.code === "Enter" && !e.repeat) {
        e.preventDefault();
        game.press();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "ArrowUp") {
        game.release();
      } else if (e.code === "ArrowDown") {
        game.setDuck(false);
      } else if (e.code === "ArrowRight") {
        game.setForward(false);
      } else if (e.code === "ArrowLeft") {
        game.setWheelie(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      game.destroy();
      gameRef.current = null;
    };
  }, []);

  // Troca de cenário a qualquer momento
  useEffect(() => {
    gameRef.current?.setScenario(scenario);
  }, [scenario]);

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    gameRef.current?.press();
  }, []);

  const handlePointerUp = useCallback(() => {
    gameRef.current?.release();
  }, []);

  /** Botão de segurar: devolve handlers pointerdown/up. */
  const holdHandlers = useCallback(
    (down: () => void, up: () => void) => ({
      onPointerDown: (e: React.PointerEvent) => {
        e.preventDefault();
        down();
      },
      onPointerUp: up,
      onPointerLeave: up,
      onPointerCancel: up,
    }),
    [],
  );

  const handleRestart = useCallback(() => {
    gameRef.current?.press(); // reinicia quando está caído (onRestart limpa o overlay)
  }, []);

  const handleToggleSound = useCallback(() => {
    const game = gameRef.current;
    if (game) setMuted(game.toggleSound());
  }, []);

  const btnDown =
    "flex items-center justify-center gap-1.5 rounded-md border py-2.5 select-none transition-colors active:bg-gray-100";

  return (
    <div className="w-full select-none">
      {/* Cenário + som */}
      <div className="mb-2 flex items-center justify-between">
        <div className="flex gap-1.5" role="group" aria-label="Escolher cenário">
          {SCENARIOS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setScenario(s.id)}
              aria-pressed={scenario === s.id}
              className={`rounded-full border px-3 py-1 text-sm transition-colors ${
                scenario === s.id
                  ? "border-[#535353] text-[#535353]"
                  : "border-gray-200 text-gray-400 hover:border-gray-400 hover:text-gray-500"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={handleToggleSound}
          aria-label={muted ? "Ativar som do jogo" : "Silenciar som do jogo"}
          className="p-1 text-gray-400 transition-colors hover:text-gray-600"
        >
          {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
        </button>
      </div>

      <div className="relative">
        <canvas
          ref={canvasRef}
          role="application"
          aria-label="Jogo do ciclista: acelere para saltar nas rampas (dá um 360), pule cones, cavaletes, buracos, onças, tatus, troncos, espinhos e carros, e abaixe para passar sob os pássaros"
          className="block w-full cursor-pointer [image-rendering:pixelated]"
          style={{ aspectRatio: "600 / 150" }}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        />

        {/* Game over */}
        {crashed && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-white/85">
            <p className="text-lg font-semibold tracking-[0.3em] text-[#535353]">VOCÊ BATEU!</p>
            <p className="text-sm text-[#535353]">
              {finalScore} {highScore > 0 && <span className="text-gray-400">· recorde {highScore}</span>}
            </p>
            <button
              type="button"
              onClick={handleRestart}
              className="mt-1 flex items-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-[#535353] transition-colors hover:border-ameciclo hover:text-ameciclo"
            >
              <RotateCcw className="size-4" />
              Pedalar de novo
            </button>
          </div>
        )}
      </div>

      {/* Dica inicial */}
      {!started && !crashed && (
        <p className="mt-2 text-center text-sm text-gray-400">
          Pressione{" "}
          <kbd className="rounded border border-gray-300 bg-gray-100 px-1 font-mono text-xs">espaço</kbd> ou
          toque para pedalar
        </p>
      )}

      {/* Controles na tela (segurar p/ manter) */}
      <div className="mt-3 grid grid-cols-4 gap-2">
        <button
          type="button"
          aria-label="Dar o grau (empinar)"
          className={`${btnDown} border-gray-300 bg-white text-[#535353]`}
          {...holdHandlers(
            () => gameRef.current?.setWheelie(true),
            () => gameRef.current?.setWheelie(false),
          )}
        >
          <ArrowLeft className="size-4" />
          Grau
        </button>
        <button
          type="button"
          aria-label="Acelerar"
          className={`${btnDown} border-gray-300 bg-white text-[#535353]`}
          {...holdHandlers(
            () => gameRef.current?.setForward(true),
            () => gameRef.current?.setForward(false),
          )}
        >
          <ArrowRight className="size-4" />
          Acelerar
        </button>
        <button
          type="button"
          aria-label="Abaixar"
          className={`${btnDown} border-gray-300 bg-white text-[#535353]`}
          {...holdHandlers(
            () => gameRef.current?.setDuck(true),
            () => gameRef.current?.setDuck(false),
          )}
        >
          <ArrowDown className="size-4" />
          Abaixar
        </button>
        <button
          type="button"
          aria-label="Pular"
          className={`${btnDown} border-ameciclo bg-ameciclo text-white`}
          {...holdHandlers(
            () => gameRef.current?.press(),
            () => gameRef.current?.release(),
          )}
        >
          <ArrowUp className="size-4" />
          Pular
        </button>
      </div>

      {/* Legenda de teclado */}
      <p className="mt-2 hidden text-center text-xs text-gray-400 sm:block">
        <kbd className="font-mono">←</kbd> grau · <kbd className="font-mono">→</kbd> acelera ·{" "}
        <kbd className="font-mono">↑</kbd>/<kbd className="font-mono">espaço</kbd> pula ·{" "}
        <kbd className="font-mono">↓</kbd> abaixa
      </p>
    </div>
  );
}

export default NotFoundGame;
