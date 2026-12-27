import type { FormEvent } from 'react';
/** Evita el envío normal del formulario y devuelve sus valores. */
export const values = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; };
export const optional = (v: string) => v === '' ? null : Number(v);
