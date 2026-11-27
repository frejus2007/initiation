"use client";

import { useEffect, useRef, useState } from "react";

/* Musique de fond du site.
   - démarre après la première interaction (politique autoplay des navigateurs) ;
   - se COUPE dès que l'onglet est caché ou que la fenêtre perd le focus,
     et reprend au retour (si le joueur ne l'a pas coupée) ;
   - bouton flottant pour couper / relancer, choix mémorisé par navigateur ;
   - si le fichier audio est absent, le lecteur s'efface (aucune erreur visible). */

const SRC = "/audio/bgm.mp3";
const PREF_KEY = "pighack_music";

export function MusicPlayer() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [available, setAvailable] = useState(false);
  // Préférence du joueur : par défaut activée (musique d'ambiance).
  const [on, setOn] = useState(true);
  const [playing, setPlaying] = useState(false);
  const wantRef = useRef(true); // ce que le joueur veut (indépendant des pauses auto)

  // Lecture de la préférence stockée.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(PREF_KEY);
      if (saved === "off") { setOn(false); wantRef.current = false; }
    } catch { /* mode privé */ }
  }, []);

  // Création de l'élément audio + détection de disponibilité du fichier.
  useEffect(() => {
    const audio = new Audio(SRC);
    audio.loop = true;
    audio.volume = 0.35;
    audio.preload = "auto";
    audioRef.current = audio;
    const ok = () => setAvailable(true);
    const ko = () => setAvailable(false);
    audio.addEventListener("canplay", ok);
    audio.addEventListener("error", ko);
    return () => {
      audio.pause();
      audio.removeEventListener("canplay", ok);
      audio.removeEventListener("error", ko);
      audioRef.current = null;
    };
  }, []);

  // Tente de lancer la lecture si le joueur le veut et que la page est active.
  const tryPlay = () => {
    const audio = audioRef.current;
    if (!audio || !wantRef.current) return;
    if (document.hidden || !document.hasFocus()) return;
    audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  };
  const pause = () => {
    audioRef.current?.pause();
    setPlaying(false);
  };

  // Première interaction : débloque et démarre la lecture (autoplay sinon refusé).
  useEffect(() => {
    if (!available) return;
    const kick = () => tryPlay();
    window.addEventListener("pointerdown", kick, { once: true });
    window.addEventListener("keydown", kick, { once: true });
    tryPlay(); // au cas où l'autoplay serait autorisé (contexte déjà débloqué)
    return () => {
      window.removeEventListener("pointerdown", kick);
      window.removeEventListener("keydown", kick);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [available, on]);

  // Coupure dès que l'onglet est caché ou que la fenêtre perd le focus.
  useEffect(() => {
    const onHide = () => { if (document.hidden) pause(); else tryPlay(); };
    const onBlur = () => pause();
    const onFocus = () => tryPlay();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    window.addEventListener("pagehide", onBlur);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pagehide", onBlur);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [available]);

  const toggle = () => {
    const next = !on;
    setOn(next);
    wantRef.current = next;
    try { window.localStorage.setItem(PREF_KEY, next ? "on" : "off"); } catch { /* ignore */ }
    if (next) tryPlay(); else pause();
  };

  if (!available) return null;

  return (
    <button
      onClick={toggle}
      title={on ? "Couper la musique" : "Activer la musique"}
      aria-label={on ? "Couper la musique de fond" : "Activer la musique de fond"}
      className="fixed bottom-4 left-4 z-[90] grid h-11 w-11 place-items-center rounded-full border border-zinc-800 bg-zinc-950/90 text-zinc-300 shadow-xl backdrop-blur transition hover:border-brand/50 hover:text-brand"
    >
      {on && playing ? (
        // Égaliseur animé quand ça joue
        <span className="flex items-end gap-[3px]" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <span key={i} className="w-[3px] rounded-full bg-current" style={{ height: 8 + i * 4, animation: `eq 0.9s ${i * 0.15}s ease-in-out infinite` }} />
          ))}
        </span>
      ) : on ? (
        // Voulue mais en pause (onglet inactif) : icône son
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5"><path d="M11 5 6 9H3v6h3l5 4z" /><path d="M15.5 8.5a5 5 0 0 1 0 7" /></svg>
      ) : (
        // Coupée
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5"><path d="M11 5 6 9H3v6h3l5 4z" /><path d="M23 9l-6 6M17 9l6 6" /></svg>
      )}
      <style>{`@keyframes eq{0%,100%{transform:scaleY(.4)}50%{transform:scaleY(1)}}`}</style>
    </button>
  );
}
