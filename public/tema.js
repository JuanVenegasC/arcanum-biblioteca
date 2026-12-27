// Aplica el tema antes de dibujar, para que no parpadee. Va en un archivo propio: la página no acepta código incrustado.
try { document.documentElement.dataset.theme = localStorage.getItem('arcanum-tema') === 'light' ? 'light' : 'dark'; } catch { /* almacenamiento bloqueado: queda el tema oscuro */ }
