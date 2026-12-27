import { Link, useRouteError } from 'react-router';
import { Empty, PageHead } from '@/components/bits';
import { Button } from '@/components/ui';

export const NotFound = () => <><PageHead title="Página no encontrada" /><Empty title="Este pasillo no existe"><p>Revisa la dirección o vuelve al inicio.</p><Button asChild className="mt-5"><Link to="/dashboard">Ir al inicio</Link></Button></Empty></>;
export function ErrorPage() {
  console.error(useRouteError());
  return <main className="grid min-h-dvh place-content-center"><Empty title="No se pudo abrir esta página"><p>Recarga para volver a intentarlo.</p><Button className="mt-5" onClick={() => location.reload()}>Recargar</Button></Empty></main>;
}
