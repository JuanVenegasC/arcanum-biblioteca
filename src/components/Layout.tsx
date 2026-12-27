import { motion } from 'framer-motion';
import { BarChart3, Bell, BookHeart, BookOpen, Check, Coins, Home, Layers, Library, LogOut, Menu as MenuIcon, Moon, PanelLeftClose, PanelLeftOpen, Plus, Scale, Search, Settings, Sun, UserRound } from 'lucide-react';
import { Dialog as D } from 'radix-ui';
import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { Emblem } from '@/art/Emblem';
import * as act from '@/data/actions';
import { useLibrary, useLibraryQuery, useRun } from '@/data/store';
import { cn } from '@/lib/cn';
import { clp, plain, plural } from '@/lib/format';
import { DEMO } from '@/lib/env';
import { setTheme, signOut, useAuth, useTheme } from '@/lib/session';
import { Welcome } from '@/pages/Welcome';
import { Cover } from './Cover';
import { DialogProvider, useDialogs } from './Dialogs';
import { Button, Menu, MenuContent, MenuItem, MenuTrigger } from './ui';

const NAV = [
  ['/dashboard', 'Inicio', Home], ['/wishlist', 'Wishlist', BookHeart], ['/library', 'Mi biblioteca', Library], ['/series', 'Series', Layers],
  ['/reading', 'Mis lecturas', BookOpen], ['/prices', 'Comparador de precios', Scale], ['/notifications', 'Alertas', Bell],
  ['/finances', 'Finanzas', Coins], ['/statistics', 'Estadísticas', BarChart3], ['/settings', 'Configuración', Settings],
] as const;

function Nav({ small, onGo }: { small?: boolean; onGo?: () => void }) {
  return (
    <>
      <Link to="/dashboard" onClick={onGo} aria-label="Arcanum, inicio" className="grid justify-items-center gap-1 text-gold">
        <Emblem className={small ? 'w-10' : 'w-20'} />{!small && <span className="font-logo text-[1.45rem] tracking-[.12em]">ARCANUM</span>}
      </Link>
      <nav aria-label="Principal" className="grid gap-0.5">
        {NAV.map(([to, label, Icon]) => (
          <NavLink key={to} to={to} onClick={onGo} title={small ? label : undefined} aria-label={label}
            className={({ isActive }) => cn('flex min-h-11 items-center gap-3 rounded-[3px] border border-transparent px-3 text-muted hover:bg-white/5 hover:text-ink', small && 'justify-center px-0',
              isActive && 'border-gold/55 bg-[#652d46] text-ink shadow-[inset_0_0_18px_rgb(0_0_0/.3)] hover:bg-[#652d46]')}>
            <Icon className="size-[1.15rem] shrink-0" strokeWidth={1.6} />{!small && label}
          </NavLink>
        ))}
      </nav>
    </>
  );
}

function GlobalSearch() {
  const lib = useLibrary(), navigate = useNavigate(), [q, setQ] = useState(''), [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null), words = plain(q).trim();
  const found = words ? lib.works.filter(w => plain(`${w.title} ${w.author}`).includes(words) || act.editionsOf(lib, w.id).some(e => e.isbn?.includes(words))).slice(0, 6) : [];
  const leave = () => { setQ(''); setOpen(false); };
  return (
    <div ref={box} role="search" className="relative min-w-0 flex-1 sm:max-w-md" onBlur={e => { if (!box.current?.contains(e.relatedTarget)) setOpen(false); }}
      onKeyDown={e => { if (e.key === 'Escape') setOpen(false); }}>
      <Search className="pointer-events-none absolute top-3 left-3 size-5 text-muted" />
      <input className="field min-h-11 bg-surface pl-10" aria-label="Buscar en Arcanum" placeholder="Buscar" value={q} onFocus={() => setOpen(true)}
        onChange={e => { setQ(e.target.value); setOpen(true); }} onKeyDown={e => { if (e.key === 'Enter' && found[0]) { navigate(`/books/${found[0].id}`); leave(); } }} />
      {open && words && (
        <ul className="panel absolute inset-x-0 top-full z-30 mt-2 p-1.5 shadow-2xl max-sm:right-auto max-sm:w-72">
          {found.map(w => <li key={w.id}><Link to={`/books/${w.id}`} onClick={leave} className="flex items-center gap-3 rounded-[2px] p-2 hover:bg-raised">
            <Cover work={w} edition={act.editionsOf(lib, w.id)[0]} className="w-8 shrink-0" /><span><span className="block font-medium">{w.title}</span><span className="text-sm text-muted">{w.author}</span></span></Link></li>)}
          {!found.length && <li className="p-3 text-muted">Sin resultados para “{q}”</li>}
        </ul>
      )}
    </div>
  );
}

function Notices() {
  const lib = useLibrary(), run = useRun(), navigate = useNavigate();
  const pending = lib.notices.filter(n => !n.read);
  return (
    <Menu>
      <MenuTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Notificaciones, ${plural(pending.length, 'pendiente', 'pendientes')}`}><Bell />
          {pending.length > 0 && <span className="nums absolute top-0 right-0 grid h-[1.15rem] min-w-[1.15rem] place-content-center rounded-full bg-plum px-1 text-[.7rem] text-on-plum">{pending.length}</span>}</Button>
      </MenuTrigger>
      <MenuContent className="w-84">
        {pending.slice(0, 4).map(n => {
          const w = act.workById(lib, n.workId);
          return <MenuItem key={n.id} className="py-2" onSelect={() => { void run('readNotice', [n.id]); navigate(`/books/${w.id}?tab=precios`); }}>
            <Cover work={w} edition={act.editionById(lib, lib.offers.find(o => o.id === n.offerId)!.editionId)} className="w-9 shrink-0" />
            <span><span className="block font-medium">{w.title}</span><span className="text-sm text-muted">{n.before === null ? 'Disponible a' : `Bajó de ${clp(n.before)} a`} <span className="text-good">{clp(n.after)}</span></span></span>
          </MenuItem>;
        })}
        {!pending.length && <p className="p-3 text-muted">No tienes avisos pendientes.</p>}
        {pending.length > 0 && <MenuItem onSelect={() => run('readNotice', [])}><Check />Marcar todas como leídas</MenuItem>}
        <MenuItem onSelect={() => navigate('/notifications')}><Bell />Ver alertas</MenuItem>
      </MenuContent>
    </Menu>
  );
}

function Shell() {
  const lib = useLibrary(), run = useRun(), theme = useTheme(), navigate = useNavigate(), { pathname } = useLocation(), { show } = useDialogs();
  const switchTheme = () => { const next = theme === 'dark' ? 'light' : 'dark'; setTheme(next); void run('saveSettings', [{ theme: next }]); };
  const [small, setSmall] = useState(false), [drawer, setDrawer] = useState(false), first = useRef(true);
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    const extra = document.querySelector('main h1')?.textContent;
    document.title = extra ? `${extra} · Arcanum` : 'Arcanum';
    if (first.current) { first.current = false; return; }
    window.scrollTo(0, 0); main.current?.focus({ preventScroll: true });
  }, [pathname]);
  return (
    <div className="lg:flex">
      <a href="#contenido" className="fixed -top-20 left-3 z-50 bg-surface p-3 focus:top-3">Saltar al contenido</a>
      <aside className={cn('wood sticky top-0 z-20 hidden h-dvh shrink-0 flex-col gap-6 overflow-y-auto border-r-[3px] border-double border-[#8a6a38] p-3 pt-5 lg:flex', small ? 'w-[4.6rem]' : 'w-64')}>
        <Nav small={small} />
        <button type="button" onClick={() => setSmall(!small)} aria-label={small ? 'Expandir menú' : 'Contraer menú'} className={cn('mt-auto flex min-h-11 items-center gap-3 rounded-[3px] px-3 text-muted hover:bg-white/5 hover:text-ink', small && 'justify-center px-0')}>
          {small ? <PanelLeftOpen className="size-5" /> : <><PanelLeftClose className="size-5" />Contraer menú</>}
        </button>
      </aside>
      <D.Root open={drawer} onOpenChange={setDrawer}>
        <D.Portal><D.Overlay className="fixed inset-0 z-40 bg-black/65 lg:hidden" />
          <D.Content aria-describedby={undefined} className="wood fixed inset-y-0 left-0 z-50 flex w-72 max-w-[86vw] flex-col gap-6 overflow-y-auto border-r-[3px] border-double border-[#8a6a38] p-4 lg:hidden">
            <D.Title className="sr-only">Menú</D.Title><Nav onGo={() => setDrawer(false)} />
            <D.Close className="mt-auto min-h-11 rounded-[3px] border">Cerrar menú</D.Close>
          </D.Content></D.Portal>
      </D.Root>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-10 border-b bg-bg">
          <div className="mx-auto flex max-w-[84rem] items-center gap-0.5 px-4 py-2.5 sm:gap-2 sm:px-8">
            <Button variant="ghost" size="icon" className="-ml-2 shrink-0 lg:hidden" onClick={() => setDrawer(true)} aria-label="Abrir menú"><MenuIcon /></Button>
            <GlobalSearch />
            <Button variant="primary" className="ml-auto max-sm:size-11 max-sm:px-0" onClick={() => show({ kind: 'add' })}><Plus /><span className="max-sm:sr-only">Agregar libro</span></Button>
            <Notices />
            <Button variant="ghost" size="icon" className="max-sm:hidden" onClick={switchTheme} aria-label={theme === 'dark' ? 'Usar modo claro' : 'Usar modo oscuro'}>{theme === 'dark' ? <Sun /> : <Moon />}</Button>
            <Menu>
              <MenuTrigger asChild><Button variant="ghost" size="icon" aria-label="Perfil"><UserRound /></Button></MenuTrigger>
              <MenuContent>
                <p className="px-3 py-2 font-serif text-xl font-semibold">{lib.settings.name || 'Tu perfil'}</p>
                <MenuItem className="sm:hidden" onSelect={switchTheme}>{theme === 'dark' ? <Sun /> : <Moon />}{theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}</MenuItem>
                <MenuItem onSelect={() => navigate('/settings')}><Settings />Configuración</MenuItem>
                <MenuItem onSelect={() => void signOut()}><LogOut />Cerrar sesión</MenuItem>
              </MenuContent>
            </Menu>
          </div>
        </header>
        {DEMO && <p className="border-b bg-deep px-4 py-1.5 text-center text-sm text-muted">Demostración: precios, stock, compras y lecturas son ficticios. Los cambios se pierden al recargar.</p>}
        <main id="contenido" ref={main} tabIndex={-1} className="mx-auto max-w-[84rem] px-4 pt-6 pb-20 outline-none sm:px-8 sm:pt-8">
            <motion.div key={pathname} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .28, ease: 'easeOut' }}><Outlet /></motion.div>
        </main>
      </div>
    </div>
  );
}

function Gate() {
  const { data, isError, refetch } = useLibraryQuery();
  useEffect(() => {
    // En un equipo nuevo, usa el tema guardado en la cuenta.
    if (data?.settings.onboarded && !DEMO) try { if (!localStorage.getItem('arcanum-tema')) setTheme(data.settings.theme); } catch { /* sin almacenamiento */ }
  }, [data?.settings.onboarded, data?.settings.theme]);
  if (data) return <DialogProvider>{data.settings.onboarded ? <Shell /> : <Welcome />}</DialogProvider>;
  return (
    <main className="grid min-h-dvh place-content-center justify-items-center gap-4 px-5 text-center"><Emblem className="w-24 text-gold" />
      {isError ? <><h1>No se pudo abrir tu biblioteca</h1><p className="text-muted">Revisa tu conexión. Si es la primera vez, confirma que ejecutaste las migraciones de Supabase.</p>
        <div className="flex gap-2"><Button variant="primary" onClick={() => refetch()}>Reintentar</Button><Button onClick={() => void signOut()}>Cerrar sesión</Button></div></>
        : <p role="status" className="font-serif text-2xl">Abriendo tu biblioteca…</p>}
    </main>
  );
}

export function Layout() {
  const auth = useAuth();
  if (auth === 'loading') return null;
  return auth === 'in' ? <Gate /> : <Navigate to="/login" replace />;
}
