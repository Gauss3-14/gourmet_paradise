// Detalle de un grupo: cabecera, publicaciones, reglas y miembros.

import { arrancar } from "../../core/arranque.js";
import { api } from "../../core/api.js";
import { crearPostCard } from "../../componentes/post-card/post-card.js";
import { iniciales, fechaCorta } from "../../core/formato.js";
import { toast } from "../../componentes/toast/toast.js";

const usuario = await arrancar({ requiereSesion: true });

if (usuario) {
    await iniciar();
}

async function iniciar() {
    const slug = decodeURIComponent(location.pathname.split("/").filter(Boolean).pop() || "");
    let datos;

    try {
        datos = await api.get(`/api/comunidad/grupos/${encodeURIComponent(slug)}`);
    } catch (error) {
        document.getElementById("grupo-error").hidden = false;
        return;
    }

    const { grupo, miembros, publicaciones, miReaccion } = datos;

    document.title = `${grupo.nombre} — Gourmet Paradise`;
    document.getElementById("grupo-contenido").hidden = false;

    pintarCabecera(grupo, miembros);
    await pintarPublicaciones(grupo, publicaciones, miReaccion);
    pintarSidebar(grupo, miembros);
}

function pintarCabecera(grupo, miembros) {
    document.getElementById("grupo-nombre").textContent = grupo.nombre;
    document.getElementById("grupo-categoria").textContent =
        (grupo.categoria && grupo.categoria.nombre) || "Comunidad";
    document.getElementById("grupo-privacidad").textContent =
        grupo.privacidad === "privado" ? "🔒 Privado" : "🌐 Público";
    document.getElementById("grupo-miembros-chip").textContent = `👥 ${miembros.length} miembros`;

    const publicar = document.getElementById("grupo-publicar");
    const crearPrimera = document.getElementById("grupo-crear-primera");
    publicar.href = `/publicacion/nueva?grupo=${grupo._id}`;
    crearPrimera.href = publicar.href;

    const boton = document.getElementById("grupo-membresia");
    const esMiembro = Boolean(grupo.esMiembro);
    boton.className = `btn btn-sm ${esMiembro ? "btn-danger" : "btn-success"}`;
    boton.textContent = esMiembro ? "Salir del grupo" : "Unirme al grupo";
    boton.addEventListener("click", async () => {
        boton.disabled = true;
        try {
            const resultado = await api.post(
                `/api/comunidad/grupos/${grupo._id}/${esMiembro ? "salir" : "unirse"}`
            );
            toast(resultado.mensaje, "ok");
            setTimeout(() => location.reload(), 700);
        } catch (error) {
            toast(error.message, "error", 7000);
            boton.disabled = false;
        }
    });
}

async function pintarPublicaciones(grupo, publicaciones, miReaccion) {
    document.getElementById("grupo-publicaciones-count").textContent =
        `${publicaciones.length} publicación${publicaciones.length === 1 ? "" : "es"} reciente${publicaciones.length === 1 ? "" : "s"}`;

    if (!publicaciones.length) {
        document.getElementById("grupo-sin-publicaciones").hidden = false;
        return;
    }

    const tarjetas = await Promise.all(
        publicaciones.map((publicacion) =>
            crearPostCard(publicacion, {
                miTipo: miReaccion[String(publicacion._id)] || null,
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

    document.getElementById("grupo-publicaciones").replaceChildren(...tarjetas);
}

function pintarSidebar(grupo, miembros) {
    document.getElementById("grupo-descripcion").textContent = grupo.descripcion || "";

    const datos = document.getElementById("grupo-datos");
    const filas = [
        ["Categoría", (grupo.categoria && grupo.categoria.nombre) || "Comunidad"],
        ["Creado", fechaCorta(grupo.creado_en)],
        ["Miembros", String(miembros.length)]
    ];

    for (const [etiqueta, valor] of filas) {
        const caja = document.createElement("div");
        caja.className = "stat-mini";
        const span = document.createElement("span");
        span.textContent = etiqueta;
        const fuerte = document.createElement("strong");
        fuerte.textContent = valor;
        caja.append(span, fuerte);
        datos.append(caja);
    }

    if (grupo.reglas && grupo.reglas.length) {
        document.getElementById("panel-reglas").hidden = false;
        const lista = document.getElementById("grupo-reglas");
        for (const regla of grupo.reglas) {
            const item = document.createElement("li");
            item.textContent = regla;
            lista.append(item);
        }
    }

    const contenedor = document.getElementById("grupo-miembros");
    for (const miembro of miembros.slice(0, 12)) {
        const enlace = document.createElement("a");
        enlace.className = "miembro";
        enlace.href = `/perfil/${miembro.id_usuario}`;

        const avatar = document.createElement("span");
        avatar.className = "avatar avatar-sm";
        if (miembro.usuario.avatar) {
            const imagen = document.createElement("img");
            imagen.src = miembro.usuario.avatar;
            imagen.alt = "";
            avatar.append(imagen);
        } else {
            avatar.textContent = iniciales(
                `${miembro.usuario.nombre} ${miembro.usuario.apellido || ""}`
            );
        }

        const nombre = document.createElement("span");
        nombre.textContent = `${miembro.usuario.nombre} ${miembro.usuario.apellido || ""}`;

        if (miembro.rol && miembro.rol !== "miembro") {
            const chip = document.createElement("span");
            chip.className = "chip";
            chip.textContent = miembro.rol;
            nombre.append(chip);
        }

        enlace.append(avatar, nombre);
        contenedor.append(enlace);
    }
}
