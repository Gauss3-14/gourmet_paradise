// Presentación de un producto con su formulario para agregar al carrito.

import { crearElemento } from "../../core/plantilla.js";
import { moneda } from "../../core/formato.js";

export async function crearVarianteItem(variante, { onAgregar }) {
    const nodo = await crearElemento("variante-item", {
        presentacion: variante.presentacion,
        sku: variante.sku,
        precio: moneda(variante.precio_efectivo),
        stock: variante.disponible ? `Stock: ${variante.stock} unids.` : "Agotado"
    });

    const precioRegular = nodo.querySelector('[data-campo="precio-regular"]');
    const hayOferta =
        variante.precio_oferta_num > 0 && variante.precio_oferta_num < variante.precio_regular_num;

    if (hayOferta) {
        precioRegular.textContent = moneda(variante.precio_regular_num);
    } else if (precioRegular) {
        precioRegular.remove();
    }

    const formulario = nodo.querySelector("form");
    const input = nodo.querySelector('input[type="number"]');
    const etiquetaStock = nodo.querySelector('[data-campo="stock"]');

    if (!variante.disponible) {
        nodo.classList.add("variante-agotada");
        etiquetaStock.classList.add("stock-agotado");
        formulario.remove();
        return nodo;
    }

    input.max = String(variante.stock);

    formulario.addEventListener("submit", async (evento) => {
        evento.preventDefault();
        const cantidad = Math.max(1, Math.min(variante.stock, Number(input.value) || 1));
        const boton = formulario.querySelector("button");
        boton.disabled = true;
        try {
            await onAgregar(cantidad);
        } finally {
            boton.disabled = false;
        }
    });

    return nodo;
}
