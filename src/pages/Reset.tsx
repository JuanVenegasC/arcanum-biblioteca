import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Emblem } from '@/art/Emblem';
import { Button, Field } from '@/components/ui';
import { useAuth } from '@/lib/session';
import { db } from '@/lib/supabase';

/** Destino del enlace de recuperación: Supabase abre una sesión temporal y aquí se elige la contraseña nueva. */
export default function Reset() {
  const auth = useAuth(), navigate = useNavigate(), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  if (auth === 'loading') return null;
  return (
    <main className="mx-auto grid min-h-dvh max-w-sm content-center px-5 text-center"><Emblem className="mx-auto w-20 text-gold" />
      {auth !== 'in' ? <><h1 className="mt-4">Enlace vencido</h1><p className="mt-2 text-muted">Pide uno nuevo desde la entrada.</p><Button asChild className="mt-6"><Link to="/login">Ir a la entrada</Link></Button></>
        : <><h1 className="mt-4">Contraseña nueva</h1><form className="mt-6 grid gap-4 text-left" onSubmit={async e => {
          e.preventDefault(); const f = new FormData(e.currentTarget), password = String(f.get('password'));
          if (password !== f.get('again')) return setError('Las contraseñas no coinciden.');
          setBusy(true); const { error } = await db().auth.updateUser({ password }); setBusy(false);
          if (error) setError(error.code === 'same_password' ? 'Usa una contraseña distinta a la anterior.' : error.code === 'weak_password' ? 'Esa contraseña es muy débil. Usa una más larga.' : 'No se pudo guardar. Pide un enlace nuevo.'); else navigate('/dashboard');
        }}>
          <Field label="Contraseña nueva" hint="Al menos 10 caracteres."><input className="field" name="password" type="password" minLength={10} autoComplete="new-password" required /></Field>
          <Field label="Repítela"><input className="field" name="again" type="password" autoComplete="new-password" required /></Field>
          {error && <p role="alert" className="text-wine">{error}</p>}<Button type="submit" variant="primary" disabled={busy}>Guardar contraseña</Button></form></>}
    </main>
  );
}
