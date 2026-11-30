// Perfil de usuario: cabecera, estadísticas, publicaciones, grupos y reseñas.

import { arrancar } from "../../core/arranque.js";
import { api } from "../../core/api.js";
import { crearPostCard } from "../../componentes/post-card/post-card.js";
import { crearStatCard } from "../../componentes/stat-card/stat-card.js";
import { crearBadgeEstadoPedido } from "../../core/pedidos.js";
import { iniciales, fechaCorta, estrellas, moneda, numero } from "../../core/formato.js";
import { toast } from "../../componentes/toast/toast.js";

const usuario = await arrancar({ requiereSesion: true });

if (usuario) {
    await iniciar(usuario);
}

async function iniciar(usuarioActual) {
    const segmentos = location.pathname.split("/").filter(Boolean);
    const id = segmentos.length > 1 ? segmentos[1] : usuarioActual._id;

    let datos;

    try {
        datos = await api.get(`/api/perfil/${encodeURIComponent(id)}`);
    } catch (error) {
        document.getElementById("perfil-error").hidden = false;
        return;
    }

    const esPropio = String(datos.usuario._id) === String(usuarioActual._id);

    document.title = `${esPropio ? "Mi perfil" : "Perfil"} — Gourmet Paradise`;
    document.getElementById("perfil-contenido").hidden = false;

    pintarCabecera(datos, esPropio, usuarioActual);
    await pintarStats(datos, esPropio);
    await pintarPublicaciones(datos, esPropio);
    pintarSidebar(datos, esPropio);
}

function pintarCabecera(datos, esPropio) {
    const perfil = datos.usuario;

    const avatar = document.getElementById("perfil-avatar");
    if (perfil.avatar) {
        const imagen = document.createElement("img");
        imagen.src = perfil.avatar;
        imagen.alt = "";
        avatar.append(imagen);
    } else {
        avatar.textContent = iniciales(`${perfil.nombre} ${perfil.apellido || ""}`);
    }

    document.getElementById("perfil-nombre").textContent =
        `${perfil.nombre} ${perfil.apellido || ""}`.trim();
    document.getElementById("perfil-usuario").textContent =
        `@${perfil.nombre_usuario} · ${perfil.email}`;

    const chips = document.getElementById("perfil-chips");
    const etiquetas = [(perfil.rol && perfil.rol.nombre) || "Cliente"];

    if (perfil.estado) etiquetas.push(perfil.estado);
    if (perfil.creado_en) etiquetas.push(`Miembro desde ${fechaCorta(perfil.creado_en)}`);

    for (const texto of etiquetas) {
        const chip = document.createElement("span");
        chip.className = "chip";
        chip.textContent = texto;
        chips.append(chip);
    }

    if (perfil.biografia) {
        const bio = document.getElementById("perfil-bio");
        bio.hidden = false;
        bio.textContent = perfil.biografia;
    }

    if (esPropio) {
        const acciones = document.getElementById("perfil-acciones");
        acciones.hidden = false;

        const enlaces = [
            { texto: "+ Publicar", href: "/publicacion/nueva", clase: "btn btn-primary btn-sm" },
            { texto: "Ir a la tienda", href: "/catalogo", clase: "btn btn-secondary btn-sm" },
            { texto: "Mis pedidos", href: "/pedidos", clase: "btn btn-secondary btn-sm" }
        ];

        for (const item of enlaces) {
            const enlace = document.createElement("a");
            enlace.className = item.clase;
            enlace.href = item.href;
            enlace.textContent = item.texto;
            acciones.append(enlace);
        }
    }
}

async function pintarStats(datos, esPropio) {
    const estadisticas = datos.estadisticas;

    const tarjetas = await Promise.all([
        crearStatCard(estadisticas.publicaciones, "Publicaciones"),
        crearStatCard(estadisticas.resenas, "Reseñas"),
        crearStatCard(estadisticas.grupos, "Grupos"),
        crearStatCard(estadisticas.reaccionesRecibidas, "Reacciones recibidas"),
        crearStatCard(estadisticas.reaccionesDadas, "Reacciones dadas")
    ]);

    if (esPropio) {
        tarjetas.push(
            await crearStatCard(estadisticas.pedidos, "Pedidos realizados"),
            await crearStatCard(moneda(estadisticas.compras), "Total comprado")
        );
    }

    document.getElementById("perfil-stats").replaceChildren(...tarjetas);
}

async function pintarPublicaciones(datos, esPropio) {
    const nombre = datos.usuario.nombre;
    document.getElementById("perfil-publicaciones-subtitulo").textContent =
        `Actividad reciente de ${nombre}`;

    if (!datos.publicaciones.length) {
        document.getElementById("perfil-sin-publicaciones-texto").textContent = esPropio
            ? "Todavía no has publicado nada."
            : "Este usuario todavía no tiene publicaciones.";
        document.getElementById("perfil-sin-publicaciones").hidden = false;

        if (!esPropio) {
            document.getElementById("perfil-crear").remove();
        }
        return;
    }

    const tarjetas = await Promise.all(
        datos.publicaciones.map((publicacion) =>
            crearPostCard(publicacion, {
                miTipo: datos.miReaccion[String(publicacion._id)] || null,
                onReaccion: async (tipo) => {
                    try {
                        await api.post(
                            `/api/comunidad/publicaciones/${publicacion._id}/reacciones`,
                            { tipo }
                        );
                        location.reload();
                    } catch (error) {
                        toast(error.message, "error", 7000);
                    }
                }
            })
        )
    );

    document.getElementById("perfil-publicaciones").replaceChildren(...tarjetas);
}

function pintarSidebar(datos, esPropio) {
    if (esPropio && datos.pedidos.length) {
        document.getElementById("panel-pedidos").hidden = false;
        const lista = document.getElementById("perfil-pedidos");

        for (const pedido of datos.pedidos) {
            const item = document.createElement("li");

            const enlace = document.createElement("a");
            enlace.href = `/pedido/${pedido._id}`;
            const fuerte = document.createElement("strong");
            fuerte.textContent = pedido.numero_pedido;
            enlace.append(fuerte);

            const detalle = document.createElement("div");
            detalle.className = "texto-suave";
            detalle.append(crearBadgeEstadoPedido(pedido.estado_pedido));
            detalle.append(` · ${moneda(numero(pedido.total))}`);

            item.append(enlace, detalle);
            lista.append(item);
        }
    }

    const listaGrupos = document.getElementById("perfil-grupos");
    if (!datos.grupos.length) {
        document.getElementById("perfil-sin-grupos").hidden = false;
    } else {
        for (const grupo of datos.grupos) {
            const item = document.createElement("li");
            const enlace = document.createElement("a");
            enlace.href = `/grupo/${grupo.slug}`;
            enlace.textContent = `👥 ${grupo.nombre}`;
            item.append(enlace);
            listaGrupos.append(item);
        }
    }

    const listaResenas = document.getElementById("perfil-resenas");
    if (!datos.resenas.length) {
        document.getElementById("perfil-sin-resenas").hidden = false;
    } else {
        for (const resena of datos.resenas) {
            const item = document.createElement("li");

            const producto = document.createElement("div");
            const fuerte = document.createElement("strong");
            fuerte.textContent = resena.producto ? resena.producto.nombre : "";
            producto.append(fuerte);

            const detalle = document.createElement("div");
            detalle.className = "texto-suave";
            detalle.textContent = `${estrellas(resena.calificacion)} · ${fechaCorta(resena.fecha_resena)}`;

            item.append(producto, detalle);

            if (resena.id_publicacion) {
                const enlace = document.createElement("a");
                enlace.className = "enlace-accion";
                enlace.href = `/publicacion/${resena.id_publicacion}`;
                enlace.textContent = "Ver publicación →";
                item.append(enlace);
            }

            listaResenas.append(item);
        }
    }
}
