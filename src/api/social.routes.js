// API JSON de comunidad, notificaciones, soporte y perfil.
// Se monta en prefijos propios (/api/comunidad, /api/soporte, /api/perfil) para
// no chocar con el CRUD genérico /api/<coleccion>.

const { Router } = require("express");

const {
    getFeed,
    getPostDetail,
    getGrupos,
    getGrupo,
    getNotificaciones,
    getTickets,
    getTicket,
    getResenas,
    getPerfil,
    getSidebar
} = require("../web/queries.js");
const NotificacionesModel = require("../models/notificacionesModel.js");
const social = require("../web/socialService.js");
const { paginaActual } = require("../web/helpers.js");
const { requiereSesion, requiereStaff, manejadorErrores } = require("./middlewares.js");

// ---------------------------------------------------------------------------
// Comunidad
// ---------------------------------------------------------------------------

const comunidad = Router();
comunidad.use(requiereSesion);

comunidad.get("/feed", async (req, res, next) => {
    try {
        const datos = await getFeed({
            usuarioId: req.session.user._id,
            tab: String(req.query.tab || "todo"),
            pagina: paginaActual(req)
        });
        return res.json(datos);
    } catch (error) {
        return next(error);
    }
});

// Datos de la barra lateral de la comunidad.
comunidad.get("/resumen", async (req, res, next) => {
    try {
        const usuarioId = req.session.user._id;
        const [sidebar, noLeidas] = await Promise.all([
            getSidebar(usuarioId),
            NotificacionesModel.countDocuments({
                usuario_id: Number(usuarioId),
                leida: false
            })
        ]);
        return res.json({ sidebar, noLeidas });
    } catch (error) {
        return next(error);
    }
});

comunidad.get("/publicaciones/:id", async (req, res, next) => {
    try {
        const datos = await getPostDetail(req.params.id, req.session.user._id);
        if (!datos) {
            return res.status(404).json({ error: "La publicación no existe." });
        }
        return res.json(datos);
    } catch (error) {
        return next(error);
    }
});

comunidad.post("/publicaciones", async (req, res, next) => {
    try {
        const resultado = await social.crearPublicacion(req.session.user, req.body || {});
        return res.status(201).json(resultado);
    } catch (error) {
        return next(error);
    }
});

comunidad.post("/publicaciones/:id/comentarios", async (req, res, next) => {
    try {
        const resultado = await social.crearComentario(
            req.session.user,
            req.params.id,
            req.body && req.body.contenido
        );
        return res.status(201).json(resultado);
    } catch (error) {
        return next(error);
    }
});

comunidad.post("/publicaciones/:id/reacciones", async (req, res, next) => {
    try {
        const resultado = await social.reaccionar(
            req.session.user,
            "publicacion",
            req.params.id,
            req.body && req.body.tipo
        );
        return res.json(resultado);
    } catch (error) {
        return next(error);
    }
});

comunidad.post("/comentarios/:id/reacciones", async (req, res, next) => {
    try {
        const resultado = await social.reaccionar(
            req.session.user,
            "comentario",
            req.params.id,
            req.body && req.body.tipo
        );
        return res.json(resultado);
    } catch (error) {
        return next(error);
    }
});

comunidad.get("/grupos", async (req, res, next) => {
    try {
        return res.json({ grupos: await getGrupos(req.session.user._id) });
    } catch (error) {
        return next(error);
    }
});

comunidad.get("/grupos/:slug", async (req, res, next) => {
    try {
        const datos = await getGrupo(req.params.slug, req.session.user._id);
        if (!datos) {
            return res.status(404).json({ error: "El grupo no existe." });
        }
        return res.json(datos);
    } catch (error) {
        return next(error);
    }
});

comunidad.post("/grupos/:id/unirse", async (req, res, next) => {
    try {
        return res.json(await social.unirseGrupo(req.session.user, req.params.id));
    } catch (error) {
        return next(error);
    }
});

comunidad.post("/grupos/:id/salir", async (req, res, next) => {
    try {
        return res.json(await social.salirGrupo(req.session.user, req.params.id));
    } catch (error) {
        return next(error);
    }
});

comunidad.get("/notificaciones", async (req, res, next) => {
    try {
        const datos = await getNotificaciones(
            req.session.user._id,
            String(req.query.filtro || "todas")
        );
        return res.json(datos);
    } catch (error) {
        return next(error);
    }
});

comunidad.post("/notificaciones/leer-todas", async (req, res, next) => {
    try {
        return res.json(await social.marcarTodasNotificaciones(req.session.user));
    } catch (error) {
        return next(error);
    }
});

comunidad.post("/notificaciones/:id/leer", async (req, res, next) => {
    try {
        return res.json(await social.marcarNotificacion(req.session.user, req.params.id));
    } catch (error) {
        return next(error);
    }
});

comunidad.get("/resenas", async (req, res, next) => {
    try {
        const datos = await getResenas({
            productoId: req.query.producto,
            calificacion: req.query.calificacion,
            pagina: paginaActual(req)
        });
        return res.json(datos);
    } catch (error) {
        return next(error);
    }
});

comunidad.use(manejadorErrores);

// ---------------------------------------------------------------------------
// Soporte
// ---------------------------------------------------------------------------

const soporte = Router();
soporte.use(requiereSesion);

soporte.get("/", async (req, res, next) => {
    try {
        const datos = await getTickets(req.session.user, String(req.query.filtro || "todos"));
        return res.json(datos);
    } catch (error) {
        return next(error);
    }
});

soporte.post("/", async (req, res, next) => {
    try {
        const resultado = await social.crearTicket(req.session.user, req.body || {});
        return res.status(201).json(resultado);
    } catch (error) {
        return next(error);
    }
});

soporte.get("/:id", async (req, res, next) => {
    try {
        const datos = await getTicket(req.params.id, req.session.user);
        if (!datos) {
            return res.status(404).json({ error: "El ticket no existe o no tienes acceso." });
        }
        return res.json(datos);
    } catch (error) {
        return next(error);
    }
});

soporte.post("/:id/mensajes", async (req, res, next) => {
    try {
        const resultado = await social.responderTicket(
            req.session.user,
            req.params.id,
            req.body || {}
        );
        return res.status(201).json(resultado);
    } catch (error) {
        return next(error);
    }
});

soporte.patch("/:id/estado", requiereStaff, async (req, res, next) => {
    try {
        const resultado = await social.cambiarEstadoTicket(
            req.session.user,
            req.params.id,
            req.body && req.body.estado
        );
        return res.json(resultado);
    } catch (error) {
        return next(error);
    }
});

soporte.use(manejadorErrores);

// ---------------------------------------------------------------------------
// Perfil
// ---------------------------------------------------------------------------

const perfil = Router();
perfil.use(requiereSesion);

perfil.get("/", async (req, res, next) => {
    try {
        const datos = await getPerfil(req.session.user._id, req.session.user._id);
        if (!datos) {
            return res.status(404).json({ error: "El perfil no existe." });
        }
        return res.json(datos);
    } catch (error) {
        return next(error);
    }
});

perfil.get("/:id", async (req, res, next) => {
    try {
        const datos = await getPerfil(req.params.id, req.session.user._id);
        if (!datos) {
            return res.status(404).json({ error: "El perfil no existe." });
        }
        return res.json(datos);
    } catch (error) {
        return next(error);
    }
});

perfil.use(manejadorErrores);

module.exports = { comunidad, soporte, perfil };
