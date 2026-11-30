// Fila del carrito con sus acciones.

import { crearElemento } from "../../core/plantilla.js";
import { moneda } from "../../core/formato.js";

export async function crearCarritoItem(item, { onActualizar, onQuitar }) {
    const nodo = await crearElemento("carrito-item", {
        nombre: item.nombre_producto,
        categoria: item.categoria,
        presentacion: item.presentacion,
        sku: item.sku,
        precio: moneda(item.precio_unitario),
        stock: `Stock: ${item.stock}`,
        subtotal: moneda(item.subtotal)
    });

    nodo.querySelector('[data-campo="enlace"]').href = `/producto/${item.slug}`;

    if (item.precio_oferta_num > 0 && item.precio_oferta_num < item.precio_regular_num) {
        const contenedor = nodo.querySelector('[data-campo="precio-regular"]');
        const tachado = document.createElement("s");
        tachado.textContent = moneda(item.precio_regular_num);
        contenedor.replaceChildren(tachado);
    } else {
        nodo.querySelector('[data-campo="precio-regular"]').remove();
    }

    if (item.excede_stock) {
        nodo.classList.add("fila-error");
    }

    const formulario = nodo.querySelector("form");
    const input = nodo.querySelector('input[type="number"]');
    input.value = String(item.cantidad);
    input.max = String(item.stock);

    formulario.addEventListener("submit", async (evento) => {
        evento.preventDefault();
        const cantidad = Math.max(1, Number(input.value) || 1);
        const boton = formulario.querySelector("button");
        boton.disabled = true;
        try {
            await onActualizar(cantidad);
        } finally {
            boton.disabled = false;
        }
    });

    nodo.querySelector('[data-accion="quitar"]').addEventListener("click", async (evento) => {
        evento.currentTarget.disabled = true;
        await onQuitar();
    });

    return nodo;
}
