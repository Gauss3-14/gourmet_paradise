// Bandeja de soporte: tickets propios o de todos los clientes para staff.

import { arrancar } from "../../core/arranque.js";
import { api } from "../../core/api.js";
import { crearTicketFila } from "../../componentes/ticket-fila/ticket-fila.js";

const usuario = await arrancar({ requiereSesion: true });

if (usuario) {
    await iniciar();
}

async function iniciar() {
    const parametros = new URLSearchParams(location.search);
    const estado = parametros.get("estado") || "todos";

    const datos = await api.get("/api/soporte", { filtro: estado });

    document.getElementById("soporte-titulo").textContent = datos.esStaff
        ? "Bandeja de soporte"
        : "Mis tickets de soporte";
    document.getElementById("soporte-subtitulo").textContent = datos.esStaff
        ? "Atiende los tickets de todos los clientes"
        : "Revisa el estado de tus solicitudes postventa";

    pintarTabs(estado, datos.conteos);
    pintarCabecera(datos.esStaff);
    await pintarFilas(datos.tickets, datos.esStaff);
}

function pintarTabs(estadoActual, conteos) {
    const contenedor = document.getElementById("tabs-soporte");

    const tabs = [
        { valor: "todos", texto: `Todos (${conteos.todos || 0})` },
        { valor: "abierto", texto: `Abiertos (${conteos.abierto || 0})` },
        { valor: "en_proceso", texto: `En proceso (${conteos.en_proceso || 0})` },
        { valor: "resuelto", texto: `Resueltos (${conteos.resuelto || 0})` },
        { valor: "cerrado", texto: `Cerrados (${conteos.cerrado || 0})` }
    ];

    for (const tab of tabs) {
        const enlace = document.createElement("a");
        enlace.className = `tab-btn${estadoActual === tab.valor ? " activo" : ""}`;
        enlace.href = tab.valor === "todos" ? "/soporte" : `/soporte?estado=${tab.valor}`;
        enlace.textContent = tab.texto;
        contenedor.append(enlace);
    }
}

function pintarCabecera(esStaff) {
    const cabecera = document.getElementById("soporte-cabecera");
    const columnas = ["Ticket", "Asunto"];

    if (esStaff) columnas.push("Cliente");
    columnas.push("Categoría", "Prioridad", "Estado", "Mensajes", "Actualizado", "");

    for (const columna of columnas) {
        const th = document.createElement("th");
        th.textContent = columna;
        cabecera.append(th);
    }
}

async function pintarFilas(tickets, esStaff) {
    const tabla = document.getElementById("soporte-tabla");
    const vacio = document.getElementById("soporte-vacio");
    const cuerpo = document.getElementById("soporte-items");

    if (!tickets.length) {
        tabla.hidden = true;
        vacio.hidden = false;
        cuerpo.replaceChildren();
        return;
    }

    vacio.hidden = true;
    tabla.hidden = false;

    const filas = await Promise.all(
        tickets.map((ticket) => crearTicketFila(ticket, { esStaff }))
    );
    cuerpo.replaceChildren(...filas);
}
