import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { Cabinet } from '@/art/Cabinet';
import { Emblem, Flourish } from '@/art/Emblem';
import { Button, Field } from '@/components/ui';
import { DEMO } from '@/lib/env';
import { calm, enterDemo, entrance, signIn, useAuth } from '@/lib/session';
import { db } from '@/lib/supabase';

/** Duración de la entrada, en milisegundos: abrir y mirar, y luego cruzar. Un toque la salta. */
const LOOK = 3400, CROSS = 600;

export default function Login() {
  const navigate = useNavigate(), auth = useAuth(), timer = useRef(0), cabinet = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<'idle' | 'busy' | 'open' | 'cross'>('idle'), [move, setMove] = useState(''), [forgot, setForgot] = useState(false), [error, setError] = useState(''), [sent, setSent] = useState(false);
  useEffect(() => { document.title = 'Entrar · Arcanum'; void import('./Dashboard'); if (entrance()) document.documentElement.dataset.entrance = ''; return () => { clearTimeout(timer.current); delete document.documentElement.dataset.entrance; }; }, []);
  if (auth === 'loading') return null;
  if (auth === 'in' && phase === 'idle') return <Navigate to="/dashboard" replace />;
  const open = phase === 'open' || phase === 'cross', enter = () => { clearTimeout(timer.current); navigate('/dashboard'); };
  const openDoors = () => {
    setPhase('open');
    if ((calm() && !entrance()) || !cabinet.current) return enter();
    // El armario avanza al centro de la pantalla y crece hasta que quepan las puertas abiertas.
    (document.activeElement as HTMLElement | null)?.blur();
    const box = cabinet.current.getBoundingClientRect(), w = document.documentElement.clientWidth, h = window.innerHeight;
    const scale = Math.max(1, Math.min(w * .96 / (box.width * 1.32), h * .9 / box.height, 1.6));
    setMove(`translate(${w / 2 - box.left - box.width / 2}px, ${h / 2 - box.top - scrollY - box.height / 2}px) scale(${scale})`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    timer.current = window.setTimeout(() => { setPhase('cross'); timer.current = window.setTimeout(enter, CROSS); }, LOOK);
  };
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setPhase('busy'); setError('');
    if (forgot) {
      const { error } = await db().auth.resetPasswordForEmail(f.email.trim(), { redirectTo: `${location.origin}/reset` });
      setPhase('idle');
      return error ? setError(error.status === 429 ? 'Ya pediste un enlace hace poco. Espera unos minutos.' : 'No se pudo enviar el enlace. Intenta otra vez.') : setSent(true);
    }
    const problem = await signIn(f.email.trim(), f.password);
    if (problem) { setError(problem); setPhase('idle'); } else openDoors();
  };
  return (
    <main data-theme="dark" onClick={open ? enter : undefined} className="relative grid min-h-dvh items-center justify-items-center gap-6 overflow-hidden bg-[#0f0b16] px-5 py-8 text-ink lg:grid-cols-2 lg:gap-0 lg:py-4">
      <div aria-hidden="true" className={`absolute inset-0 bg-[radial-gradient(circle_at_50%_24%,#4a2a35,transparent_60%)] transition-opacity duration-1000 lg:bg-[radial-gradient(circle_at_26%_60%,#4a2a35,transparent_46%)] ${open ? 'opacity-0' : ''}`} />
      <div aria-hidden="true" className={`fixed inset-0 bg-[radial-gradient(circle_at_50%_55%,#6b4030,#2c1a26_38%,transparent_72%)] transition-opacity duration-[2400ms] ${open ? '' : 'opacity-0'}`} />
      <div ref={cabinet} className="z-10 transition-transform duration-[1600ms] ease-[cubic-bezier(.45,.05,.2,1)]" style={{ transform: move || undefined }}>
        <div className={`transition-[transform,opacity] ease-in ${phase === 'cross' ? 'scale-150 opacity-0' : ''}`} style={{ transitionDuration: `${CROSS}ms` }}><Cabinet open={open} className="h-[38dvh] max-h-[860px] lg:h-[92dvh]" /></div>
      </div>
      <div className={`z-10 w-full max-w-sm text-center transition-opacity duration-500 ${open ? 'opacity-0' : ''}`}>
        <Emblem className="mx-auto w-24 text-[#c8a45d] max-lg:hidden" />
        <h1 className="mt-3 font-logo text-[clamp(2.3rem,7vw,3.4rem)] tracking-[.1em] text-[#ebcb85]">ARCANUM</h1>
        <p className="mt-1 font-serif text-2xl font-medium text-muted italic">Tu biblioteca secreta de lecturas</p>
        <Flourish className="mx-auto my-5 w-60 text-[#c8a45d]" />
        {DEMO ? <><Button variant="primary" className="min-h-13 w-full text-lg" disabled={open} onClick={() => { enterDemo(); openDoors(); }}>Abrir las puertas</Button>
          <p className="mt-4 text-sm text-muted">Modo demostración: datos ficticios, sin cuenta ni contraseña.</p></>
          : auth === 'unconfigured' ? <p role="alert">Falta conectar Supabase. Completa el archivo .env.local y reinicia la aplicación.</p>
          : sent ? <><p role="status">Si ese correo tiene acceso, recibirás un enlace para crear una contraseña nueva.</p><Button className="mt-5" onClick={() => { setSent(false); setForgot(false); }}>Volver</Button></>
          : <form className="grid gap-4 text-left" onSubmit={submit}>
              <Field label="Correo"><input className="field" name="email" type="email" autoComplete="username" required /></Field>
              {!forgot && <Field label="Contraseña"><input className="field" name="password" type="password" autoComplete="current-password" required /></Field>}
              {error && <p role="alert" className="text-wine">{error}</p>}
              <Button type="submit" variant="primary" className="min-h-12 text-base" disabled={phase !== 'idle'}>{phase === 'busy' ? 'Un momento…' : forgot ? 'Enviarme un enlace' : 'Abrir las puertas'}</Button>
              <button type="button" className="link min-h-10 justify-self-center" onClick={() => { setForgot(!forgot); setError(''); }}>{forgot ? 'Volver a entrar' : 'Olvidé mi contraseña'}</button>
            </form>}
      </div>
    </main>
  );
}
