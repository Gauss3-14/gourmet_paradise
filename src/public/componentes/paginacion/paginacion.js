// Paginación con enlaces reales: la página se recarga leyendo el query string.
// Así la URL queda compartible y funciona sin estado en el cliente.

import { hidratar } from "../../core/plantilla.js";

function urlConPagina(base, filtros, pagina) {
    const parametros = new URLSearchParams();
    for (const [clave, valor] of Object.entries(filtros || {})) {
        if (valor) parametros.set(clave, valor);
    }
    parametros.set("pagina", String(pagina));
    return `${base}?${parametros.toString()}`;
}

export async function crearPaginacion({ pagina, totalPaginas, filtros, base = "/catalogo", detalle = "" }) {
    if (!totalPaginas || totalPaginas <= 1) return null;

    const fragmento = await hidratar("paginacion", {
        info: `Página ${pagina} de ${totalPaginas}${detalle ? ` · ${detalle}` : ""}`
    });

    const anterior = fragmento.querySelector('[data-campo="anterior"]');
    const siguiente = fragmento.querySelector('[data-campo="siguiente"]');

    if (pagina > 1) {
        anterior.href = urlConPagina(base, filtros, pagina - 1);
    } else {
        anterior.remove();
    }

    if (pagina < totalPaginas) {
        siguiente.href = urlConPagina(base, filtros, pagina + 1);
    } else {
        siguiente.remove();
    }

    return fragmento;
}
