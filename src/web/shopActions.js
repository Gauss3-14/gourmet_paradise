// Adaptadores HTTP del frontend EJS heredado.
//
// Toda la lógica de venta vive en shopService.js. Este archivo solo traduce
// entre formularios HTML (req.body) + flash + redirect y las funciones puras.
// La API JSON (src/api/tienda.routes.js) usa shopService directamente.

const { setFlash, urlSegura } = require("./helpers.js");
const { ErrorNegocio } = require("./errores.js");
const {
    METODOS_PAGO,
    agregarItem,
    actualizarItem,
    aplicarCuponAlCarrito,
    procesarCheckout,
    confirmarEntrega,
    reordenar,
    cambiarEstado
} = require("./shopService.js");

function mensajeDe(error, alternativa) {
    return error && error.message ? error.message : alternativa;
}

function registrar(error, contexto) {
    if (!(error instanceof ErrorNegocio)) {
        console.error(contexto, error);
    }
}

async function agregarAlCarrito(req, res) {
    const volver = urlSegura(req, "/carrito");

    try {
        const resultado = await agregarItem(req.session.carrito || {}, req.body);
        req.session.carrito = resultado.carrito;
        setFlash(req, resultado.tipo, resultado.mensaje);
    } catch (error) {
        registrar(error, "Error al agregar al carrito:");
        setFlash(req, "error", mensajeDe(error, "No se pudo agregar el producto al carrito."));
    }

    return res.redirect(volver);
}

async function actualizarCarrito(req, res) {
    try {
        const resultado = await actualizarItem(req.session.carrito || {}, req.body);
        req.session.carrito = resultado.carrito;
        setFlash(req, resultado.tipo, resultado.mensaje);
    } catch (error) {
        registrar(error, "Error al actualizar el carrito:");
        setFlash(req, "error", mensajeDe(error, "No se pudo actualizar el carrito."));
    }

    return res.redirect("/carrito");
}

function vaciarCarrito(req, res) {
    req.session.carrito = {};
    delete req.session.cupon;
    setFlash(req, "exito", "Carrito vaciado.");
    return res.redirect("/carrito");
}

async function aplicarCupon(req, res) {
    try {
        const resultado = await aplicarCuponAlCarrito(req.session.carrito || {}, req.body.codigo);
        if (resultado.cupon) {
            req.session.cupon = resultado.cupon;
        } else {
            delete req.session.cupon;
        }
        setFlash(req, resultado.tipo, resultado.mensaje);
    } catch (error) {
        delete req.session.cupon;
        registrar(error, "Error al aplicar cupón:");
        setFlash(req, "error", mensajeDe(error, "No se pudo validar el cupón."));
    }

    return res.redirect("/carrito");
}

async function checkout(req, res) {
    try {
        const resultado = await procesarCheckout({
            usuario: req.session.user,
            carrito: req.session.carrito || {},
            codigoCupon: req.session.cupon && req.session.cupon.codigo,
            datos: req.body
        });

        req.session.carrito = {};
        delete req.session.cupon;

        setFlash(req, "exito", resultado.mensaje);
        return res.redirect(`/pedido/${resultado.pedido._id}?nuevo=1`);
    } catch (error) {
        if (error && error.cuponInvalido) {
            delete req.session.cupon;
        }
        registrar(error, "Error al procesar el checkout:");
        setFlash(req, "error", mensajeDe(error, "No se pudo procesar la compra."));
        return res.redirect("/carrito");
    }
}

async function entregarPedido(req, res) {
    const id = Number.parseInt(req.params.id, 10) || 0;

    try {
        const resultado = await confirmarEntrega(id, req.session.user);
        setFlash(req, "exito", resultado.mensaje);
        return res.redirect(`/pedido/${id}`);
    } catch (error) {
        registrar(error, "Error al confirmar la entrega:");
        setFlash(req, "error", mensajeDe(error, "No se pudo confirmar la entrega."));
        return res.redirect(error.status === 409 ? `/pedido/${id}` : "/pedidos");
    }
}

async function reordenarPedido(req, res) {
    const id = Number.parseInt(req.params.id, 10) || 0;

    try {
        const resultado = await reordenar(id, req.session.user, req.session.carrito || {});
        req.session.carrito = resultado.carrito;
        setFlash(req, resultado.tipo || "exito", resultado.mensaje);
        return res.redirect("/carrito");
    } catch (error) {
        registrar(error, "Error al reordenar:");
        setFlash(req, "error", mensajeDe(error, "No se pudo repetir el pedido."));

        if (error && error.sinStock) return res.redirect("/carrito");
        return res.redirect(error.status === 404 ? "/pedidos" : `/pedido/${id}`);
    }
}

async function cambiarEstadoPedido(req, res) {
    const id = Number.parseInt(req.params.id, 10) || 0;

    try {
        const resultado = await cambiarEstado(id, req.body.estado, req.session.user);
        setFlash(req, "exito", resultado.mensaje);
        return res.redirect(`/pedido/${id}`);
    } catch (error) {
        registrar(error, "Error al cambiar el estado del pedido:");
        setFlash(req, "error", mensajeDe(error, "No se pudo actualizar el pedido."));
        return res.redirect(error.status === 404 ? "/admin/pedidos" : `/pedido/${id}`);
    }
}

module.exports = {
    METODOS_PAGO,
    agregarAlCarrito,
    actualizarCarrito,
    vaciarCarrito,
    aplicarCupon,
    checkout,
    entregarPedido,
    reordenarPedido,
    cambiarEstadoPedido
};
