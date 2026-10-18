/**
 * Rendu Markdown minimaliste pour les énoncés : blocs de code, code inline,
 * gras, titres, listes. Le texte est ÉCHAPPÉ en premier : aucun HTML venant
 * de l'énoncé ne peut passer (pas de XSS via un défi).
 */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function markdown(src: string | null | undefined): string {
  if (!src) return "";
  let out = escapeHtml(src.replace(/\r\n/g, "\n"));

  // Les blocs de code sont mis de côté pour que les règles suivantes
  // (gras, listes, sauts de ligne) ne les modifient pas.
  const blocks: string[] = [];
  out = out.replace(/```\w*\n?([\s\S]*?)```/g, (_m, code: string) => {
    blocks.push(`<pre><code>${code.replace(/\n$/, "")}</code></pre>`);
    return `\u0000${blocks.length - 1}\u0000`;
  });

  out = out.replace(/`([^`\n]+)`/g, "<code>$1</code>");
  out = out.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/^###\s+(.+)$/gm, "<h3>$1</h3>");
  out = out.replace(/^##\s+(.+)$/gm, "<h2>$1</h2>");
  out = out.replace(/^[-*]\s+(.+)$/gm, "<li>$1</li>");
  out = out.replace(/(?:<li>.*<\/li>\n?)+/g, (list) => `<ul>${list.replace(/\n/g, "")}</ul>`);

  const html = out
    .split(/\n{2,}/)
    .map((para) => {
      const p = para.trim();
      if (!p) return "";
      if (/^(<h[23]>|<ul>|\u0000)/.test(p)) return p.replace(/\n/g, "");
      return `<p>${p.replace(/\n/g, "<br>")}</p>`;
    })
    .join("");

  return html.replace(/\u0000(\d+)\u0000/g, (_m, i: string) => blocks[Number(i)]);
}
