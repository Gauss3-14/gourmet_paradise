// Adaptadores HTTP del frontend EJS heredado para el módulo social.
//
// La lógica vive en socialService.js. La API JSON usa el servicio directamente.

const { setFlash, urlSegura } = require("./helpers.js");
const { ErrorNegocio } = require("./errores.js");
const social = require("./socialService.js");

function mensajeDe(error, alternativa) {
    return error && error.message ? error.message : alternativa;
}

function registrar(error, contexto) {
    if (!(error instanceof ErrorNegocio)) {
        console.error(contexto, error);
    }
}

async function reaccionarCon(req, res, objetivoTipo) {
    const volver = urlSegura(req, "/comunidad");

    try {
        await social.reaccionar(req.session.user, objetivoTipo, req.params.id, req.body.tipo);
    } catch (error) {
        registrar(error, "Error al reaccionar:");
        setFlash(req, "error", mensajeDe(error, "No se pudo registrar la reacción."));
    }

    return res.redirect(volver);
}

async function reaccionarPublicacion(req, res) {
    return reaccionarCon(req, res, "publicacion");
}

async function reaccionarComentario(req, res) {
    return reaccionarCon(req, res, "comentario");
}

async function crearComentario(req, res) {
    const publicacionId = req.params.id;

    try {
        const resultado = await social.crearComentario(
            req.session.user,
            publicacionId,
            req.body.contenido
        );
        setFlash(req, "exito", resultado.mensaje);
        return res.redirect(`/publicacion/${resultado.publicacion_id}#comentarios`);
    } catch (error) {
        registrar(error, "Error al comentar:");
        setFlash(req, "error", mensajeDe(error, "No se pudo publicar el comentario."));
        const destino = error.status === 404 ? "/comunidad" : `/publicacion/${publicacionId}#comentarios`;
        return res.redirect(destino);
    }
}

async function crearPublicacion(req, res) {
    const tipo = req.body.tipo === "resena" ? "resena" : "publicacion";

    try {
        const resultado = await social.crearPublicacion(req.session.user, req.body);
        setFlash(req, "exito", resultado.mensaje);
        return res.redirect(`/publicacion/${resultado.publicacion._id}`);
    } catch (error) {
        registrar(error, "Error al crear publicación:");
        setFlash(req, "error", mensajeDe(error, "No se pudo crear la publicación."));
        return res.redirect(`/publicacion/nueva?tipo=${tipo}`);
    }
}

async function unirseGrupo(req, res) {
    try {
        const resultado = await social.unirseGrupo(req.session.user, req.params.id);
        setFlash(req, "exito", resultado.mensaje);
        return res.redirect(urlSegura(req, `/grupo/${resultado.grupo.slug}`));
    } catch (error) {
        registrar(error, "Error al unirse al grupo:");
        setFlash(req, "error", mensajeDe(error, "No se pudo completar la membresía."));
        return res.redirect(urlSegura(req, "/grupos"));
    }
}

async function salirGrupo(req, res) {
    try {
        const resultado = await social.salirGrupo(req.session.user, req.params.id);
        setFlash(req, "exito", resultado.mensaje);
    } catch (error) {
        registrar(error, "Error al salir del grupo:");
        setFlash(req, "error", mensajeDe(error, "No se pudo salir del grupo."));
    }

    return res.redirect(urlSegura(req, "/grupos"));
}

async function marcarNotificacion(req, res) {
    try {
        const resultado = await social.marcarNotificacion(req.session.user, req.params.id);
        return res.redirect(resultado.url);
    } catch (error) {
        registrar(error, "Error al marcar notificación:");
        return res.redirect("/notificaciones");
    }
}

async function marcarTodasNotificaciones(req, res) {
    try {
        const resultado = await social.marcarTodasNotificaciones(req.session.user);
        setFlash(req, "exito", resultado.mensaje);
    } catch (error) {
        registrar(error, "Error al marcar notificaciones:");
        setFlash(req, "error", "No se pudieron actualizar las notificaciones.");
    }

    return res.redirect("/notificaciones");
}

async function crearTicket(req, res) {
    try {
        const resultado = await social.crearTicket(req.session.user, req.body);
        setFlash(req, "exito", resultado.mensaje);
        return res.redirect(`/soporte/${resultado.ticket._id}`);
    } catch (error) {
        registrar(error, "Error al crear ticket:");
        setFlash(req, "error", mensajeDe(error, "No se pudo crear el ticket."));
        return res.redirect("/soporte/nuevo");
    }
}

async function responderTicket(req, res) {
    try {
        const resultado = await social.responderTicket(req.session.user, req.params.id, req.body);
        setFlash(req, "exito", resultado.mensaje);
        return res.redirect(`/soporte/${resultado.ticket._id}#hilo`);
    } catch (error) {
        registrar(error, "Error al responder ticket:");
        setFlash(req, "error", mensajeDe(error, "No se pudo enviar la respuesta."));
        return res.redirect(error.status === 404 ? "/soporte" : `/soporte/${req.params.id}`);
    }
}

async function cambiarEstadoTicket(req, res) {
    try {
        const resultado = await social.cambiarEstadoTicket(
            req.session.user,
            req.params.id,
            req.body.estado
        );
        setFlash(req, "exito", resultado.mensaje);
        return res.redirect(`/soporte/${resultado.ticket._id}`);
    } catch (error) {
        registrar(error, "Error al cambiar estado del ticket:");
        setFlash(req, "error", mensajeDe(error, "No se pudo cambiar el estado."));
        return res.redirect(error.status === 404 ? "/soporte" : `/soporte/${req.params.id}`);
    }
}

module.exports = {
    crearNotificacion: social.crearNotificacion,
    reaccionarPublicacion,
    reaccionarComentario,
    crearComentario,
    crearPublicacion,
    unirseGrupo,
    salirGrupo,
    marcarNotificacion,
    marcarTodasNotificaciones,
    crearTicket,
    responderTicket,
    cambiarEstadoTicket
};
