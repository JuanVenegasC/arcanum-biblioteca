const number = new Intl.NumberFormat('es-CL', { useGrouping: 'always', maximumFractionDigits: 0 });
export const num = (n: number) => number.format(n);
export const clp = (n: number) => (n < 0 ? '-$' : '$') + number.format(Math.abs(n));
/** AAAA-MM-DD a DD/MM/AAAA, sin pasar por zonas horarias. */
export const day = (iso: string) => iso.slice(0, 10).split('-').reverse().join('/');
export const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
export const MONTHS_LONG = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** Para buscar sin distinguir mayúsculas ni tildes. */
export const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export const plural = (n: number, one: string, many: string) => `${num(n)} ${n === 1 ? one : many}`;
/** «A, B y C». */
export const listed = (items: readonly string[]) => new Intl.ListFormat('es').format(items);
