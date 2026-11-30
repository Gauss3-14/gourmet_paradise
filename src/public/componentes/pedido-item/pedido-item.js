// Línea de producto dentro de un pedido.

import { crearElemento } from "../../core/plantilla.js";
import { moneda } from "../../core/formato.js";

export async function crearPedidoItem(item, { mostrarPostventa = false } = {}) {
    const nodo = await crearElemento("pedido-item", {
        nombre: item.nombre_producto,
        sku: item.sku,
        presentacion: item.presentacion,
        cantidad: String(item.cantidad),
        precio: moneda(item.precio_unitario_num),
        subtotal: moneda(item.subtotal_linea_num)
    });

    const enlace = nodo.querySelector('[data-campo="enlace"]');
    if (item.producto_slug) {
        enlace.href = `/producto/${item.producto_slug}`;
    } else {
        const fuerte = document.createElement("strong");
        fuerte.textContent = item.nombre_producto;
        enlace.replaceWith(fuerte);
    }

    if (!mostrarPostventa) {
        nodo.querySelector('[data-campo="postventa"]').remove();
        return nodo;
    }

    const celda = nodo.querySelector('[data-campo="postventa"]');
    const boton = document.createElement("a");
    boton.className = `btn ${item.ya_resenada ? "btn-secondary" : "btn-primary"} btn-sm`;

    if (item.ya_resenada) {
        boton.href = `/resenas?producto=${item.id_producto}`;
        boton.textContent = "Ver reseña";
    } else {
        boton.href = `/publicacion/nueva?tipo=resena&producto=${item.id_producto}`;
        boton.textContent = "Reseñar";
    }

    celda.append(boton);
    return nodo;
}
