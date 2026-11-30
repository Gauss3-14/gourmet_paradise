// Reseñas de productos con filtros por producto y calificación.

import { arrancar } from "../../core/arranque.js";
import { api } from "../../core/api.js";
import { crearResenaCard } from "../../componentes/resena-card/resena-card.js";
import { crearPaginacion } from "../../componentes/paginacion/paginacion.js";
import { crearStatCard } from "../../componentes/stat-card/stat-card.js";

const usuario = await arrancar({ requiereSesion: true });

if (usuario) {
    await iniciar();
}

async function iniciar() {
    const parametros = new URLSearchParams(location.search);
    const producto = parametros.get("producto") || "";
    const calificacion = parametros.get("calificacion") || "";
    const pagina = Math.max(1, Number.parseInt(parametros.get("pagina"), 10) || 1);

    const datos = await api.get("/api/comunidad/resenas", { producto, calificacion, pagina });

    await pintarStats(datos);
    pintarFiltros(datos, producto, calificacion);
    await pintarResenas(datos.resenas);
    await pintarPaginacion(datos, { producto, calificacion });
}

async function pintarStats(datos) {
    const tarjetas = await Promise.all([
        crearStatCard(datos.totalGeneral, "Reseñas publicadas"),
        crearStatCard(datos.promedio, "Promedio general"),
        crearStatCard(datos.total, "Resultados del filtro")
    ]);

    document.getElementById("stats").replaceChildren(...tarjetas);
}

function pintarFiltros(datos, producto, calificacion) {
    const selectProducto = document.getElementById("producto");

    for (const item of datos.productos) {
        const opcion = document.createElement("option");
        opcion.value = String(item._id);
        opcion.textContent = `${item.nombre} (${item.resenas_count})`;
        if (String(item._id) === String(producto)) opcion.selected = true;
        selectProducto.append(opcion);
    }

    document.getElementById("calificacion").value = calificacion;
}

async function pintarResenas(resenas) {
    const contenedor = document.getElementById("resenas-lista");
    const vacio = document.getElementById("resenas-vacio");

    if (!resenas.length) {
        vacio.hidden = false;
        contenedor.replaceChildren();
        return;
    }

    vacio.hidden = true;

    const tarjetas = await Promise.all(
        resenas.map((resena) =>
            crearResenaCard(resena, { mostrarProducto: true, mostrarPie: true })
        )
    );

    contenedor.replaceChildren(...tarjetas);
}

async function pintarPaginacion(datos, filtros) {
    const contenedor = document.getElementById("paginacion");
    const paginacion = await crearPaginacion({
        pagina: datos.pagina,
        totalPaginas: datos.totalPaginas,
        filtros,
        base: "/resenas"
    });

    if (paginacion) {
        contenedor.replaceChildren(paginacion);
    } else {
        contenedor.replaceChildren();
    }
}
