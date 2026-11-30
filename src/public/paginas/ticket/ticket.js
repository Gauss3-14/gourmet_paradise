// Hilo de un ticket de soporte: mensajes, respuesta y gestión de estado.

import { arrancar } from "../../core/arranque.js";
import { api } from "../../core/api.js";
import { crearBurbuja } from "../../componentes/burbuja/burbuja.js";
import { crearBadgeEstadoTicket, etiquetaEstadoTicket } from "../../core/pedidos.js";
import { etiquetaCategoriaTicket, clasePrioridad } from "../../core/social.js";
import { fecha, fechaCorta, tiempo } from "../../core/formato.js";
import { toast } from "../../componentes/toast/toast.js";

const usuario = await arrancar({ requiereSesion: true });

if (usuario) {
    await iniciar(usuario);
}

async function iniciar(usuarioActual) {
    const id = location.pathname.split("/").filter(Boolean).pop();
    let datos;

    try {
        datos = await api.get(`/api/soporte/${encodeURIComponent(id)}`);
    } catch (error) {
        document.getElementById("ticket-error").hidden = false;
        return;
    }

    const { ticket, mensajes, esStaff } = datos;

    document.title = `Ticket ${ticket.numero_ticket} — Gourmet Paradise`;
    document.getElementById("ticket-contenido").hidden = false;

    pintarCabecera(ticket, esStaff);
    await pintarHilo(mensajes, usuarioActual);
    pintarInfo(ticket);
    conectarRespuesta(ticket, esStaff);
    pintarGestion(ticket, esStaff);
}

function pintarCabecera(ticket, esStaff) {
    document.getElementById("ticket-numero").textContent = ticket.numero_ticket;
    document.getElementById("ticket-asunto").textContent = ticket.asunto;
    document.getElementById("ticket-estado").replaceChildren(crearBadgeEstadoTicket(ticket.estado));

    const meta = document.getElementById("ticket-meta");
    const partes = [
        `👤 ${ticket.usuario && ticket.usuario.nombre ? ticket.usuario.nombre : "-"}`
    ];

    if (esStaff && ticket.usuario && ticket.usuario.email) {
        partes.push(`✉️ ${ticket.usuario.email}`);
    }

    partes.push(`📂 ${etiquetaCategoriaTicket(ticket.categoria)}`);
    partes.push(`💬 ${ticket.mensajes_count || 0} mensajes`);
    partes.push(`🕒 ${fecha(ticket.creado_en)}`);

    for (const texto of partes) {
        const span = document.createElement("span");
        span.textContent = texto;
        meta.append(span);
    }

    const badge = document.createElement("span");
    badge.className = `badge ${clasePrioridad(ticket.prioridad)}`;
    badge.textContent = ticket.prioridad;

    const prioridad = document.createElement("span");
    prioridad.textContent = "⚡ ";
    prioridad.append(badge);
    meta.append(prioridad);

    if (ticket.pedido && ticket.pedido.id_pedido) {
        document.getElementById("ticket-pedido").hidden = false;
        const enlace = document.getElementById("ticket-pedido-enlace");
        enlace.href = `/pedido/${ticket.pedido.id_pedido}`;
        document.getElementById("ticket-pedido-numero").textContent = ticket.pedido.numero_pedido;
    }
}

async function pintarHilo(mensajes, usuarioActual) {
    if (!mensajes.length) {
        document.getElementById("hilo-vacio").hidden = false;
        return;
    }

    const burbujas = await Promise.all(
        mensajes.map((mensaje) => crearBurbuja(mensaje, { usuarioId: usuarioActual._id }))
    );

    document.getElementById("hilo").replaceChildren(...burbujas);
}

function pintarInfo(ticket) {
    const contenedor = document.getElementById("ticket-info");
    const filas = [
        ["Estado", etiquetaEstadoTicket(ticket.estado)],
        ["Prioridad", ticket.prioridad],
        ["Categoría", etiquetaCategoriaTicket(ticket.categoria)],
        ["Creado", fechaCorta(ticket.creado_en)],
        ["Último mensaje", tiempo(ticket.ultimo_mensaje_en)]
    ];

    if (ticket.cerrado_en) {
        filas.push(["Cerrado", fechaCorta(ticket.cerrado_en)]);
    }

    for (const [etiqueta, valor] of filas) {
        const caja = document.createElement("div");
        caja.className = "stat-mini";
        const span = document.createElement("span");
        span.textContent = etiqueta;
        const fuerte = document.createElement("strong");
        fuerte.textContent = valor;
        caja.append(span, fuerte);
        contenedor.append(caja);
    }
}

function conectarRespuesta(ticket, esStaff) {
    if (esStaff) {
        document.getElementById("linea-interna").hidden = false;
    }

    const formulario = document.getElementById("form-respuesta");

    formulario.addEventListener("submit", async (evento) => {
        evento.preventDefault();
        const boton = document.getElementById("btn-responder");
        boton.disabled = true;

        try {
            const datos = new FormData(formulario);
            await api.post(`/api/soporte/${ticket._id}/mensajes`, {
                mensaje: datos.get("mensaje"),
                es_interno: datos.get("es_interno") === "on"
            });
            location.reload();
        } catch (error) {
            toast(error.message, "error", 7000);
            boton.disabled = false;
        }
    });
}

function pintarGestion(ticket, esStaff) {
    if (!esStaff) return;

    document.getElementById("panel-gestion").hidden = false;
    document.getElementById("estado").value = ticket.estado;

    document.getElementById("form-estado").addEventListener("submit", async (evento) => {
        evento.preventDefault();
        const boton = document.getElementById("btn-estado");
        boton.disabled = true;

        try {
            const resultado = await api.patch(`/api/soporte/${ticket._id}/estado`, {
                estado: document.getElementById("estado").value
            });
            toast(resultado.mensaje, "ok");
            setTimeout(() => location.reload(), 700);
        } catch (error) {
            toast(error.message, "error", 7000);
            boton.disabled = false;
        }
    });
}
