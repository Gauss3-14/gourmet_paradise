// Elemento de la bandeja de notificaciones.

import { crearElemento } from "../../core/plantilla.js";
import { fecha } from "../../core/formato.js";
import { iconoNotificacion } from "../../core/social.js";
import { crearEnlace, crearBoton } from "../../core/dom.js";

export async function crearNotifItem(notificacion, { onLeer } = {}) {
    const nodo = await crearElemento("notif-item", {
        icono: iconoNotificacion(notificacion.tipo),
        titulo: notificacion.titulo,
        mensaje: notificacion.mensaje,
        fecha: fecha(notificacion.creado_en)
    });

    if (!notificacion.leida) nodo.classList.add("no-leida");

    const acciones = nodo.querySelector(".notif-acciones");

    if (!notificacion.leida) {
        acciones.append(
            crearBoton("Marcar leída", "btn btn-primary btn-sm", async (evento) => {
                evento.currentTarget.disabled = true;
                if (onLeer) await onLeer();
            })
        );
    } else if (notificacion.url && notificacion.url !== "/notificaciones") {
        acciones.append(crearEnlace("Abrir", notificacion.url, "btn btn-secondary btn-sm"));
    }

    return nodo;
}
