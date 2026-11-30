// Historial de pedidos del usuario, con pestañas por estado y paginación.

import { arrancar } from "../../core/arranque.js";
import { api } from "../../core/api.js";
import { crearPedidoFila } from "../../componentes/pedido-fila/pedido-fila.js";
import { crearPaginacion } from "../../componentes/paginacion/paginacion.js";

const usuario = await arrancar({ requiereSesion: true });

if (usuario) {
    await iniciar();
}

async function iniciar() {
    const parametros = new URLSearchParams(location.search);
    const estado = parametros.get("estado") || "todos";
    const pagina = Math.max(1, Number.parseInt(parametros.get("pagina"), 10) || 1);

    const datos = await api.get("/api/tienda/pedidos", { estado, pagina });

    pintarTabs(datos);
    await pintarFilas(datos.pedidos);
    await pintarPaginacion(datos);
}

function pintarTabs(datos) {
    const contenedor = document.getElementById("tabs-pedidos");
    const conteos = datos.conteos || {};

    const tabs = [
        { valor: "todos", etiqueta: `Todos (${conteos.todos || 0})` },
        { valor: "PAGADO", etiqueta: `Pagados (${conteos.PAGADO || 0})` },
        { valor: "EN_PREPARACION", etiqueta: `En preparación (${conteos.EN_PREPARACION || 0})` },
        { valor: "ENVIADO", etiqueta: `Enviados (${conteos.ENVIADO || 0})` },
        { valor: "ENTREGADO", etiqueta: `Entregados (${conteos.ENTREGADO || 0})` },
        { valor: "CANCELADO", etiqueta: `Cancelados (${conteos.CANCELADO || 0})` }
    ];

    for (const tab of tabs) {
        const enlace = document.createElement("a");
        enlace.className = `tab-btn${datos.filtro === tab.valor ? " activo" : ""}`;
        enlace.href = tab.valor === "todos" ? "/pedidos" : `/pedidos?estado=${tab.valor}`;
        enlace.textContent = tab.etiqueta;
        contenedor.append(enlace);
    }
}

async function pintarFilas(pedidos) {
    const tabla = document.getElementById("pedidos-tabla");
    const vacio = document.getElementById("pedidos-vacio");
    const cuerpo = document.getElementById("pedidos-items");

    if (!pedidos.length) {
        tabla.hidden = true;
        vacio.hidden = false;
        cuerpo.replaceChildren();
        return;
    }

    vacio.hidden = true;
    tabla.hidden = false;

    const filas = await Promise.all(pedidos.map((pedido) => crearPedidoFila(pedido, { modo: "cliente" })));
    cuerpo.replaceChildren(...filas);
}

async function pintarPaginacion(datos) {
    const contenedor = document.getElementById("paginacion");
    const total = Number(datos.total) || 0;

    const paginacion = await crearPaginacion({
        pagina: datos.pagina,
        totalPaginas: datos.totalPaginas,
        filtros: { estado: datos.filtro },
        base: "/pedidos",
        detalle: `${total} pedido${total === 1 ? "" : "s"}`
    });

    if (paginacion) {
        contenedor.replaceChildren(paginacion);
    } else {
        contenedor.replaceChildren();
    }
}
