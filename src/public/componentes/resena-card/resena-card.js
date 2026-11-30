// Tarjeta de reseña. Se usa en /producto y en /resenas.

import { crearElemento } from "../../core/plantilla.js";
import { estrellas, fecha } from "../../core/formato.js";

export async function crearResenaCard(resena, { mostrarProducto = false } = {}) {
    const nodo = await crearElemento("resena-card", {
        producto: mostrarProducto
            ? `🍷 ${resena.producto && resena.producto.nombre ? resena.producto.nombre : ""}`
            : "",
        autor: (resena.usuario && resena.usuario.nombre) || "Usuario",
        fecha: fecha(resena.fecha_resena),
        estrellas: estrellas(resena.calificacion),
        texto: resena.comentario
    });

    const enlaceAutor = nodo.querySelector('[data-campo="autor"]');
    if (resena.usuario && resena.usuario.id_usuario) {
        enlaceAutor.href = `/perfil/${resena.usuario.id_usuario}`;
    }

    if (!mostrarProducto) {
        const etiquetaProducto = nodo.querySelector('[data-campo="producto"]');
        if (etiquetaProducto) etiquetaProducto.remove();
    }

    if (!resena.compra_verificada) {
        const verificada = nodo.querySelector('[data-campo="verificada"]');
        if (verificada) verificada.remove();
    }

    return nodo;
}
