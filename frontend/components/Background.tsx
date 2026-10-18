"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Arrière-plan du site, repris de beninctf (sans la scène 3D) :
 * halos bleu (gauche) et rouge (droite) + pluie de bits 0/1 en bleu.
 * Plus visible sur l'accueil, atténué ailleurs pour ne pas gêner la lecture.
 */
export function Background() {
  const pathname = usePathname() || "/";
  const full = pathname === "/";
  return (
    <div aria-hidden="true" className={`pointer-events-none fixed inset-0 z-0 ${full ? "opacity-100" : "opacity-60"}`}>
      <div
        className="absolute inset-0"
        style={{
          background: `
            radial-gradient(ellipse 60% 45% at 15% -5%, rgba(59,157,255,0.16), transparent 55%),
            radial-gradient(ellipse 60% 45% at 85% -5%, rgba(239,68,68,0.14), transparent 55%)`,
        }}
      />
      <BitsRain className={full ? "opacity-30" : "opacity-20"} />
    </div>
  );
}

const GLYPHS = ["0", "1"];
const FONT_SIZE = 15;
/** Plus espacé que beninctf : pluie plus discrète et moins coûteuse. */
const COL_SPACING = 22;
/** ~30 images/s suffisent pour un fond : deux fois moins de calcul. */
const FRAME_MS = 33;

interface Column { x: number; y: number; speed: number; len: number; dir: 1 | -1 }

function makeColumn(x: number, height: number, randomStart: boolean): Column {
  const dir: 1 | -1 = Math.random() < 0.3 ? -1 : 1;
  return {
    x, dir,
    speed: (1.6 + Math.random() * 3.2) * dir,
    len: 8 + Math.floor(Math.random() * 16),
    y: dir === 1
      ? (randomStart ? Math.random() * height : Math.random() * -height)
      : (randomStart ? Math.random() * height : height + Math.random() * 200),
  };
}

function BitsRain({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let columns: Column[] = [];
    let width = 0;
    let height = 0;
    let raf = 0;
    let last = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth || window.innerWidth;
      height = canvas.clientHeight || window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      columns = Array.from({ length: Math.ceil(width / COL_SPACING) + 1 }, (_, i) => makeColumn(i * COL_SPACING, height, true));
    };

    // « Animations réduites » : bits figés, aucun calcul en continu.
    const drawStatic = () => {
      ctx.clearRect(0, 0, width, height);
      ctx.font = `${FONT_SIZE}px monospace`;
      ctx.fillStyle = "rgba(59, 157, 255, 0.25)";
      for (let i = 0; i < 220; i++) {
        const x = Math.floor(Math.random() * (width / COL_SPACING)) * COL_SPACING;
        const y = Math.floor(Math.random() * (height / FONT_SIZE)) * FONT_SIZE;
        ctx.fillText(GLYPHS[(Math.random() * 2) | 0], x, y);
      }
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (now - last < FRAME_MS) return;
      last = now;
      ctx.clearRect(0, 0, width, height);
      ctx.font = `${FONT_SIZE}px monospace`;
      ctx.textAlign = "center";
      for (const col of columns) {
        for (let k = 0; k < col.len; k++) {
          const y = col.y - k * FONT_SIZE * col.dir;
          if (y < -FONT_SIZE || y > height + FONT_SIZE) continue;
          ctx.fillStyle = k === 0
            ? "rgba(147, 197, 253, 0.8)"
            : `rgba(59, 157, 255, ${(Math.max(0, 1 - k / col.len) * 0.45).toFixed(3)})`;
          ctx.fillText(GLYPHS[(Math.random() * 2) | 0], col.x + FONT_SIZE / 2, y);
        }
        col.y += col.speed;
        const gone = col.dir === 1 ? col.y - col.len * FONT_SIZE > height : col.y + col.len * FONT_SIZE < 0;
        if (gone) Object.assign(col, makeColumn(col.x, height, false));
      }
    };

    const start = () => {
      cancelAnimationFrame(raf);
      if (reduced) drawStatic(); else raf = requestAnimationFrame(frame);
    };
    const stop = () => cancelAnimationFrame(raf);
    // Onglet caché : on arrête tout, aucun CPU consommé en arrière-plan.
    const onVisibility = () => (document.hidden ? stop() : start());
    const onResize = () => { resize(); if (reduced) drawStatic(); };

    resize();
    start();
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} />;
}
