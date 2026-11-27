"use client";

import { useEffect, useRef, useState, useMemo } from "react";

const HEX = "0123456789ABCDEF";
const randHex = (n: number) =>
  Array.from({ length: n }, () => HEX[Math.floor(Math.random() * 16)]).join("");
const randLine = () =>
  `0x${randHex(8)}  ${randHex(2)} ${randHex(2)} ${randHex(2)} ${randHex(2)} ${randHex(2)} ${randHex(2)} ${randHex(2)} ${randHex(2)}  |${Array.from({ length: 8 }, () => String.fromCharCode(33 + Math.floor(Math.random() * 93))).join("")}|`;

const STEPS: { text: string; status: "ok" | "warn" | "err" }[] = [
  { text: "Connexion au serveur PIGHACK", status: "ok" },
  { text: "Handshake RSA-4096", status: "ok" },
  { text: "Authentification opérateur", status: "ok" },
  { text: "Téléchargement des dossiers classifiés", status: "ok" },
  { text: "Déchiffrement AES-256-GCM", status: "warn" },
  { text: "Checksum bloc 0x4F21 — mismatch", status: "warn" },
  { text: "VAULT SEALED — accès refusé", status: "err" },
];

const PROGRESS_TARGETS = [0, 15, 32, 55, 72, 81, 87, 87];

function HexRain({ cols }: { cols: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf: number;
    const columns: { chars: string[]; y: number; speed: number; opacity: number }[] = [];
    for (let i = 0; i < cols; i++) {
      columns.push({
        chars: Array.from({ length: 20 }, () => HEX[Math.floor(Math.random() * 16)]),
        y: Math.random() * -20,
        speed: 0.3 + Math.random() * 0.7,
        opacity: 0.06 + Math.random() * 0.12,
      });
    }
    const spans = Array.from({ length: cols }, () => {
      const s = document.createElement("span");
      s.className = "hex-col";
      el.appendChild(s);
      return s;
    });
    const tick = () => {
      columns.forEach((col, i) => {
        col.y += col.speed * 0.35;
        if (col.y > 25) {
          col.y = -5;
          col.chars = Array.from({ length: 20 }, () => HEX[Math.floor(Math.random() * 16)]);
        }
        if (Math.random() < 0.05)
          col.chars[Math.floor(Math.random() * col.chars.length)] = HEX[Math.floor(Math.random() * 16)];
        spans[i].textContent = col.chars.join("\n");
        spans[i].style.transform = `translateY(${col.y}em)`;
        spans[i].style.opacity = `${col.opacity}`;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      spans.forEach((s) => s.remove());
    };
  }, [cols]);
  return <div ref={ref} className="hex-rain" />;
}

function BigLock() {
  return (
    <div className="big-lock">
      <div className="big-lock-glow" />
      <div className="big-lock-scene">
        <div className="big-lock-body">
          <div className="bl-shackle">
            <div className="bl-shackle-inner" />
          </div>
          <div className="bl-case">
            <div className="bl-case-shine" />
            <div className="bl-case-edge" />
            <div className="bl-keyhole">
              <div className="bl-keyhole-circle" />
              <div className="bl-keyhole-slot" />
            </div>
          </div>
        </div>
      </div>
      <div className="big-lock-rings">
        <div className="big-lock-ring big-lock-ring-1" />
        <div className="big-lock-ring big-lock-ring-2" />
        <div className="big-lock-ring big-lock-ring-3" />
      </div>
    </div>
  );
}

function GlitchText({ text, className }: { text: string; className?: string }) {
  return (
    <span className={`locked-glitch ${className ?? ""}`} data-text={text}>
      {text}
    </span>
  );
}

export function LockedScreen() {
  const [stepIndex, setStepIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState(false);
  const [hexDump, setHexDump] = useState<string[]>(() => Array.from({ length: 5 }, randLine));

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    STEPS.forEach((_, i) => {
      timers.push(setTimeout(() => setStepIndex(i + 1), 800 + i * 600));
    });
    PROGRESS_TARGETS.forEach((val, i) => {
      timers.push(setTimeout(() => setProgress(val), 800 + i * 600));
    });
    timers.push(setTimeout(() => setDone(true), 800 + STEPS.length * 600 + 400));
    return () => timers.forEach(clearTimeout);
  }, []);

  useEffect(() => {
    const iv = setInterval(() => {
      setHexDump((prev) => [...prev.slice(1), randLine()]);
    }, 200);
    return () => clearInterval(iv);
  }, []);

  const colCount = useMemo(
    () => (typeof window !== "undefined" && window.innerWidth < 640 ? 10 : 22),
    [],
  );

  return (
    <div className="locked-screen">
      <HexRain cols={colCount} />
      <div className="locked-scanline" />

      <div className="locked-content">
        {/* Cadenas 3D avec anneaux — toujours visible */}
        <BigLock />

        {/* Titre glitch */}
        <div className={`locked-title ${done ? "locked-title-vis" : ""}`}>
          <GlitchText text="ACCÈS RESTREINT" className="text-2xl sm:text-3xl font-bold tracking-[0.15em]" />
        </div>

        {/* Séquence de chargement style HUD */}
        <div className="locked-hud">
          {STEPS.slice(0, stepIndex).map((step, i) => (
            <div key={i} className="locked-hud-line animate-fade-up" style={{ animationDelay: `${i * 30}ms` }}>
              <span className={
                step.status === "ok" ? "text-emerald-400/70" :
                step.status === "warn" ? "text-amber-400/70" :
                "text-red-400"
              }>
                {step.status === "ok" ? "◆" : step.status === "warn" ? "◈" : "✦"}
              </span>
              <span className={
                step.status === "err" ? "text-red-400/90" :
                step.status === "warn" ? "text-zinc-400/70" :
                "text-zinc-500/70"
              }>
                {step.text}
              </span>
              {i === stepIndex - 1 && !done && (
                <span className="locked-hud-cursor" />
              )}
              {step.status === "ok" && i < stepIndex - 1 && (
                <span className="text-emerald-400/50 text-[9px] ml-auto">OK</span>
              )}
            </div>
          ))}

          {/* Barre de progression HUD */}
          {stepIndex > 0 && (
            <div className="locked-hud-progress">
              <div className="locked-hud-pbar">
                <div className="locked-hud-pfill" style={{ width: `${progress}%` }} />
              </div>
              <span className="locked-hud-ppct">{progress}%</span>
            </div>
          )}
        </div>

        {/* Hex dump live */}
        <div className={`locked-hex ${stepIndex >= 3 ? "locked-hex-vis" : ""}`}>
          {hexDump.map((line, i) => (
            <div key={i} className="locked-hex-line">{line}</div>
          ))}
        </div>

        {/* Message final */}
        {done && (
          <div className="locked-final locked-final-vis">
            <div className="locked-final-box">
              <span className="locked-beacon" />
              <p className="text-sm text-zinc-400 leading-relaxed">
                Les dossiers ne sont pas encore déverrouillés par les organisateurs.
              </p>
              <p className="text-[10px] uppercase tracking-[0.25em] text-zinc-600 mt-2">
                Restez en alerte — l&apos;accès sera bientôt rétabli.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
