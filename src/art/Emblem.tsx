/** Emblema de Arcanum: un sol que nace de un libro abierto, con una luna en su interior. */
export function Emblem({ className }: { className?: string }) {
  const rays = Array.from({ length: 9 }, (_, i) => {
    const a = Math.PI + (Math.PI / 8) * i, long = i % 2 === 0;
    const p = (r: number, off = 0) => `${(60 + Math.cos(a + off) * r).toFixed(1)} ${(56 + Math.sin(a + off) * r).toFixed(1)}`;
    return `M${p(26, -.11)}L${p(long ? 48 : 38)}L${p(26, .11)}Z`;
  }).join('');
  return (
    <svg viewBox="0 0 120 104" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <path d={rays} fill="currentColor" stroke="none" />
      <path d="M38 56a22 22 0 0 1 44 0" />
      <path d="M66 39a13 13 0 1 0 5 17 11 11 0 0 1-5-17Z" fill="currentColor" stroke="none" />
      <path d="M60 98C47 86 28 85 8 89V60c20-4 39-3 52 8 13-11 32-12 52-8v29c-20-4-39-3-52 9ZM60 68v30" />
      <path d="M17 68c13-2 24-1 34 5M17 77c13-2 24-1 34 5M103 68c-13-2-24-1-34 5M103 77c-13-2-24-1-34 5" strokeWidth="1.4" opacity=".7" />
    </svg>
  );
}

/** Separador de manuscrito. */
export function Flourish({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
      <path d="M0 8h84c10 0 10-6 17-6s7 7 1 7M240 8h-84c-10 0-10-6-17-6s-7 7-1 7" />
      <path d="M120 0l3 5.5 6 2.5-6 2.5-3 5.5-3-5.5-6-2.5 6-2.5Z" fill="currentColor" stroke="none" />
    </svg>
  );
}
