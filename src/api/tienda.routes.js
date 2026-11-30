// API JSON de la tienda: catálogo, carrito, cupones, checkout y pedidos.

const { Router } = require("express");

const {
    getCatalogo,
    getCategorias,
    getProducto,
    getCarrito,
    getDirecciones,
    getMisPedidos,
    getPedido
} = require("../web/shopQueries.js");
const { getProductos } = require("../web/queries.js");
const {
    agregarItem,
    actualizarItem,
    aplicarCuponAlCarrito,
    procesarCheckout,
    confirmarEntrega,
    reordenar
} = require("../web/shopService.js");
const { guardarSesion } = require("../web/auth.js");
const { paginaActual } = require("../web/helpers.js");
const { requiereSesion, requiereCliente, manejadorErrores } = require("./middlewares.js");

const router = Router();

function codigoCupon(req) {
    return (req.session.cupon && req.session.cupon.codigo) || "";
}

async function carritoActual(req) {
    return getCarrito(req.session.carrito || {}, codigoCupon(req));
}

// ---------------------------------------------------------------------------
// Catálogo (requiere sesión, igual que el frontend anterior)
// ---------------------------------------------------------------------------

router.use(requiereSesion);

router.get("/catalogo", async (req, res, next) => {
    try {
        const datos = await getCatalogo({
            q: String(req.query.q || "").trim(),
            categoria: String(req.query.categoria || "").trim(),
            orden: String(req.query.orden || "relevancia"),
            pagina: paginaActual(req)
        });
        return res.json(datos);
    } catch (error) {
        return next(error);
    }
});

router.get("/categorias", async (req, res, next) => {
    try {
        return res.json({ categorias: await getCategorias() });
    } catch (error) {
        return next(error);
    }
});

router.get("/productos", async (req, res, next) => {
    try {
        return res.json({ productos: await getProductos() });
    } catch (error) {
        return next(error);
    }
});

router.get("/productos/:slug", async (req, res, next) => {
    try {
        const datos = await getProducto(req.params.slug);
        if (!datos) {
            return res.status(404).json({ error: "El producto no existe." });
        }
        return res.json(datos);
    } catch (error) {
        return next(error);
    }
});

// ---------------------------------------------------------------------------
// Carrito
// ---------------------------------------------------------------------------

router.get("/carrito", requiereCliente, async (req, res, next) => {
    try {
        const carrito = await carritoActual(req);
        const direcciones = await getDirecciones(req.session.user._id);
        return res.json({ ...carrito, direcciones });
    } catch (error) {
        return next(error);
    }
});

router.post("/carrito/items", requiereCliente, async (req, res, next) => {
    try {
        const resultado = await agregarItem(req.session.carrito || {}, req.body || {});
        req.session.carrito = resultado.carrito;
        await guardarSesion(req);

        const carrito = await carritoActual(req);
        return res.status(resultado.tipo === "error" ? 409 : 201).json({
            mensaje: resultado.mensaje,
            aviso: resultado.tipo === "error",
            carrito
        });
    } catch (error) {
        return next(error);
    }
});

router.patch("/carrito/items/:id", requiereCliente, async (req, res, next) => {
    try {
        const resultado = await actualizarItem(req.session.carrito || {}, {
            id_variante: req.params.id,
            cantidad: req.body && req.body.cantidad,
            accion: req.body && req.body.accion
        });
        req.session.carrito = resultado.carrito;
        await guardarSesion(req);

        return res.json({
            mensaje: resultado.mensaje,
            aviso: resultado.tipo === "error",
            carrito: await carritoActual(req)
        });
    } catch (error) {
        return next(error);
    }
});

router.delete("/carrito/items/:id", requiereCliente, async (req, res, next) => {
    try {
        const resultado = await actualizarItem(req.session.carrito || {}, {
            id_variante: req.params.id,
            accion: "quitar"
        });
        req.session.carrito = resultado.carrito;
        await guardarSesion(req);

        return res.json({
            mensaje: resultado.mensaje,
            carrito: await carritoActual(req)
        });
    } catch (error) {
        return next(error);
    }
});

router.delete("/carrito", requiereCliente, async (req, res, next) => {
    try {
        req.session.carrito = {};
        delete req.session.cupon;
        await guardarSesion(req);
        return res.json({ mensaje: "Carrito vaciado.", carrito: await carritoActual(req) });
    } catch (error) {
        return next(error);
    }
});

router.post("/carrito/cupon", requiereCliente, async (req, res, next) => {
    try {
        const resultado = await aplicarCuponAlCarrito(
            req.session.carrito || {},
            req.body && req.body.codigo
        );

        if (resultado.cupon) {
            req.session.cupon = resultado.cupon;
        } else {
            delete req.session.cupon;
        }
        await guardarSesion(req);

        return res.json({
            mensaje: resultado.mensaje,
            cupon: resultado.cupon,
            carrito: await carritoActual(req)
        });
    } catch (error) {
        delete req.session.cupon;
        await guardarSesion(req);
        return next(error);
    }
});

router.delete("/carrito/cupon", requiereCliente, async (req, res, next) => {
    try {
        delete req.session.cupon;
        await guardarSesion(req);
        return res.json({ mensaje: "Cupón eliminado.", carrito: await carritoActual(req) });
    } catch (error) {
        return next(error);
    }
});

// ---------------------------------------------------------------------------
// Checkout
// ---------------------------------------------------------------------------

router.post("/checkout", requiereCliente, async (req, res, next) => {
    try {
        const resultado = await procesarCheckout({
            usuario: req.session.user,
            carrito: req.session.carrito || {},
            codigoCupon: codigoCupon(req),
            datos: req.body || {}
        });

        req.session.carrito = {};
        delete req.session.cupon;
        await guardarSesion(req);

        return res.status(201).json(resultado);
    } catch (error) {
        if (error && error.cuponInvalido) {
            delete req.session.cupon;
            await guardarSesion(req);
        }
        return next(error);
    }
});

// ---------------------------------------------------------------------------
// Pedidos
// ---------------------------------------------------------------------------

router.get("/pedidos", async (req, res, next) => {
    try {
        const datos = await getMisPedidos(
            req.session.user._id,
            String(req.query.estado || "todos"),
            paginaActual(req)
        );
        return res.json(datos);
    } catch (error) {
        return next(error);
    }
});

router.get("/pedidos/:id", async (req, res, next) => {
    try {
        const datos = await getPedido(req.params.id, req.session.user);
        if (!datos) {
            return res.status(404).json({ error: "El pedido no existe o no tienes acceso." });
        }
        return res.json(datos);
    } catch (error) {
        return next(error);
    }
});

router.post("/pedidos/:id/entregar", requiereCliente, async (req, res, next) => {
    try {
        const resultado = await confirmarEntrega(req.params.id, req.session.user);
        return res.json(resultado);
    } catch (error) {
        return next(error);
    }
});

router.post("/pedidos/:id/reordenar", requiereCliente, async (req, res, next) => {
    try {
        const resultado = await reordenar(
            req.params.id,
            req.session.user,
            req.session.carrito || {}
        );
        req.session.carrito = resultado.carrito;
        await guardarSesion(req);

        return res.json({
            mensaje: resultado.mensaje,
            agregados: resultado.agregados,
            sin_stock: resultado.sinStock,
            carrito: await carritoActual(req)
        });
    } catch (error) {
        return next(error);
    }
});

router.use(manejadorErrores);

module.exports = router;
