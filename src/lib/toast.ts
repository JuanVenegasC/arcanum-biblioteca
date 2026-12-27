import { useSyncExternalStore } from 'react';

let message = '', timer: ReturnType<typeof setTimeout>;
const listeners = new Set<() => void>();
const set = (text: string) => { message = text; listeners.forEach(f => f()); };
export function toast(text: string) { set(text); clearTimeout(timer); timer = setTimeout(() => set(''), 5000); }
export const useToast = () => useSyncExternalStore(f => { listeners.add(f); return () => listeners.delete(f); }, () => message);
