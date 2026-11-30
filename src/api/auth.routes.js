// API de autenticación para el frontend estático.
// Devuelve siempre JSON; la sesión vive en la cookie httpOnly + colección "sesiones".

const { Router } = require("express");
const {
    autenticar,
    regenerarSesion,
    guardarSesion,
    destruirSesion,
    usuarioPublico
} = require("../web/auth.js");
const { ErrorNegocio } = require("../web/errores.js");

const router = Router();

router.post("/login", async (req, res, next) => {
    try {
        const usuario = await autenticar({
            email: req.body && req.body.email,
            clave: req.body && req.body.clave,
            tipo: req.body && req.body.tipo
        });

        // Sesión nueva en cada login: evita fijación de sesión.
        await regenerarSesion(req);
        req.session.user = usuario;
        await guardarSesion(req);

        const publico = usuarioPublico(usuario);
        return res.json({
            usuario: publico,
            redirigir: publico.es_admin ? "/admin" : "/catalogo"
        });
    } catch (error) {
        return next(error);
    }
});

router.post("/logout", async (req, res, next) => {
    try {
        await destruirSesion(req);
        res.clearCookie("connect.sid");
        return res.json({ ok: true });
    } catch (error) {
        return next(error);
    }
});

router.get("/session", (req, res) => {
    const usuario = req.session && req.session.user;
    // 200 con usuario null (no 401) para que el navegador no registre un error
    // en cada carga. Los endpoints de datos sí responden 401 sin sesión.
    return res.json({ usuario: usuario ? usuarioPublico(usuario) : null });
});

// Traduce los errores de negocio a JSON con su status.
router.use((error, req, res, next) => {
    if (error instanceof ErrorNegocio) {
        return res.status(error.status || 400).json({ error: error.message });
    }
    return next(error);
});

module.exports = router;
