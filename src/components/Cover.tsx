import { useState } from 'react';
import { Emblem } from '@/art/Emblem';
import type { Edition, Work } from '@/data/types';
import { cn } from '@/lib/cn';

const CLOTH = ['#652d46', '#30203d', '#27345a', '#5a3a26', '#3a4a3d'];

/** Portada de Open Library. Si no existe o falla, muestra una encuadernación en tela. */
export function Cover({ work, edition, large, className }: { work: Pick<Work, 'id' | 'title' | 'author'>; edition?: Edition; large?: boolean; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const url = edition?.coverUrl;
  const cloth = CLOTH[[...work.id].reduce((s, c) => s + c.charCodeAt(0), 0) % CLOTH.length];
  return (
    <span className={cn('cover aspect-[2/3] w-full', className)} style={{ background: cloth, containerType: 'inline-size' }}>
      {url && failed !== url
        ? <img src={!large && url.includes('covers.openlibrary.org') ? url.replace('-L.jpg', '-M.jpg') : url} alt={`Portada de ${work.title}`} loading={large ? 'eager' : 'lazy'} onError={() => setFailed(url)} className="size-full object-cover" />
        : <span className="absolute inset-[5%] flex flex-col items-center justify-between border border-[#c8a45d]/70 p-[7%] text-center text-[#f5ead5]" role="img" aria-label={`${work.title}, sin portada`}>
            <span className="font-serif leading-tight font-semibold" style={{ fontSize: '11cqw' }}>{work.title}</span>
            <Emblem className="w-1/2 text-[#c8a45d]" />
            <span style={{ fontSize: '7cqw' }}>{work.author}</span>
          </span>}
    </span>
  );
}
