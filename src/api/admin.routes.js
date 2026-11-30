// API JSON del panel administrativo.

const { Router } = require("express");

const { getAdminResumen } = require("../web/queries.js");
const { getAdminPedidos } = require("../web/shopQueries.js");
const { cambiarEstado } = require("../web/shopService.js");
const { paginaActual } = require("../web/helpers.js");
const {
    requiereAdmin,
    requierePedidos,
    requiereGestionPedidos,
    manejadorErrores
} = require("./middlewares.js");

const router = Router();

router.get("/metricas", requiereAdmin, async (req, res, next) => {
    try {
        return res.json(await getAdminResumen());
    } catch (error) {
        return next(error);
    }
});

router.get("/pedidos", requierePedidos, async (req, res, next) => {
    try {
        const datos = await getAdminPedidos({
            estado: String(req.query.estado || "todos"),
            q: String(req.query.q || "").trim(),
            pagina: paginaActual(req)
        });
        return res.json(datos);
    } catch (error) {
        return next(error);
    }
});

router.patch("/pedidos/:id/estado", requiereGestionPedidos, async (req, res, next) => {
    try {
        const resultado = await cambiarEstado(
            req.params.id,
            req.body && req.body.estado,
            req.session.user
        );
        return res.json(resultado);
    } catch (error) {
        return next(error);
    }
});

router.use(manejadorErrores);

module.exports = router;
