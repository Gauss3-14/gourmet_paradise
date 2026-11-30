// Comentario de una publicación, con sus reacciones.

import { crearElemento } from "../../core/plantilla.js";
import { tiempo, iniciales } from "../../core/formato.js";

export async function crearComentario(comentario, { miTipo = null, conteo = {}, onReaccion } = {}) {
    const total = Number(conteo.total) || 0;

    const nodo = await crearElemento("comentario", {
        autor: comentario.autor.nombre,
        usuario: `@${comentario.autor.nombre_usuario || ""}`,
        tiempo: `· ${tiempo(comentario.creado_en)}`,
        contenido: comentario.contenido,
        contador: `${total} reacciones`
    });

    nodo.id = `comentario-${comentario._id}`;

    const enlacePerfil = `/perfil/${comentario.autor.id_usuario}`;

    const avatar = nodo.querySelector('[data-campo="avatar"]');
    avatar.href = enlacePerfil;
    if (comentario.autor.avatar) {
        const imagen = document.createElement("img");
        imagen.src = comentario.autor.avatar;
        imagen.alt = "";
        avatar.append(imagen);
    } else {
        avatar.textContent = iniciales(comentario.autor.nombre);
    }

    nodo.querySelector('[data-campo="autor"]').href = enlacePerfil;

    for (const boton of nodo.querySelectorAll("[data-tipo]")) {
        if (miTipo && boton.dataset.tipo === miTipo) boton.classList.add("activa");
        boton.addEventListener("click", async () => {
            if (onReaccion) await onReaccion(boton.dataset.tipo);
        });
    }

    return nodo;
}
