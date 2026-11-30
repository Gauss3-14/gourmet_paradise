// Tarjeta de producto del catálogo. Se reutiliza en /catalogo y en /producto.

import { crearElemento } from "../../core/plantilla.js";
import { estrellas, moneda } from "../../core/formato.js";

export async function crearProductoCard(producto) {
    const categoria = (producto.categoria && producto.categoria.nombre) || "Gourmet";
    const totalVariantes = (producto.variantes || []).length;
    const presentacion = totalVariantes
        ? `${totalVariantes} presentación${totalVariantes === 1 ? "" : "es"}`
        : "Sin presentaciones disponibles";

    const nodo = await crearElemento("producto-card", {
        categoria,
        enlace: producto.nombre,
        presentacion,
        notas: producto.notas_de_cata ? `Cata: ${producto.notas_de_cata}` : "",
        estrellas: estrellas(producto.resumen.promedio),
        resenas: `${producto.resumen.total} reseña${producto.resumen.total === 1 ? "" : "s"}`,
        precio: producto.precio_desde > 0 ? `Desde ${moneda(producto.precio_desde)}` : "Precio no disponible",
        stock: producto.disponible ? `Stock: ${producto.stock_real} unids.` : "Agotado"
    });

    const url = `/producto/${producto.slug}`;
    nodo.querySelector('[data-campo="enlace"]').href = url;
    nodo.querySelector('[data-campo="boton"]').href = url;

    if (!producto.notas_de_cata) {
        const notas = nodo.querySelector('[data-campo="notas"]');
        if (notas) notas.remove();
    }

    if (!producto.disponible) {
        nodo.querySelector('[data-campo="stock"]').classList.add("stock-agotado");
    }

    return nodo;
}
