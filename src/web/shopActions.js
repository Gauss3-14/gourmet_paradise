// Acciones del módulo de venta: carrito, cupones, checkout y pedidos.

const mongoose = require("mongoose");

const ProductosModel = require("../models/productosModel.js");
const PedidosModel = require("../models/pedidosModel.js");
const UsuariosModel = require("../models/usuariosModel.js");
const { setFlash, urlSegura, numero } = require("./helpers.js");
const { crearNotificacion } = require("./actions.js");
const { getCarrito, validarCupon, getPedido } = require("./shopQueries.js");

const METODOS_PAGO = ["TARJETA", "YAPE", "PLIN", "TRANSFERENCIA"];

function decimal(valor) {
    return mongoose.Types.Decimal128.fromString(Number(valor || 0).toFixed(2));
}

function limpiarTexto(valor, maximo = 500) {
    return String(valor || "").trim().slice(0, maximo);
}

async function recalcularStockTotal(productoId) {
    const producto = await ProductosModel.findById(Number(productoId)).select("variantes").lean();
    if (!producto) return;
    const total = (producto.variantes || []).reduce((suma, variante) => suma + Number(variante.stock || 0), 0);
    await ProductosModel.updateOne({ _id: Number(productoId) }, { $set: { stock_total: total } });
}

async function restaurarStock(items) {
    for (const item of items) {
        await ProductosModel.updateOne(
            { _id: Number(item.id_producto), "variantes._id": Number(item.id_variante) },
            { $inc: { "variantes.$.stock": Number(item.cantidad) } }
        );
        await recalcularStockTotal(item.id_producto);
    }
}

async function reservarStock(items) {
    const reservados = [];
    try {
        for (const item of items) {
            const resultado = await ProductosModel.updateOne(
                {
                    _id: Number(item.id_producto),
                    "variantes._id": Number(item.id_variante),
                    "variantes.stock": { $gte: Number(item.cantidad) }
                },
                { $inc: { "variantes.$.stock": -Number(item.cantidad) } }
            );

            if (resultado.modifiedCount !== 1) {
                throw new Error(
                    `Stock insuficiente para ${item.nombre_producto} (${item.presentacion}).`
                );
            }
            reservados.push(item);
        }
    } catch (error) {
        await restaurarStock(reservados);
        throw error;
    }
    return reservados;
}

async function siguienteIdPedido() {
    const ultimo = await PedidosModel.findOne().sort({ _id: -1 }).select("_id").lean();
    return (ultimo ? Number(ultimo._id) : 0) + 1;
}

async function siguienteNumeroPedido() {
    const anio = new Date().getFullYear();
    const prefijo = `GP-${anio}-`;
    const ultimo = await PedidosModel.findOne({ numero_pedido: { $regex: `^${prefijo}` } })
        .sort({ numero_pedido: -1 })
        .select("numero_pedido")
        .lean();

    let consecutivo = 1;
    if (ultimo && ultimo.numero_pedido) {
        const partes = String(ultimo.numero_pedido).split("-");
        consecutivo = (Number.parseInt(partes[2], 10) || 0) + 1;
    }
    return `${prefijo}${String(consecutivo).padStart(6, "0")}`;
}

async function agregarAlCarrito(req, res) {
    const idVariante = Number.parseInt(req.body.id_variante, 10);
    const cantidad = Math.max(1, Math.min(99, Number.parseInt(req.body.cantidad, 10) || 1));
    const volver = urlSegura(req, "/carrito");

    if (!Number.isInteger(idVariante) || idVariante <= 0) {
        setFlash(req, "error", "La presentación seleccionada no es válida.");
        return res.redirect(volver);
    }

    try {
        const producto = await ProductosModel.findOne({
            "variantes._id": idVariante,
            activo: { $ne: false }
        }).lean();

        if (!producto) {
            setFlash(req, "error", "El producto ya no está disponible.");
            return res.redirect(volver);
        }

        const variante = (producto.variantes || []).find((item) => Number(item._id) === idVariante);
        const stock = Number(variante && variante.stock ? variante.stock : 0);
        if (!variante || stock <= 0) {
            setFlash(req, "error", "Esa presentación está agotada.");
            return res.redirect(volver);
        }

        const carrito = { ...(req.session.carrito || {}) };
        const actual = Number(carrito[idVariante] || 0);
        const nuevaCantidad = Math.min(stock, actual + cantidad);
        carrito[idVariante] = nuevaCantidad;
        req.session.carrito = carrito;

        if (nuevaCantidad === actual) {
            setFlash(req, "error", `No hay más stock disponible de ${producto.nombre}.`);
        } else {
            setFlash(req, "exito", `${producto.nombre} se agregó al carrito.`);
        }
        return res.redirect(volver);
    } catch (error) {
        console.error("Error al agregar al carrito:", error);
        setFlash(req, "error", "No se pudo agregar el producto al carrito.");
        return res.redirect(volver);
    }
}

async function actualizarCarrito(req, res) {
    const idVariante = Number.parseInt(req.body.id_variante, 10);
    const accion = req.body.accion || "actualizar";
    const carrito = { ...(req.session.carrito || {}) };

    if (!Number.isInteger(idVariante) || idVariante <= 0) {
        setFlash(req, "error", "El producto del carrito no es válido.");
        return res.redirect("/carrito");
    }

    if (accion === "quitar") {
        delete carrito[idVariante];
        req.session.carrito = carrito;
        setFlash(req, "exito", "Producto retirado del carrito.");
        return res.redirect("/carrito");
    }

    let cantidad = Number.parseInt(req.body.cantidad, 10);
    if (!Number.isInteger(cantidad) || cantidad <= 0) {
        delete carrito[idVariante];
        req.session.carrito = carrito;
        setFlash(req, "exito", "Producto retirado del carrito.");
        return res.redirect("/carrito");
    }

    try {
        const producto = await ProductosModel.findOne({ "variantes._id": idVariante }).lean();
        const variante = producto
            ? (producto.variantes || []).find((item) => Number(item._id) === idVariante)
            : null;
        const stock = Number(variante && variante.stock ? variante.stock : 0);

        if (!variante || stock <= 0) {
            delete carrito[idVariante];
            req.session.carrito = carrito;
            setFlash(req, "error", "La presentación ya no tiene stock y fue retirada del carrito.");
            return res.redirect("/carrito");
        }

        if (cantidad > stock) {
            cantidad = stock;
            setFlash(req, "error", `Solo hay ${stock} unidades disponibles de ${producto.nombre}.`);
        } else {
            setFlash(req, "exito", "Cantidad actualizada.");
        }

        carrito[idVariante] = cantidad;
        req.session.carrito = carrito;
        return res.redirect("/carrito");
    } catch (error) {
        console.error("Error al actualizar el carrito:", error);
        setFlash(req, "error", "No se pudo actualizar el carrito.");
        return res.redirect("/carrito");
    }
}

function vaciarCarrito(req, res) {
    req.session.carrito = {};
    delete req.session.cupon;
    setFlash(req, "exito", "Carrito vaciado.");
    return res.redirect("/carrito");
}

async function aplicarCupon(req, res) {
    const codigo = limpiarTexto(req.body.codigo, 40);

    if (!codigo) {
        delete req.session.cupon;
        setFlash(req, "exito", "Cupón eliminado.");
        return res.redirect("/carrito");
    }

    try {
        const datos = await getCarrito(req.session.carrito || {}, "");
        if (!datos.items.length) {
            setFlash(req, "error", "Agrega productos antes de aplicar un cupón.");
            return res.redirect("/carrito");
        }

        const resultado = await validarCupon(codigo, datos.subtotal);
        if (!resultado.ok) {
            delete req.session.cupon;
            setFlash(req, "error", resultado.motivo);
            return res.redirect("/carrito");
        }

        req.session.cupon = { codigo: resultado.cupon.codigo };
        setFlash(req, "exito", `Cupón ${resultado.cupon.codigo} aplicado: -S/ ${resultado.descuento.toFixed(2)}.`);
        return res.redirect("/carrito");
    } catch (error) {
        console.error("Error al aplicar cupón:", error);
        setFlash(req, "error", "No se pudo validar el cupón.");
        return res.redirect("/carrito");
    }
}

async function checkout(req, res) {
    const usuario = req.session.user;

    try {
        const datos = await getCarrito(
            req.session.carrito || {},
            req.session.cupon && req.session.cupon.codigo
        );

        if (!datos.items.length) {
            setFlash(req, "error", "Tu carrito está vacío.");
            return res.redirect("/carrito");
        }
        if (datos.hayProblemas) {
            setFlash(req, "error", "Revisa las cantidades: hay productos sin stock suficiente.");
            return res.redirect("/carrito");
        }
        if (datos.cuponError) {
            delete req.session.cupon;
            setFlash(req, "error", datos.cuponError);
            return res.redirect("/carrito");
        }

        const usuarioDb = await UsuariosModel.findById(Number(usuario._id)).lean();
        if (!usuarioDb) {
            setFlash(req, "error", "No se encontró tu cuenta.");
            return res.redirect("/carrito");
        }

        const direcciones = usuarioDb.direcciones || [];
        const idDireccion = Number.parseInt(req.body.id_direccion, 10) || 0;
        let direccion = direcciones.find((item) => Number(item._id) === idDireccion) || null;
        let nuevaDireccion = null;

        if (!direccion && limpiarTexto(req.body.nueva_direccion_linea1, 150)) {
            const linea1 = limpiarTexto(req.body.nueva_direccion_linea1, 150);
            const distrito = limpiarTexto(req.body.nueva_direccion_distrito, 80);
            const ciudad = limpiarTexto(req.body.nueva_direccion_ciudad, 80);
            if (!distrito || !ciudad) {
                setFlash(req, "error", "Completa distrito y ciudad para la nueva dirección.");
                return res.redirect("/carrito#checkout");
            }

            const siguienteId = direcciones.reduce(
                (maximo, item) => Math.max(maximo, Number(item._id) || 0),
                0
            ) + 1;

            nuevaDireccion = {
                _id: siguienteId,
                direccion_linea1: linea1,
                referencia: limpiarTexto(req.body.nueva_direccion_referencia, 150),
                distrito,
                ciudad,
                departamento: limpiarTexto(req.body.nueva_direccion_departamento, 80) || ciudad,
                codigo_postal: limpiarTexto(req.body.nueva_direccion_codigo_postal, 20),
                es_predeterminada: direcciones.length === 0
            };
            direccion = nuevaDireccion;
        }

        if (!direccion) {
            setFlash(req, "error", "Selecciona o registra una dirección de entrega.");
            return res.redirect("/carrito#checkout");
        }

        const metodoPago = METODOS_PAGO.includes(req.body.metodo_pago)
            ? req.body.metodo_pago
            : "TARJETA";
        const notas = limpiarTexto(req.body.notas, 500) || null;
        const ahora = new Date();
        const descuento = datos.cupon ? datos.descuento : 0;
        const total = Number(Math.max(0, datos.subtotal - descuento).toFixed(2));
        const numeroPedido = await siguienteNumeroPedido();
        const pedidoId = await siguienteIdPedido();

        const itemsSnapshot = datos.items.map((item, indice) => ({
            _id: indice + 1,
            id_variante: item.id_variante,
            id_producto: item.id_producto,
            sku: item.sku,
            nombre_producto: item.nombre_producto,
            presentacion: item.presentacion,
            cantidad: item.cantidad,
            precio_unitario: decimal(item.precio_unitario),
            subtotal_linea: decimal(item.subtotal)
        }));

        const reservados = await reservarStock(datos.items);

        let pedido;
        try {
            pedido = await PedidosModel.create({
                _id: pedidoId,
                numero_pedido: numeroPedido,
                usuario: {
                    id_usuario: Number(usuario._id),
                    nombre: usuario.nombre_completo,
                    email: usuario.email
                },
                direccion_envio: {
                    id_direccion: Number(direccion._id),
                    direccion_linea1: direccion.direccion_linea1,
                    referencia: direccion.referencia || "",
                    distrito: direccion.distrito,
                    ciudad: direccion.ciudad,
                    departamento: direccion.departamento || direccion.ciudad,
                    codigo_postal: direccion.codigo_postal || ""
                },
                cupon: datos.cupon
                    ? {
                          id_cupon: Number(datos.cupon._id),
                          codigo: datos.cupon.codigo,
                          tipo_descuento: datos.cupon.tipo_descuento,
                          valor_descuento: decimal(numero(datos.cupon.valor_descuento))
                      }
                    : null,
                estado_pedido: "PAGADO",
                moneda: "PEN",
                tipo_entrega: "delivery",
                origen: "web",
                subtotal: decimal(datos.subtotal),
                descuento: decimal(descuento),
                costo_envio: decimal(0),
                total: decimal(total),
                fecha_pedido: ahora,
                historial_estados: [
                    {
                        estado: "PAGADO",
                        fecha: ahora,
                        usuario: usuario.nombre_completo,
                        comentario: "Pago simulado aprobado en la tienda web"
                    }
                ],
                envio: {
                    transportista: null,
                    tracking: null,
                    fecha_envio: null,
                    fecha_entrega_estimada: null,
                    fecha_entrega_real: null
                },
                notas,
                facturacion: null,
                items: itemsSnapshot,
                pagos: [
                    {
                        _id: 1,
                        metodo_pago: metodoPago,
                        transaccion_id: `TXN-${metodoPago}-${String(Date.now()).slice(-6)}`,
                        monto: decimal(total),
                        estado_pago: "APROBADO",
                        fecha_pago: ahora
                    }
                ],
                actualizado_en: ahora,
                auditoria: { creado_por: "web", canal: "checkout-simulado" }
            });
        } catch (error) {
            await restaurarStock(reservados);
            throw error;
        }

        for (const item of datos.items) {
            try {
                await recalcularStockTotal(item.id_producto);
            } catch (error) {
                console.error("No se pudo recalcular el stock total:", error);
            }
        }

        try {
            if (nuevaDireccion) {
                await UsuariosModel.updateOne(
                    { _id: Number(usuario._id) },
                    { $push: { direcciones: nuevaDireccion }, $set: { ultima_actividad: ahora } }
                );
            } else {
                await UsuariosModel.updateOne(
                    { _id: Number(usuario._id) },
                    { $set: { ultima_actividad: ahora } }
                );
            }
        } catch (error) {
            console.error("No se pudo actualizar la actividad del usuario:", error);
        }

        await crearNotificacion({
            usuarioId: usuario._id,
            tipo: "pedido",
            titulo: "Pedido registrado",
            mensaje: `Tu pedido ${numeroPedido} fue registrado y el pago simulado fue aprobado.`,
            coleccion: "pedidos",
            referenciaId: pedido._id
        });

        req.session.carrito = {};
        delete req.session.cupon;

        setFlash(req, "exito", `Pedido ${numeroPedido} creado correctamente.`);
        return res.redirect(`/pedido/${pedido._id}?nuevo=1`);
    } catch (error) {
        console.error("Error al procesar el checkout:", error);
        setFlash(req, "error", error.message || "No se pudo procesar la compra.");
        return res.redirect("/carrito");
    }
}

async function entregarPedido(req, res) {
    const id = Number.parseInt(req.params.id, 10);
    const usuario = req.session.user;

    if (!Number.isInteger(id) || id <= 0) {
        setFlash(req, "error", "El pedido no es válido.");
        return res.redirect("/pedidos");
    }

    try {
        const pedido = await PedidosModel.findById(id).lean();
        if (!pedido) {
            setFlash(req, "error", "El pedido no existe.");
            return res.redirect("/pedidos");
        }
        if (Number(pedido.usuario && pedido.usuario.id_usuario) !== Number(usuario._id)) {
            setFlash(req, "error", "No tienes acceso a este pedido.");
            return res.redirect("/pedidos");
        }
        if (!["PAGADO", "EN_PREPARACION", "ENVIADO"].includes(pedido.estado_pedido)) {
            setFlash(req, "error", "Este pedido ya no puede confirmarse como recibido.");
            return res.redirect(`/pedido/${id}`);
        }

        const ahora = new Date();
        await PedidosModel.updateOne(
            { _id: id },
            {
                $set: {
                    estado_pedido: "ENTREGADO",
                    actualizado_en: ahora,
                    "envio.fecha_entrega_real": ahora,
                    "envio.fecha_envio": (pedido.envio && pedido.envio.fecha_envio) || ahora
                },
                $push: {
                    historial_estados: {
                        estado: "ENTREGADO",
                        fecha: ahora,
                        usuario: usuario.nombre_completo,
                        comentario: "Recepción confirmada por el cliente (demo)"
                    }
                }
            }
        );

        await crearNotificacion({
            usuarioId: usuario._id,
            tipo: "pedido",
            titulo: "Pedido entregado",
            mensaje: `Tu pedido ${pedido.numero_pedido} fue entregado. Ya puedes dejar tu reseña.`,
            coleccion: "pedidos",
            referenciaId: pedido._id
        });

        setFlash(req, "exito", "Pedido marcado como entregado. ¡Ya puedes dejar tu reseña!");
        return res.redirect(`/pedido/${id}`);
    } catch (error) {
        console.error("Error al confirmar la entrega:", error);
        setFlash(req, "error", "No se pudo confirmar la entrega.");
        return res.redirect(`/pedido/${id}`);
    }
}

async function reordenarPedido(req, res) {
    const id = Number.parseInt(req.params.id, 10);
    const usuario = req.session.user;

    if (!Number.isInteger(id) || id <= 0) {
        setFlash(req, "error", "El pedido no es válido.");
        return res.redirect("/pedidos");
    }

    try {
        const pedido = await PedidosModel.findById(id).lean();
        if (!pedido || Number(pedido.usuario && pedido.usuario.id_usuario) !== Number(usuario._id)) {
            setFlash(req, "error", "No tienes acceso a este pedido.");
            return res.redirect("/pedidos");
        }
        if (pedido.estado_pedido === "CANCELADO") {
            setFlash(req, "error", "No puedes repetir un pedido cancelado.");
            return res.redirect(`/pedido/${id}`);
        }

        const carrito = { ...(req.session.carrito || {}) };
        let agregados = 0;
        let sinStock = 0;

        for (const item of pedido.items || []) {
            const producto = await ProductosModel.findById(Number(item.id_producto)).lean();
            const variante = producto
                ? (producto.variantes || []).find((v) => Number(v._id) === Number(item.id_variante))
                : null;
            const stock = Number(variante && variante.stock ? variante.stock : 0);
            const actual = Number(carrito[item.id_variante] || 0);
            const disponible = Math.max(0, stock - actual);
            const cantidad = Math.min(disponible, Number(item.cantidad) || 0);

            if (cantidad > 0) {
                carrito[item.id_variante] = actual + cantidad;
                agregados += 1;
            } else {
                sinStock += 1;
            }
        }

        req.session.carrito = carrito;
        if (!agregados) {
            setFlash(req, "error", "Los productos de este pedido no tienen stock disponible.");
        } else if (sinStock) {
            setFlash(req, "exito", `Se agregaron ${agregados} productos al carrito. Algunos no tenían stock suficiente.`);
        } else {
            setFlash(req, "exito", "Los productos del pedido se agregaron nuevamente al carrito.");
        }
        return res.redirect("/carrito");
    } catch (error) {
        console.error("Error al reordenar:", error);
        setFlash(req, "error", "No se pudo repetir el pedido.");
        return res.redirect(`/pedido/${id}`);
    }
}

async function cambiarEstadoPedido(req, res) {
    const id = Number.parseInt(req.params.id, 10);
    const estado = String(req.body.estado || "").toUpperCase();
    const usuario = req.session.user;
    const estados = ["PENDIENTE", "PAGADO", "EN_PREPARACION", "ENVIADO", "ENTREGADO", "CANCELADO"];

    if (!Number.isInteger(id) || id <= 0 || !estados.includes(estado)) {
        setFlash(req, "error", "El estado solicitado no es válido.");
        return res.redirect(`/pedido/${id || ""}`);
    }

    try {
        const pedido = await PedidosModel.findById(id).lean();
        if (!pedido) {
            setFlash(req, "error", "El pedido no existe.");
            return res.redirect("/admin/pedidos");
        }
        if (pedido.estado_pedido === estado) {
            setFlash(req, "error", "El pedido ya tiene ese estado.");
            return res.redirect(`/pedido/${id}`);
        }
        if (pedido.estado_pedido === "CANCELADO") {
            setFlash(req, "error", "Un pedido cancelado no puede reabrirse.");
            return res.redirect(`/pedido/${id}`);
        }
        if (estado === "CANCELADO" && pedido.estado_pedido === "ENTREGADO") {
            setFlash(req, "error", "Un pedido entregado no puede cancelarse.");
            return res.redirect(`/pedido/${id}`);
        }

        const ahora = new Date();
        const cambios = {
            estado_pedido: estado,
            actualizado_en: ahora
        };

        if (estado === "ENVIADO") cambios["envio.fecha_envio"] = ahora;
        if (estado === "ENTREGADO") cambios["envio.fecha_entrega_real"] = ahora;

        const actualizacion = {
            $set: cambios,
            $push: {
                historial_estados: {
                    estado,
                    fecha: ahora,
                    usuario: usuario.nombre_completo,
                    comentario: `Estado actualizado desde el panel de pedidos`
                }
            }
        };

        if (estado === "CANCELADO") {
            actualizacion.$set["pagos.$[].estado_pago"] = "REEMBOLSADO";
            await restaurarStock(pedido.items || []);
        }

        await PedidosModel.updateOne({ _id: id }, actualizacion);

        await crearNotificacion({
            usuarioId: pedido.usuario && pedido.usuario.id_usuario,
            tipo: "pedido",
            titulo: "Actualización de tu pedido",
            mensaje: `Tu pedido ${pedido.numero_pedido} cambió al estado ${estado}.`,
            coleccion: "pedidos",
            referenciaId: pedido._id
        });

        setFlash(req, "exito", `Pedido ${pedido.numero_pedido} actualizado a ${estado}.`);
        return res.redirect(`/pedido/${id}`);
    } catch (error) {
        console.error("Error al cambiar el estado del pedido:", error);
        setFlash(req, "error", "No se pudo actualizar el pedido.");
        return res.redirect(`/pedido/${id}`);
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
