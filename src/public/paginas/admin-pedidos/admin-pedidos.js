// Bandeja administrativa de pedidos: resumen, filtros, tabla y paginación.

import { arrancar } from "../../core/arranque.js";
import { api } from "../../core/api.js";
import { crearPedidoFila } from "../../componentes/pedido-fila/pedido-fila.js";
import { crearPaginacion } from "../../componentes/paginacion/paginacion.js";
import { crearStatCard } from "../../componentes/stat-card/stat-card.js";
import { moneda } from "../../core/formato.js";
import { toast } from "../../componentes/toast/toast.js";

const usuario = await arrancar({ requiereSesion: true });

if (usuario) {
    if (!usuario.puede_ver_pedidos) {
        location.replace("/comunidad");
    } else {
        await iniciar();
    }
}

async function iniciar() {
    const parametros = new URLSearchParams(location.search);
    const estado = parametros.get("estado") || "todos";
    const q = parametros.get("q") || "";
    const pagina = Math.max(1, Number.parseInt(parametros.get("pagina"), 10) || 1);

    document.getElementById("q").value = q;
    document.getElementById("estado").value = estado;

    let datos;

    try {
        datos = await api.get("/api/admin/pedidos", { estado, q, pagina });
    } catch (error) {
        if (error.status === 403) {
            location.replace("/comunidad");
            return;
        }
        toast(error.message, "error", 7000);
        return;
    }

    await pintarStats(datos);
    await pintarFilas(datos.pedidos);
    await pintarPaginacion(datos, { estado: datos.filtro, q: datos.q });
}

async function pintarStats(datos) {
    const conteos = datos.conteos || {};
    const activos =
        (conteos.PAGADO || 0) + (conteos.EN_PREPARACION || 0) + (conteos.ENVIADO || 0);

    const tarjetas = await Promise.all([
        crearStatCard(datos.resumen.pedidos, "Pedidos del filtro"),
        crearStatCard(moneda(datos.resumen.total), "Ventas del filtro"),
        crearStatCard(activos, "Pedidos activos"),
        crearStatCard(conteos.ENTREGADO || 0, "Entregados")
    ]);

    document.getElementById("stats").replaceChildren(...tarjetas);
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

    const filas = await Promise.all(pedidos.map((pedido) => crearPedidoFila(pedido, { modo: "admin" })));
    cuerpo.replaceChildren(...filas);
}

async function pintarPaginacion(datos, filtros) {
    const contenedor = document.getElementById("paginacion");
    const total = Number(datos.total) || 0;

    const paginacion = await crearPaginacion({
        pagina: datos.pagina,
        totalPaginas: datos.totalPaginas,
        filtros,
        base: "/admin/pedidos",
        detalle: `${total} pedido${total === 1 ? "" : "s"}`
    });

    if (paginacion) {
        contenedor.replaceChildren(paginacion);
    } else {
        contenedor.replaceChildren();
    }
}
