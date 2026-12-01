import type { CSSProperties } from "react";

/** Bloco que brilha enquanto o conteúdo real carrega. Decorativo: o aviso para leitores de tela fica no contêiner. */
export function Sk({ w, h, r, className = "", style }: { w?: number | string; h?: number | string; r?: number | string; className?: string; style?: CSSProperties }) {
  return <span className={`ap-sk ${className}`} aria-hidden="true" style={{ width: w, height: h, borderRadius: r, ...style }} />;
}
