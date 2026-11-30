// Tarjeta de publicación. Se usa en comunidad, grupo y perfil.

import { crearElemento } from "../../core/plantilla.js";
import { estrellas, tiempo, iniciales } from "../../core/formato.js";

export async function crearPostCard(post, { miTipo = null, onReaccion } = {}) {
    const tipo = post.tipo === "resena" ? "Reseña" : "Publicación";
    const reacciones = (post.metricas && post.metricas.reacciones) || 0;
    const comentarios = (post.metricas && post.metricas.comentarios) || 0;

    const nodo = await crearElemento("post-card", {
        nombre: post.autor.nombre,
        meta: `@${post.autor.nombre_usuario || ""} · ${tiempo(post.creado_en)}`,
        tipo,
        contenido: post.contenido,
        contador: `${reacciones} reacciones`,
        comentarios: `💬 ${comentarios} comentarios`
    });

    nodo.querySelector('[data-campo="tipo"]').classList.add(
        post.tipo === "resena" ? "chip-resena" : "chip-post"
    );

    const enlacePerfil = `/perfil/${post.autor.id_usuario}`;

    const avatar = nodo.querySelector('[data-campo="avatar"]');
    avatar.href = enlacePerfil;
    if (post.autor.avatar) {
        const imagen = document.createElement("img");
        imagen.src = post.autor.avatar;
        imagen.alt = "";
        avatar.append(imagen);
    } else {
        avatar.textContent = iniciales(post.autor.nombre);
    }

    nodo.querySelector('[data-campo="nombre"]').href = enlacePerfil;

    if (post.resena && post.resena.calificacion) {
        const bloque = nodo.querySelector('[data-campo="calificacion"]');
        bloque.hidden = false;
        bloque.querySelector('[data-campo="estrellas"]').textContent = estrellas(
            post.resena.calificacion
        );
        bloque.querySelector('[data-campo="nota"]').textContent = `${post.resena.calificacion}/5`;
        if (post.resena.compra_verificada) {
            bloque.querySelector('[data-campo="verificada"]').hidden = false;
        }
    }

    const chips = nodo.querySelector('[data-campo="chips"]');
    if (post.grupo && post.grupo.nombre) {
        const enlace = document.createElement("a");
        enlace.className = "chip chip-grupo";
        enlace.href = `/grupo/${post.grupo.slug}`;
        enlace.textContent = `👥 ${post.grupo.nombre}`;
        chips.append(enlace);
        chips.hidden = false;
    }
    if (post.producto && post.producto.nombre) {
        const chip = document.createElement("span");
        chip.className = "chip";
        chip.textContent = `🍷 ${post.producto.nombre}`;
        chips.append(chip);
        chips.hidden = false;
    }

    if (post.etiquetas && post.etiquetas.length) {
        const contenedor = nodo.querySelector('[data-campo="etiquetas"]');
        contenedor.hidden = false;
        for (const etiqueta of post.etiquetas) {
            const span = document.createElement("span");
            span.className = "etiqueta";
            span.textContent = `#${etiqueta}`;
            contenedor.append(span);
        }
    }

    nodo.querySelector('[data-campo="comentarios"]').href = `/publicacion/${post._id}#comentarios`;

    const botones = nodo.querySelectorAll("[data-tipo]");
    for (const boton of botones) {
        if (miTipo && boton.dataset.tipo === miTipo) {
            boton.classList.add("activa");
        }
        boton.addEventListener("click", async () => {
            if (onReaccion) await onReaccion(boton.dataset.tipo);
        });
    }

    return nodo;
}
