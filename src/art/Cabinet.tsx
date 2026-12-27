import { LibraryScene } from './LibraryScene';

/** Cruz de cuatro lóbulos, motivo habitual de la tracería gótica. */
const quatrefoil = (x: number, y: number, r: number) =>
  [[0, -r], [r, 0], [0, r], [-r, 0]].map(([dx, dy]) => `M${x + dx - r * .78} ${y + dy}a${r * .78} ${r * .78} 0 1 0 ${r * 1.56} 0a${r * .78} ${r * .78} 0 1 0 ${-r * 1.56} 0`).join('');
const lancet = (x: number, w: number, top: number, bottom: number) =>
  `M${x} ${bottom}V${top + w * .9}Q${x} ${top + w * .3} ${x + w / 2} ${top}Q${x + w} ${top + w * .3} ${x + w} ${top + w * .9}V${bottom}Z`;

function sun() {
  let d = '';
  for (let i = 0; i < 16; i++) {
    const a = (Math.PI / 8) * i, tip = i % 2 ? 42 : 60, bend = i % 2 ? .16 : 0;
    const p = (r: number, off: number) => `${200 + Math.cos(a + off) * r} ${330 + Math.sin(a + off) * r}`;
    d += `M${p(25, -.17)}Q${p(38, -.12 + bend)} ${p(tip, bend)}Q${p(38, .1 + bend)} ${p(25, .17)}Z`;
  }
  return d;
}
const SUN = sun();

/** Hoja izquierda; la derecha es la misma pieza reflejada. */
function Door() {
  const shape = 'M200 600H6V210Q12 74 200 4Z';
  return (
    <svg viewBox="0 0 200 600" className="absolute inset-0 size-full overflow-hidden" aria-hidden="true">
      <defs>
        <clipPath id="door"><path d={shape} /></clipPath>
        <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#30203d" /><stop offset=".5" stopColor="#4a2148" /><stop offset="1" stopColor="#1b1028" /></linearGradient>
        <linearGradient id="brass" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#f0d594" /><stop offset=".5" stopColor="#c8a45d" /><stop offset="1" stopColor="#8a6428" /></linearGradient>
      </defs>
      <path d={shape} fill="url(#glass)" opacity=".94" />
      <g clipPath="url(#door)" fill="none" stroke="#6d4638" strokeWidth="7">
        <path d={quatrefoil(112, 158, 21)} />
        <path d={lancet(24, 82, 226, 480) + lancet(106, 82, 226, 480)} />
        <path d={lancet(24, 41, 300, 480) + lancet(65, 41, 300, 480) + lancet(106, 41, 300, 480) + lancet(147, 41, 300, 480)} strokeWidth="4.5" />
        <path d={quatrefoil(65, 532, 15) + quatrefoil(147, 532, 15)} strokeWidth="5" />
        <path d="M18 480H200M18 584H200M106 480V584" />
      </g>
      <g fill="#c8a45d" opacity=".9">{[45, 86, 127, 168].map(x => <path key={x} d={`M${x} 412l5 11 9 5-9 5-5 11-5-11-9-5 9-5Z`} />)}</g>
      <path d={shape} fill="none" stroke="#4a2f28" strokeWidth="20" clipPath="url(#door)" />
      <path d="M194 590H16V212Q24 88 194 18" fill="none" stroke="#c8a45d" strokeWidth="1.3" opacity=".75" />
      <path d={SUN} fill="url(#brass)" stroke="#6b4a1c" strokeWidth="1" />
      <circle cx="200" cy="330" r="27" fill="url(#brass)" stroke="#6b4a1c" strokeWidth="1.5" />
      <circle cx="200" cy="330" r="19" fill="none" stroke="#6b4a1c" strokeWidth="1.5" strokeDasharray="2 4" />
      <path d="M200 317l3.5 9.500 9.500 3.500-9.500 3.500-3.500 9.500-3.500-9.500-9.500-3.500 9.500-3.500Z" fill="#6b4a1c" />
    </svg>
  );
}

/** Armario encantado del acceso. Las puertas se abren al entrar. */
export function Cabinet({ open, className }: { open: boolean; className?: string }) {
  const turn = open ? 112 : 14;
  return (
    <div className={className} style={{ aspectRatio: '460 / 690', position: 'relative' }}>
      <svg viewBox="0 0 460 690" className="absolute inset-0 size-full" aria-hidden="true">
        <g fill="#4a2f28" stroke="#2b1a18" strokeWidth="2">
          {[14, 86, 374, 446].map((x, i) => <path key={x} d={`M${x - 4} ${i % 3 ? 118 : 190}V${i % 3 ? 74 : 140}l4 -26 4 26V${i % 3 ? 118 : 190}Z`} />)}
          <path d="M4 180L230 4L456 180V650H4Z" />
          <path d="M0 646h460v16H0ZM12 662h436v24H12Z" fill="#38241f" />
        </g>
        <path d="M20 184L230 24L440 184" fill="none" stroke="#c8a45d" strokeWidth="1.6" opacity=".8" />
        <path d="M22 674h416" stroke="#c8a45d" strokeWidth="5" strokeDasharray="14 10" opacity=".55" />
        <path d="M230 14l6 17 17 6-17 6-6 17-6-17-17-6 17-6Z" fill="#ebcb85" />
      </svg>
      <div className="absolute" style={{ left: '6.5%', right: '6.5%', top: '6%', bottom: '6.300%', perspective: '1300px' }}>
        <div className="absolute inset-0 overflow-hidden bg-[#120b14]" style={{ clipPath: 'polygon(1.5% 100%, 1.5% 35%, 5% 26%, 13% 18%, 25% 10.5%, 38% 4.800%, 50% .7%, 62% 4.800%, 75% 10.5%, 87% 18%, 95% 26%, 98.5% 35%, 98.5% 100%)' }}>
          <LibraryScene className="size-full" close />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_70%,transparent_30%,rgb(15_11_22/.55))]" />
        </div>
        <div className="door absolute inset-y-0 left-0 w-1/2 origin-left" style={{ transform: `rotateY(${-turn}deg)` }}><Door /></div>
        <div className="absolute inset-y-0 right-0 w-1/2 -scale-x-100 [transform-style:preserve-3d]"><div className="door absolute inset-0 origin-left" style={{ transform: `rotateY(${-turn}deg)` }}><Door /></div></div>
      </div>
    </div>
  );
}
