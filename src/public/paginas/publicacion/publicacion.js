// Detalle de una publicación: tarjeta, reseña asociada, comentarios y reacciones.

import { arrancar } from "../../core/arranque.js";
import { api } from "../../core/api.js";
import { crearPostCard } from "../../componentes/post-card/post-card.js";
import { crearComentario } from "../../componentes/comentario/comentario.js";
import { iniciales, estrellas, fecha, fechaCorta } from "../../core/formato.js";
import { toast } from "../../componentes/toast/toast.js";

const usuario = await arrancar({ requiereSesion: true });

if (usuario) {
    await iniciar(usuario);
}

async function iniciar(usuarioActual) {
    const id = location.pathname.split("/").filter(Boolean).pop();
    let datos;

    try {
        datos = await api.get(`/api/comunidad/publicaciones/${encodeURIComponent(id)}`);
    } catch (error) {
        document.getElementById("post-error").hidden = false;
        return;
    }

    const { publicacion, comentarios, conteoPublicacion, conteosComentarios, miReaccionPublicacion, miReaccionComentarios } = datos;

    document.title = `Publicación — Gourmet Paradise`;
    document.getElementById("post-contenido").hidden = false;

    await pintarPost(publicacion, miReaccionPublicacion);
    pintarResena(publicacion);
    await pintarComentarios(publicacion, comentarios, conteosComentarios, miReaccionComentarios);
    pintarSidebar(publicacion, comentarios, conteoPublicacion);
    conectarFormulario(publicacion._id);
}

async function reaccionar(url, tipo) {
    try {
        await api.post(url, { tipo });
        location.reload();
    } catch (error) {
        toast(error.message, "error", 7000);
    }
}

async function pintarPost(publicacion, miTipo) {
    const tarjeta = await crearPostCard(publicacion, {
        miTipo,
        onReaccion: (tipo) =>
            reaccionar(`/api/comunidad/publicaciones/${publicacion._id}/reacciones`, tipo)
    });

    document.getElementById("post-card").replaceChildren(tarjeta);
}

function pintarResena(publicacion) {
    if (!publicacion.resena) return;

    const resena = publicacion.resena;
    document.getElementById("resena-destacada").hidden = false;
    document.getElementById("resena-producto").textContent =
        `🍷 ${resena.producto ? resena.producto.nombre : ""}`;
    document.getElementById("resena-estrellas").textContent = estrellas(resena.calificacion);
    document.getElementById("resena-texto").textContent = resena.comentario;

    const pie = document.getElementById("resena-pie");
    const partes = [`Reseña #${resena._id}`, fecha(resena.fecha_resena)];

    for (const texto of partes) {
        const span = document.createElement("span");
        span.textContent = texto;
        pie.append(span);
    }

    if (resena.compra_verificada) {
        const chip = document.createElement("span");
        chip.className = "chip chip-verificado";
        chip.textContent = "Compra verificada";
        pie.append(chip);
    }

    const estado = document.createElement("span");
    estado.className = "chip";
    estado.textContent = resena.estado;
    pie.append(estado);
}

async function pintarComentarios(publicacion, comentarios, conteos, misReacciones) {
    document.getElementById("comentarios-count").textContent =
        `${comentarios.length} comentario${comentarios.length === 1 ? "" : "s"}`;

    if (!comentarios.length) {
        document.getElementById("comentarios-vacio").hidden = false;
        return;
    }

    const nodos = await Promise.all(
        comentarios.map((comentario) =>
            crearComentario(comentario, {
                miTipo: misReacciones[String(comentario._id)] || null,
                conteo: conteos[String(comentario._id)] || {},
                onReaccion: (tipo) =>
                    reaccionar(`/api/comunidad/comentarios/${comentario._id}/reacciones`, tipo)
            })
        )
    );

    document.getElementById("comentarios-lista").replaceChildren(...nodos);
}

function pintarSidebar(publicacion, comentarios, conteoPublicacion) {
    const autor = publicacion.autor;

    const avatar = document.getElementById("autor-avatar");
    if (autor.avatar) {
        const imagen = document.createElement("img");
        imagen.src = autor.avatar;
        imagen.alt = "";
        avatar.append(imagen);
    } else {
        avatar.textContent = iniciales(autor.nombre);
    }

    document.getElementById("autor-nombre").textContent = autor.nombre;
    document.getElementById("autor-usuario").textContent = `@${autor.nombre_usuario}`;
    document.getElementById("autor-perfil").href = `/perfil/${autor.id_usuario}`;

    const resumen = document.getElementById("post-resumen");
    const filas = [
        ["Reacciones", String(conteoPublicacion.total || 0)],
        ["Comentarios", String(comentarios.length)],
        ["Tipo", publicacion.tipo === "resena" ? "Reseña" : "Publicación"],
        ["Publicado", fechaCorta(publicacion.creado_en)]
    ];

    for (const [etiqueta, valor] of filas) {
        const caja = document.createElement("div");
        caja.className = "stat-mini";
        const span = document.createElement("span");
        span.textContent = etiqueta;
        const fuerte = document.createElement("strong");
        fuerte.textContent = valor;
        caja.append(span, fuerte);
        resumen.append(caja);
    }

    if (publicacion.producto && publicacion.producto.nombre) {
        document.getElementById("panel-producto").hidden = false;
        document.getElementById("producto-nombre").textContent = `🍷 ${publicacion.producto.nombre}`;
        if (publicacion.resena) {
            const calificacion = document.getElementById("producto-calificacion");
            calificacion.hidden = false;
            calificacion.textContent = `Calificación: ${publicacion.resena.calificacion}/5`;
        }
    }

    if (publicacion.grupo && publicacion.grupo.nombre) {
        document.getElementById("panel-grupo").hidden = false;
        const enlace = document.getElementById("grupo-enlace");
        enlace.href = `/grupo/${publicacion.grupo.slug}`;
        enlace.textContent = `👥 ${publicacion.grupo.nombre} →`;
    }
}

function conectarFormulario(publicacionId) {
    const formulario = document.getElementById("form-comentario");

    formulario.addEventListener("submit", async (evento) => {
        evento.preventDefault();
        const boton = formulario.querySelector("button");
        boton.disabled = true;

        try {
            const contenido = document.getElementById("contenido").value;
            await api.post(`/api/comunidad/publicaciones/${publicacionId}/comentarios`, {
                contenido
            });
            location.reload();
        } catch (error) {
            toast(error.message, "error", 7000);
            boton.disabled = false;
        }
    });
}
