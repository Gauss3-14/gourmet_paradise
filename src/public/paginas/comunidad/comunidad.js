// Comunidad: feed con pestañas, reacciones y barra lateral.

import { arrancar } from "../../core/arranque.js";
import { api } from "../../core/api.js";
import { crearPostCard } from "../../componentes/post-card/post-card.js";
import { crearPaginacion } from "../../componentes/paginacion/paginacion.js";
import { iniciales } from "../../core/formato.js";
import { toast } from "../../componentes/toast/toast.js";

const usuario = await arrancar({ requiereSesion: true });

if (usuario) {
    await iniciar(usuario);
}

async function iniciar(usuarioActual) {
    const parametros = new URLSearchParams(location.search);
    const tab = parametros.get("tab") || "todo";
    const pagina = Math.max(1, Number.parseInt(parametros.get("pagina"), 10) || 1);

    pintarMiniPerfil(usuarioActual);
    pintarTabs(tab);

    const [feed, resumen] = await Promise.all([
        api.get("/api/comunidad/feed", { tab, pagina }),
        api.get("/api/comunidad/resumen")
    ]);

    await pintarFeed(feed);
    await pintarPaginacion(feed, tab);
    pintarSidebar(resumen);
}

function pintarMiniPerfil(usuarioActual) {
    const avatar = document.getElementById("mini-avatar");
    if (usuarioActual.avatar) {
        const imagen = document.createElement("img");
        imagen.src = usuarioActual.avatar;
        imagen.alt = "";
        avatar.append(imagen);
    } else {
        avatar.textContent = iniciales(usuarioActual.nombre_completo);
    }

    document.getElementById("mini-nombre").textContent = usuarioActual.nombre_completo;
    document.getElementById("mini-usuario").textContent = `@${usuarioActual.nombre_usuario}`;
    document.getElementById("mini-rol").textContent =
        (usuarioActual.rol && usuarioActual.rol.nombre) || "Cliente";
}

function pintarTabs(tabActual) {
    const contenedor = document.getElementById("tabs-feed");
    const tabs = [
        { valor: "todo", texto: "Todo" },
        { valor: "resenas", texto: "Reseñas" },
        { valor: "grupos", texto: "Grupos" },
        { valor: "mios", texto: "Mis publicaciones" }
    ];

    for (const tab of tabs) {
        const enlace = document.createElement("a");
        enlace.className = `tab-btn${tabActual === tab.valor ? " activo" : ""}`;
        enlace.href = tab.valor === "todo" ? "/comunidad" : `/comunidad?tab=${tab.valor}`;
        enlace.textContent = tab.texto;
        contenedor.append(enlace);
    }
}

async function reaccionar(publicacionId, tipo) {
    try {
        await api.post(`/api/comunidad/publicaciones/${publicacionId}/reacciones`, { tipo });
        location.reload();
    } catch (error) {
        toast(error.message, "error", 7000);
    }
}

async function pintarFeed(feed) {
    const contenedor = document.getElementById("feed");
    const vacio = document.getElementById("feed-vacio");

    if (!feed.publicaciones.length) {
        vacio.hidden = false;
        contenedor.replaceChildren();
        return;
    }

    vacio.hidden = true;

    const tarjetas = await Promise.all(
        feed.publicaciones.map((publicacion) =>
            crearPostCard(publicacion, {
                miTipo: feed.miReaccion[String(publicacion._id)] || null,
                onReaccion: (tipo) => reaccionar(publicacion._id, tipo)
            })
        )
    );

    contenedor.replaceChildren(...tarjetas);
}

async function pintarPaginacion(feed, tab) {
    const contenedor = document.getElementById("paginacion");
    const paginacion = await crearPaginacion({
        pagina: feed.pagina,
        totalPaginas: feed.totalPaginas,
        filtros: { tab },
        base: "/comunidad",
        detalle: `${feed.total} publicaciones`
    });

    if (paginacion) {
        contenedor.replaceChildren(paginacion);
    } else {
        contenedor.replaceChildren();
    }
}

function pintarSidebar({ sidebar, noLeidas }) {
    document.getElementById("stat-no-leidas").textContent = String(noLeidas || 0);
    document.getElementById("stat-tickets").textContent = String(sidebar.ticketsAbiertos || 0);
    document.getElementById("stat-pedidos").textContent = String(sidebar.pedidosAbiertos || 0);

    const lista = document.getElementById("sidebar-grupos");
    if (!sidebar.grupos.length) {
        document.getElementById("sidebar-sin-grupos").hidden = false;
    } else {
        for (const grupo of sidebar.grupos) {
            const item = document.createElement("li");
            const enlace = document.createElement("a");
            enlace.href = `/grupo/${grupo.slug}`;
            enlace.textContent = `👥 ${grupo.nombre}`;
            item.append(enlace);
            lista.append(item);
        }
    }

    if (sidebar.etiquetas && sidebar.etiquetas.length) {
        document.getElementById("panel-etiquetas").hidden = false;
        const contenedor = document.getElementById("sidebar-etiquetas");

        for (const etiqueta of sidebar.etiquetas) {
            const chip = document.createElement("span");
            chip.className = "etiqueta";
            chip.textContent = `#${etiqueta._id} `;

            const total = document.createElement("span");
            total.className = "texto-suave";
            total.textContent = String(etiqueta.total);

            chip.append(total);
            contenedor.append(chip);
        }
    }
}
