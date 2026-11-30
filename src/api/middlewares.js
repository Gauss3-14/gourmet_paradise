// Guardas y manejo de errores compartidos por la API JSON.
// Responden siempre JSON: 401 sin sesión, 403 sin permisos.

const {
    esAdmin,
    esCliente,
    esStaff,
    puedeVerPedidos,
    puedeGestionarPedidos
} = require("../web/auth.js");
const { ErrorNegocio } = require("../web/errores.js");

function requiereSesion(req, res, next) {
    if (!req.session || !req.session.user) {
        return res.status(401).json({ error: "Inicia sesión para continuar." });
    }
    return next();
}

function requiereAdmin(req, res, next) {
    if (!req.session.user) {
        return res.status(401).json({ error: "Inicia sesión para continuar." });
    }
    if (!esAdmin(req.session.user)) {
        return res.status(403).json({ error: "No cuentas con permisos de administrador." });
    }
    return next();
}

function requiereCliente(req, res, next) {
    if (!req.session.user) {
        return res.status(401).json({ error: "Inicia sesión para comprar." });
    }
    if (!esCliente(req.session.user)) {
        return res.status(403).json({ error: "Usa una cuenta de cliente para comprar." });
    }
    return next();
}

function requierePedidos(req, res, next) {
    if (!req.session.user) {
        return res.status(401).json({ error: "Inicia sesión para ver los pedidos." });
    }
    if (!puedeVerPedidos(req.session.user)) {
        return res.status(403).json({ error: "No cuentas con permisos para ver los pedidos." });
    }
    return next();
}

function requiereGestionPedidos(req, res, next) {
    if (!req.session.user) {
        return res.status(401).json({ error: "Inicia sesión para gestionar los pedidos." });
    }
    if (!puedeGestionarPedidos(req.session.user)) {
        return res.status(403).json({ error: "No cuentas con permisos para actualizar pedidos." });
    }
    return next();
}

function requiereStaff(req, res, next) {
    if (!req.session.user) {
        return res.status(401).json({ error: "Inicia sesión para acceder al soporte." });
    }
    if (!esStaff(req.session.user)) {
        return res.status(403).json({ error: "No cuentas con permisos de soporte." });
    }
    return next();
}

// Traduce ErrorNegocio a { error, status }. Lo demás sigue al manejador global.
function manejadorErrores(error, req, res, next) {
    if (error instanceof ErrorNegocio) {
        const cuerpo = { error: error.message };
        if (error.cuponInvalido) cuerpo.cupon_invalido = true;
        if (error.sinStock) cuerpo.sin_stock = true;
        return res.status(error.status || 400).json(cuerpo);
    }
    return next(error);
}

module.exports = {
    requiereSesion,
    requiereAdmin,
    requiereCliente,
    requierePedidos,
    requiereGestionPedidos,
    requiereStaff,
    manejadorErrores
};
