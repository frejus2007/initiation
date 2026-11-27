"use client";

import { useEffect, useRef } from "react";

export function useHudReveal<T extends HTMLElement = HTMLElement>() {
  const ref = useRef<T>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    el.style.opacity = "0";

    let observer: IntersectionObserver | null = null;

    const reveal = () => {
      el.style.opacity = "";
      el.classList.add("hud-revealed");
    };

    const timer = setTimeout(() => {
      if (!el.isConnected) return;

      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight;
      // Considérer "en vue" seulement si le haut de la section est dans les
      // 70% supérieurs du viewport (= l'utilisateur regarde cette zone).
      const inView = rect.top < vh * 0.7 && rect.bottom > 0;

      if (inView) {
        reveal();
      } else {
        // rootMargin négatif en bas : la section doit remonter de 15% dans
        // le viewport avant que l'observer fire.
        observer = new IntersectionObserver(
          ([entry]) => {
            if (entry.isIntersecting) {
              reveal();
              observer?.disconnect();
              observer = null;
            }
          },
          { threshold: 0.08, rootMargin: "0px 0px -15% 0px" },
        );
        observer.observe(el);
      }
    }, 400);

    return () => {
      clearTimeout(timer);
      observer?.disconnect();
    };
  }, []);

  return ref;
}
