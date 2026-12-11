import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { NotFoundGame as Game } from "./engine";

/**
 * Jogo do 404: endless runner do ciclista (estilo dinossauro do Chrome).
 * Monta apenas no cliente (useEffect) — SSR-safe.
 */
export function NotFoundGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);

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

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    gameRef.current?.press();
  }, []);

  const handlePointerUp = useCallback(() => {
    gameRef.current?.release();
  }, []);

  const handleDuckDown = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    gameRef.current?.setDuck(true);
  }, []);

  const handleDuckUp = useCallback(() => {
    gameRef.current?.setDuck(false);
  }, []);

  const handleRestart = useCallback(() => {
    gameRef.current?.press(); // reinicia quando está caído
    setCrashed(false);
  }, []);

  const handleToggleSound = useCallback(() => {
    const game = gameRef.current;
    if (game) setMuted(game.toggleSound());
  }, []);

  return (
    <div className="w-full select-none">
      <div className="relative">
        <canvas
          ref={canvasRef}
          role="application"
          aria-label="Jogo do ciclista: pule os cavaletes, buracos e carros e abaixe para passar sob os galhos"
          className="block w-full cursor-pointer [image-rendering:pixelated]"
          style={{ aspectRatio: "600 / 150" }}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        />

        {/* Recorde + botão de som */}
        <button
          type="button"
          onClick={handleToggleSound}
          aria-label={muted ? "Ativar som do jogo" : "Silenciar som do jogo"}
          className="absolute -top-7 right-0 p-1 text-gray-400 hover:text-gray-600 transition-colors"
        >
          {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
        </button>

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
              className="mt-1 flex items-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm text-[#535353] hover:border-ameciclo hover:text-ameciclo transition-colors"
            >
              <RotateCcw className="size-4" />
              Pedalar de novo
            </button>
          </div>
        )}
      </div>

      {/* Dicas de teclado */}
      {!started && !crashed && (
        <p className="mt-2 text-center text-sm text-gray-400">
          Pressione <kbd className="rounded border border-gray-300 bg-gray-100 px-1 font-mono text-xs">espaço</kbd> ou
          toque para pedalar
        </p>
      )}
      {started && !crashed && (
        <p className="mt-2 hidden pointer-coarse:block text-center text-xs text-gray-400">
          Use os botões abaixo
        </p>
      )}

      {/* Controles de toque (mobile) */}
      <div className="mt-3 hidden pointer-coarse:flex gap-3">
        <button
          type="button"
          aria-label="Pular"
          className="flex flex-1 items-center justify-center gap-2 rounded-md border border-gray-300 bg-white py-3 text-sm font-medium text-[#535353] active:bg-gray-100"
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          <ArrowUp className="size-5" />
          Pular
        </button>
        <button
          type="button"
          aria-label="Abaixar"
          className="flex flex-1 items-center justify-center gap-2 rounded-md border border-gray-300 bg-white py-3 text-sm font-medium text-[#535353] active:bg-gray-100"
          onPointerDown={handleDuckDown}
          onPointerUp={handleDuckUp}
          onPointerLeave={handleDuckUp}
          onPointerCancel={handleDuckUp}
        >
          <ArrowDown className="size-5" />
          Abaixar
        </button>
      </div>
    </div>
  );
}

export default NotFoundGame;
