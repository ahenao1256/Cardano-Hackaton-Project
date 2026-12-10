import { useId } from "react";
import { cn } from "@/lib/utils";

type LogoMarkProps = {
  className?: string;
  // Versión simplificada (sin el anillo exterior de puntos) para tamaños pequeños.
  simple?: boolean;
};

// Coordenadas del triángulo dentro del viewBox de 64 × 64.
const VERTICES = [
  { x: 32, y: 10 },
  { x: 11.5, y: 46 },
  { x: 52.5, y: 46 },
] as const;

const CENTER = { x: 32, y: 34 } as const;

// Puntos en anillo alrededor del centro, al estilo del símbolo de Cardano.
function ring(count: number, radius: number, offsetDeg: number) {
  return Array.from({ length: count }, (_, i) => {
    const angle = ((offsetDeg + (360 / count) * i) * Math.PI) / 180;
    return {
      x: CENTER.x + radius * Math.cos(angle),
      y: CENTER.y + radius * Math.sin(angle),
    };
  });
}

const INNER_DOTS = ring(6, 4.6, -90);
const OUTER_DOTS = ring(6, 8.4, -60);

/**
 * Isotipo de AgentVault (marca del equipo Skynet): triángulo de nodos con
 * órbita y núcleo de puntos, pintado con el degradado tornasol de la paleta.
 */
export function LogoMark({ className, simple = false }: LogoMarkProps) {
  // Ids únicos por instancia: si una copia queda oculta (display: none), las
  // demás no pierden la referencia al degradado.
  const uid = useId().replace(/:/g, "");
  const strokeId = `av-stroke-${uid}`;
  const orbitId = `av-orbit-${uid}`;

  const [top, left, right] = VERTICES;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={cn("shrink-0", className)}
    >
      <defs>
        <linearGradient id={strokeId} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" style={{ stopColor: "var(--iridescent-1)" }} />
          <stop offset="55%" style={{ stopColor: "var(--iridescent-2)" }} />
          <stop offset="100%" style={{ stopColor: "var(--iridescent-3)" }} />
        </linearGradient>
        <linearGradient id={orbitId} x1="2" y1="40" x2="62" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" style={{ stopColor: "var(--iridescent-1)", stopOpacity: 0.15 }} />
          <stop offset="45%" style={{ stopColor: "var(--iridescent-2)", stopOpacity: 0.95 }} />
          <stop offset="100%" style={{ stopColor: "var(--iridescent-3)", stopOpacity: 0.25 }} />
        </linearGradient>
      </defs>

      {/* Mitad trasera de la órbita, detrás del triángulo. */}
      <path
        d="M4 38 C 6 26, 40 16, 58 22"
        stroke={`url(#${orbitId})`}
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.55"
      />

      {/* Vigas del triángulo. */}
      <path
        d={`M${top.x} ${top.y} L${right.x} ${right.y} L${left.x} ${left.y} Z`}
        stroke={`url(#${strokeId})`}
        strokeWidth="4"
        strokeLinejoin="round"
      />

      {/* Núcleo de puntos. */}
      <g fill="var(--foreground)">
        <circle cx={CENTER.x} cy={CENTER.y} r="2.1" />
        {INNER_DOTS.map((d) => (
          <circle key={`i-${d.x.toFixed(2)}-${d.y.toFixed(2)}`} cx={d.x} cy={d.y} r="1.35" />
        ))}
        {!simple &&
          OUTER_DOTS.map((d) => (
            <circle
              key={`o-${d.x.toFixed(2)}-${d.y.toFixed(2)}`}
              cx={d.x}
              cy={d.y}
              r="0.95"
              opacity="0.7"
            />
          ))}
      </g>

      {/* Mitad delantera de la órbita, por encima del triángulo. */}
      <path
        d="M58 22 C 66 26, 30 46, 4 38"
        stroke={`url(#${orbitId})`}
        strokeWidth="2.25"
        strokeLinecap="round"
      />

      {/* Nodos en los vértices. */}
      {VERTICES.map((v) => (
        <g key={`n-${v.x}-${v.y}`}>
          <circle
            cx={v.x}
            cy={v.y}
            r="5.25"
            fill="var(--background)"
            stroke={`url(#${strokeId})`}
            strokeWidth="2.5"
          />
          <circle cx={v.x} cy={v.y} r="1.75" fill={`url(#${strokeId})`} />
        </g>
      ))}
    </svg>
  );
}
