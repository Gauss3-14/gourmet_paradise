// Catálogo: filtros por query string y tarjetas desde la API JSON.

import { arrancar } from "../../core/arranque.js";
import { api } from "../../core/api.js";
import { crearProductoCard } from "../../componentes/producto-card/producto-card.js";
import { crearPaginacion } from "../../componentes/paginacion/paginacion.js";
import { actualizarContadorCarrito } from "../../componentes/nav/nav.js";

const usuario = await arrancar({ requiereSesion: true });

if (usuario) {
    await iniciar(usuario);
}

async function iniciar(usuarioActual) {
    const parametros = new URLSearchParams(location.search);
    const filtros = {
        q: parametros.get("q") || "",
        categoria: parametros.get("categoria") || "",
        orden: parametros.get("orden") || "relevancia"
    };
    const pagina = Math.max(1, Number.parseInt(parametros.get("pagina"), 10) || 1);

    document.getElementById("q").value = filtros.q;
    document.getElementById("orden").value = filtros.orden;

    const accion = document.getElementById("accion-carrito");
    if (usuarioActual.es_admin) {
        const enlace = document.createElement("a");
        enlace.className = "btn btn-primary";
        enlace.href = "/admin/pedidos";
        enlace.textContent = "Ver pedidos";
        accion.append(enlace);
    } else {
        const enlace = document.createElement("a");
        enlace.className = "btn btn-primary";
        enlace.href = "/carrito";
        enlace.id = "btn-ver-carrito";
        enlace.textContent = "🛒 Ver carrito";
        accion.append(enlace);
    }

    const datos = await api.get("/api/tienda/catalogo", { ...filtros, pagina });

    pintarCategorias(datos.categorias, filtros);
    pintarChips(datos.categorias, filtros);
    await pintarProductos(datos.productos);
    await pintarPaginacion(datos, filtros);

    document.getElementById("resultado-conteo").innerHTML = "";
    const fuerte = document.createElement("strong");
    fuerte.textContent = String(datos.total);
    document.getElementById("resultado-conteo").append(
        fuerte,
        ` producto${datos.total === 1 ? "" : "s"} encontrado${datos.total === 1 ? "" : "s"}`
    );

    if (!usuarioActual.es_admin) {
        try {
            const carrito = await api.get("/api/tienda/carrito");
            actualizarContadorCarrito(carrito.cantidad);
            const boton = document.getElementById("btn-ver-carrito");
            if (boton) boton.textContent = `🛒 Ver carrito (${carrito.cantidad})`;
        } catch (error) {
            // El contador es informativo: si falla, la página sigue funcionando.
        }
    }
}

function pintarCategorias(categorias, filtros) {
    const select = document.getElementById("categoria");
    for (const categoria of categorias) {
        const opcion = document.createElement("option");
        opcion.value = categoria.slug;
        opcion.textContent = categoria.nombre;
        if (categoria.slug === filtros.categoria) opcion.selected = true;
        select.append(opcion);
    }
    select.value = filtros.categoria;
}

function urlCatalogo(filtros, cambios = {}) {
    const parametros = new URLSearchParams();
    const combinados = { ...filtros, ...cambios };
    for (const [clave, valor] of Object.entries(combinados)) {
        if (valor) parametros.set(clave, valor);
    }
    const texto = parametros.toString();
    return texto ? `/catalogo?${texto}` : "/catalogo";
}

function pintarChips(categorias, filtros) {
    const contenedor = document.getElementById("chips-categorias");

    const todas = document.createElement("a");
    todas.className = `chip${filtros.categoria ? "" : " chip-activo"}`;
    todas.href = urlCatalogo(filtros, { categoria: "" });
    todas.textContent = "Todas";
    contenedor.append(todas);

    for (const categoria of categorias) {
        const chip = document.createElement("a");
        chip.className = `chip${categoria.slug === filtros.categoria ? " chip-activo" : ""}`;
        chip.href = urlCatalogo(filtros, { categoria: categoria.slug });
        chip.textContent = categoria.nombre;
        contenedor.append(chip);
    }
}

async function pintarProductos(productos) {
    const grid = document.getElementById("grid-catalogo");
    const vacio = document.getElementById("estado-vacio");

    if (!productos.length) {
        grid.replaceChildren();
        vacio.hidden = false;
        return;
    }

    vacio.hidden = true;
    const tarjetas = await Promise.all(productos.map(crearProductoCard));
    grid.replaceChildren(...tarjetas);
}

async function pintarPaginacion(datos, filtros) {
    const contenedor = document.getElementById("paginacion");
    const paginacion = await crearPaginacion({
        pagina: datos.pagina,
        totalPaginas: datos.totalPaginas,
        filtros
    });

    if (paginacion) {
        contenedor.replaceChildren(paginacion);
    } else {
        contenedor.replaceChildren();
    }
}
