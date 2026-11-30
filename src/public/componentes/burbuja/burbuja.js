// Mensaje del hilo de un ticket.

import { crearElemento } from "../../core/plantilla.js";
import { fecha } from "../../core/formato.js";

export async function crearBurbuja(mensaje, { usuarioId } = {}) {
    const nodo = await crearElemento("burbuja", {
        autor: mensaje.autor.nombre,
        rol: mensaje.autor.rol,
        fecha: fecha(mensaje.creado_en),
        mensaje: mensaje.mensaje
    });

    if (Number(mensaje.autor.id_usuario) === Number(usuarioId)) {
        nodo.classList.add("propia");
    }

    if (mensaje.es_interno) {
        nodo.classList.add("interna");
        nodo.querySelector('[data-campo="interna"]').hidden = false;
    }

    return nodo;
}
