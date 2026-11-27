"use client";

/* Inclinaison 3D légère pilotée au pointeur : on écrit des variables CSS
   (--tx / --ty pour la rotation, --mx / --my pour une lueur qui suit le
   curseur) que la feuille de style applique en transform. Aucune dépendance.
   Coupé sur écran tactile et si l'utilisateur demande moins d'animations —
   on ne s'abonne même pas aux événements dans ce cas. */

import { useCallback, useEffect, useRef } from "react";

function motionOK(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(hover: hover) and (pointer: fine)").matches
    && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function useTilt<T extends HTMLElement = HTMLElement>(max = 8) {
  const ref = useRef<T | null>(null);
  const enabled = useRef(false);

  useEffect(() => { enabled.current = motionOK(); }, []);

  const onPointerMove = useCallback((e: React.PointerEvent<T>) => {
    const el = ref.current;
    if (!el || !enabled.current) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;   // -0.5 .. 0.5
    const py = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty("--tx", `${(px * max).toFixed(2)}deg`);
    el.style.setProperty("--ty", `${(-py * max).toFixed(2)}deg`);
    el.style.setProperty("--mx", `${((px + 0.5) * 100).toFixed(1)}%`);
    el.style.setProperty("--my", `${((py + 0.5) * 100).toFixed(1)}%`);
  }, [max]);

  const onPointerLeave = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--tx", "0deg");
    el.style.setProperty("--ty", "0deg");
  }, []);

  return { ref, onPointerMove, onPointerLeave };
}
