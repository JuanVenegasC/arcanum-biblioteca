/** Ilustración original de la biblioteca. Sus colores cambian con el tema: noche o día. */
const BOOKS = ['#652d46', '#30203d', '#2a3355', '#7a4a2c', '#8a6a38', '#3c4a3e', '#4c2338', '#54402f'];
function random(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function Shelves({ x, y, w, rows, rowH, seed }: { x: number; y: number; w: number; rows: number; rowH: number; seed: number }) {
  const r = random(seed);
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-10" y="-16" width={w + 20} height={rows * rowH + 26} fill="var(--sc-wood)" />
      <path d={`M-16 -16h${w + 32}l-6 -10h${-(w + 20)}Z`} fill="var(--sc-wood2)" />
      {Array.from({ length: rows }, (_, row) => {
        const base = (row + 1) * rowH - 8, items = [];
        let px = 4;
        while (px < w - 14) {
          const bw = 7 + r() * 11, bh = rowH * (.5 + r() * .3), color = BOOKS[Math.floor(r() * BOOKS.length)];
          if (r() < .07) { px += 14; continue; }
          const tilt = r() < .06 ? 7 : 0;
          items.push(
            <g key={px} transform={`translate(${px} ${base}) rotate(${tilt})`}>
              <rect y={-bh} width={bw} height={bh} rx="1" fill={color} />
              <path d={`M0 ${-bh + 6}h${bw}M0 ${-bh + 9}h${bw}M0 -9h${bw}`} stroke="#c8a45d" strokeWidth=".8" opacity=".6" />
            </g>,
          );
          px += bw + 1 + (tilt ? 6 : 0);
        }
        return (
          <g key={row}>
            <rect y={base - rowH + 14} width={w} height={rowH - 8} fill="var(--sc-dark)" />
            {items}
            <rect x="-10" y={base} width={w + 20} height="8" fill="var(--sc-wood2)" />
          </g>
        );
      })}
    </g>
  );
}

function Candle({ x, y, h = 26 }: { x: number; y: number; h?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle className="flame" cy={-h - 8} r="58" fill="url(#halo)" />
      <rect x="-5" y={-h} width="10" height={h} rx="1.5" fill="#ead9b4" />
      <path d="M0 -4C-6 4-3 10 0 10s6-6 0-14Z" transform={`translate(0 ${-h - 11})`} fill="#ffd98c" />
      <path d="M-12 0h24l-4 6h-16Z" fill="#a37b3a" />
    </g>
  );
}

const STARS = [[532, 128], [560, 92], [604, 74], [648, 100], [668, 142], [622, 150], [575, 158], [545, 205], [660, 210]];

export function LibraryScene({ className, close }: { className?: string; close?: boolean }) {
  return (
    <svg viewBox="0 0 1200 440" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="halo"><stop stopColor="var(--sc-light)" stopOpacity=".6" /><stop offset="1" stopColor="var(--sc-light)" stopOpacity="0" /></radialGradient>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop stopColor="var(--sc-sky)" /><stop offset="1" stopColor="var(--sc-sky2)" /></linearGradient>
        <clipPath id="arch"><path d="M500 372V190Q500 78 600 24Q700 78 700 190V372Z" /></clipPath>
      </defs>
      <rect width="1200" height="440" fill="var(--sc-wall)" />
      {/* Bóveda */}
      <g fill="none" stroke="var(--sc-wood2)" strokeWidth="7">
        <path d="M440 440V170Q440 20 600 -60Q760 20 760 170V440" />
        <path d="M120 0Q300 30 440 170M1080 0Q900 30 760 170" strokeWidth="5" />
      </g>
      {/* Ventanal */}
      <g clipPath="url(#arch)">
        <rect x="490" y="10" width="220" height="380" fill="url(#sky)" />
        <circle cx="626" cy="122" r="60" fill="url(#halo)" />
        <circle cx="626" cy="122" r="25" fill="var(--sc-orb)" />
        <g className="hidden dark:block"><circle cx="637" cy="115" r="21" fill="#1a1830" /></g>
        <g stroke="var(--sc-star)" strokeWidth=".8" opacity=".75">
          <path d="M532 128L560 92L604 74L648 100M575 158L545 205M622 150L660 210" fill="none" />
          {STARS.map(([x, y]) => <circle key={x} cx={x} cy={y} r="2.2" fill="var(--sc-star)" />)}
        </g>
        <path d="M490 390V322l24-14 14-30 14 30 30 12 20-38 20 38 32-10 16-26 16 26 34 14v66Z" fill="var(--sc-dark)" opacity=".75" />
      </g>
      <g fill="none" stroke="var(--sc-dark)" strokeWidth="6">
        <path d="M500 372V190Q500 78 600 24Q700 78 700 190V372Z" />
        <path d="M566 372V200Q566 150 600 122Q634 150 634 200V372M500 220Q505 170 533 150Q561 170 566 220M634 220Q639 170 667 150Q695 170 700 220" strokeWidth="4" />
        <circle cx="600" cy="84" r="20" strokeWidth="4" />
      </g>
      <path d="M500 372V190Q500 78 600 24Q700 78 700 190V372" fill="none" stroke="#c8a45d" strokeWidth="1.5" transform="translate(-30 -12) scale(1.05)" opacity=".7" />
      <Shelves x={20} y={48} w={180} rows={5} rowH={74} seed={7} />
      <Shelves x={236} y={90} w={170} rows={5} rowH={66} seed={91} />
      <Shelves x={794} y={90} w={170} rows={5} rowH={66} seed={33} />
      <Shelves x={1000} y={48} w={180} rows={5} rowH={74} seed={58} />
      {/* Encuadre angosto del armario: estantes junto al ventanal */}
      {close && <><Shelves x={440} y={96} w={62} rows={5} rowH={64} seed={21} /><Shelves x={698} y={96} w={62} rows={5} rowH={64} seed={77} /></>}
      {/* Escalera */}
      <g stroke="#7a5236" strokeWidth="6" strokeLinecap="round"><path d="M824 90L772 428M866 90L828 428" />
        {Array.from({ length: 8 }, (_, i) => <path key={i} d={`M${818 - i * 6} ${130 + i * 38}h${46 + i * 1.6}`} strokeWidth="4" />)}
      </g>
      {/* Mesa, libro abierto y velas */}
      <rect y="418" width="1200" height="22" fill="var(--sc-dark)" />
      <path d="M470 384h260l10 12H460Z" fill="var(--sc-wood2)" /><path d="M478 396h244v44H478Z" fill="var(--sc-wood)" />
      <path d="M600 382c-14-13-38-15-62-9v-9c24-6 48-3 62 9 14-12 38-15 62-9v9c-24-6-48-4-62 9Z" fill="#ead9b4" stroke="#7a4a2c" strokeWidth="2" />
      <Candle x={500} y={380} /><Candle x={704} y={380} h={36} /><Candle x={428} y={418} h={44} />
      {[[470, 300], [540, 250], [600, 330], [655, 290], [730, 240], [420, 210], [770, 330]].map(([x, y], i) =>
        <circle key={i} className="mote" style={{ animationDelay: `${i * -1.3}s` }} cx={x} cy={y} r={i % 3 ? 1.8 : 2.6} fill="#ebcb85" />)}
    </svg>
  );
}
