// Fila de ticket para la bandeja de soporte.

import { crearElemento } from "../../core/plantilla.js";
import { tiempo } from "../../core/formato.js";
import { etiquetaCategoriaTicket, clasePrioridad } from "../../core/social.js";
import { crearBadgeEstadoTicket } from "../../core/pedidos.js";

export async function crearTicketFila(ticket, { esStaff = false } = {}) {
    const nodo = await crearElemento("ticket-fila", {
        numero: ticket.numero_ticket,
        asunto: ticket.asunto,
        "cliente": (ticket.usuario && ticket.usuario.nombre) || "-",
        categoria: etiquetaCategoriaTicket(ticket.categoria),
        mensajes: String(ticket.mensajes_count || 0),
        actualizado: tiempo(ticket.actualizado_en || ticket.creado_en)
    });

    const prioridad = nodo.querySelector('[data-campo="prioridad"]');
    const badgePrioridad = document.createElement("span");
    badgePrioridad.className = `badge ${clasePrioridad(ticket.prioridad)}`;
    badgePrioridad.textContent = ticket.prioridad;
    prioridad.append(badgePrioridad);

    nodo.querySelector('[data-campo="estado"]').replaceChildren(
        crearBadgeEstadoTicket(ticket.estado)
    );

    const accion = nodo.querySelector('[data-campo="accion"]');
    const enlace = document.createElement("a");
    enlace.className = "btn btn-secondary btn-sm";
    enlace.href = `/soporte/${ticket._id}`;
    enlace.textContent = "Abrir";
    accion.append(enlace);

    if (!esStaff) {
        nodo.querySelector('[data-campo="cliente"]').remove();
    }

    return nodo;
}
