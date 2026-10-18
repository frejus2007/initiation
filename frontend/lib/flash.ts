/* Message « flash » à afficher une seule fois sur la page suivante
   (ex. « défi enregistré » après retour sur la liste). sessionStorage :
   il survit à la navigation mais pas à la fermeture de l'onglet. */

export interface Flash {
  tone: "ok" | "warn";
  text: string;
}

const KEY = "pighack_flash";

export function setFlash(flash: Flash): void {
  try { window.sessionStorage.setItem(KEY, JSON.stringify(flash)); } catch { /* mode privé */ }
}

/** Lit le message puis l'efface : il ne s'affiche qu'une fois. */
export function takeFlash(): Flash | null {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    window.sessionStorage.removeItem(KEY);
    return raw ? (JSON.parse(raw) as Flash) : null;
  } catch { return null; }
}
