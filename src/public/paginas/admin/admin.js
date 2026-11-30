// Panel administrativo: métricas, últimos pedidos, tickets, publicaciones y stock.

import { arrancar } from "../../core/arranque.js";
import { api } from "../../core/api.js";
import { crearStatCard } from "../../componentes/stat-card/stat-card.js";
import { crearBadgeEstadoPedido, crearBadgeEstadoTicket } from "../../core/pedidos.js";
import { crearTabla, crearEnlace, crearParrafoVacio } from "../../core/dom.js";
import { moneda, fechaCorta, tiempo, numero } from "../../core/formato.js";
import { toast } from "../../componentes/toast/toast.js";

const usuario = await arrancar({ requiereSesion: true });

if (usuario) {
    if (!usuario.es_admin) {
        location.replace("/catalogo");
    } else {
        await iniciar();
    }
}

async function iniciar() {
    let datos;

    try {
        datos = await api.get("/api/admin/metricas");
    } catch (error) {
        if (error.status === 403) {
            location.replace("/catalogo");
            return;
        }
        toast(error.message, "error", 7000);
        return;
    }

    const metricas = datos.metricas;
    await pintarStats(metricas);
    pintarUltimosPedidos(datos.ultimosPedidos);
    pintarUltimosTickets(datos.ultimosTickets);
    pintarPublicaciones(datos.ultimasPublicaciones);
    pintarStockBajo(datos.stockBajo);
}

async function pintarStats(metricas) {
    const tarjetas = await Promise.all([
        crearStatCard(moneda(metricas.ventas), "Ventas registradas"),
        crearStatCard(metricas.pedidos, "Pedidos totales"),
        crearStatCard(metricas.pedidosActivos, "Pedidos activos"),
        crearStatCard(metricas.usuarios, "Usuarios activos"),
        crearStatCard(metricas.publicaciones, "Publicaciones"),
        crearStatCard(metricas.comentarios, "Comentarios"),
        crearStatCard(metricas.reacciones, "Reacciones"),
        crearStatCard(metricas.ticketsAbiertos + metricas.ticketsEnProceso, "Tickets activos")
    ]);

    document.getElementById("stats").replaceChildren(...tarjetas);
}

function celdaPedido(pedido) {
    const fragmento = document.createDocumentFragment();
    const numeroPedido = document.createElement("strong");
    numeroPedido.textContent = pedido.numero_pedido;

    const fechaPedido = document.createElement("div");
    fechaPedido.className = "texto-suave";
    fechaPedido.textContent = fechaCorta(pedido.fecha_pedido);

    fragmento.append(numeroPedido, fechaPedido);
    return fragmento;
}

function pintarUltimosPedidos(pedidos) {
    const contenedor = document.getElementById("ultimos-pedidos");

    if (!pedidos || !pedidos.length) {
        contenedor.append(crearParrafoVacio("No hay pedidos registrados."));
        return;
    }

    const filas = pedidos.map((pedido) => [
        celdaPedido(pedido),
        pedido.usuario && pedido.usuario.nombre ? pedido.usuario.nombre : "-",
        moneda(numero(pedido.total)),
        crearBadgeEstadoPedido(pedido.estado_pedido),
        crearEnlace("Abrir", `/pedido/${pedido._id}`, "btn btn-secondary btn-sm")
    ]);

    contenedor.append(crearTabla(["Pedido", "Cliente", "Total", "Estado", ""], filas));
}

function pintarUltimosTickets(tickets) {
    const contenedor = document.getElementById("ultimos-tickets");

    if (!tickets || !tickets.length) {
        contenedor.append(crearParrafoVacio("No hay tickets registrados."));
        return;
    }

    const filas = tickets.map((ticket) => {
        const fragmento = document.createDocumentFragment();
        const numeroTicket = document.createElement("strong");
        numeroTicket.textContent = ticket.numero_ticket;
        const asunto = document.createElement("div");
        asunto.className = "texto-suave";
        asunto.textContent = ticket.asunto;
        fragmento.append(numeroTicket, asunto);

        return [
            fragmento,
            ticket.usuario && ticket.usuario.nombre ? ticket.usuario.nombre : "-",
            crearBadgeEstadoTicket(ticket.estado),
            crearEnlace("Abrir", `/soporte/${ticket._id}`, "btn btn-secondary btn-sm")
        ];
    });

    contenedor.append(crearTabla(["Ticket", "Cliente", "Estado", ""], filas));
}

function pintarPublicaciones(publicaciones) {
    const lista = document.getElementById("ultimas-publicaciones");

    if (!publicaciones || !publicaciones.length) {
        const item = document.createElement("li");
        item.append(crearParrafoVacio("No hay publicaciones registradas."));
        lista.append(item);
        return;
    }

    for (const publicacion of publicaciones) {
        const item = document.createElement("li");

        const izquierda = document.createElement("div");
        const autor = crearEnlace("", `/publicacion/${publicacion._id}`);
        const nombre = document.createElement("strong");
        nombre.textContent = publicacion.autor.nombre;
        autor.append(nombre);

        const resumen = document.createElement("div");
        resumen.className = "texto-suave";
        const texto = publicacion.contenido || "";
        resumen.textContent = texto.slice(0, 90) + (texto.length > 90 ? "…" : "");

        izquierda.append(autor, resumen);

        const meta = document.createElement("div");
        meta.className = "lista-admin-meta";

        const chip = document.createElement("span");
        chip.className = `chip ${publicacion.tipo === "resena" ? "chip-resena" : "chip-post"}`;
        chip.textContent = publicacion.tipo === "resena" ? "Reseña" : "Publicación";

        const cuando = document.createElement("span");
        cuando.className = "texto-suave";
        cuando.textContent = tiempo(publicacion.creado_en);

        meta.append(chip, cuando);
        item.append(izquierda, meta);
        lista.append(item);
    }
}

function pintarStockBajo(items) {
    const contenedor = document.getElementById("stock-bajo");

    if (!items || !items.length) {
        contenedor.append(crearParrafoVacio("No hay presentaciones con stock bajo."));
        return;
    }

    const filas = items.map((item) => {
        const fragmento = document.createDocumentFragment();
        const nombre = document.createElement("strong");
        nombre.textContent = item.nombre;
        const codigo = document.createElement("div");
        codigo.className = "texto-suave";
        const code = document.createElement("code");
        code.textContent = item.sku;
        codigo.append(code);
        fragmento.append(nombre, codigo);

        const badge = document.createElement("span");
        badge.className = "badge prioridad-alta";
        badge.textContent = String(item.stock);

        return [fragmento, item.presentacion, badge];
    });

    contenedor.append(crearTabla(["Producto", "Presentación", "Stock"], filas));
}
