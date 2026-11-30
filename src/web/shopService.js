// Servicio del módulo de venta.
//
// Funciones puras: reciben datos, devuelven datos y lanzan ErrorNegocio.
// No conocen req, res, sesiones ni plantillas. Las usan tanto las rutas EJS
// heredadas (src/web/shopActions.js) como la API JSON (src/api/tienda.routes.js).

const mongoose = require("mongoose");

const ProductosModel = require("../models/productosModel.js");
const PedidosModel = require("../models/pedidosModel.js");
const UsuariosModel = require("../models/usuariosModel.js");
const { numero } = require("./helpers.js");
const { ErrorNegocio } = require("./errores.js");
const { crearNotificacion } = require("./socialService.js");
const { getCarrito, validarCupon, ESTADOS_PEDIDO } = require("./shopQueries.js");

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
    const total = (producto.variantes || []).reduce(
        (suma, variante) => suma + Number(variante.stock || 0),
        0
    );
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
                throw new ErrorNegocio(
                    `Stock insuficiente para ${item.nombre_producto} (${item.presentacion}).`,
                    409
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

// ---------------------------------------------------------------------------
// Carrito
// ---------------------------------------------------------------------------

async function agregarItem(carrito, { id_variante, cantidad }) {
    const idVariante = Number.parseInt(id_variante, 10);
    const unidades = Math.max(1, Math.min(99, Number.parseInt(cantidad, 10) || 1));

    if (!Number.isInteger(idVariante) || idVariante <= 0) {
        throw new ErrorNegocio("La presentación seleccionada no es válida.", 400);
    }

    const producto = await ProductosModel.findOne({
        "variantes._id": idVariante,
        activo: { $ne: false }
    }).lean();

    if (!producto) {
        throw new ErrorNegocio("El producto ya no está disponible.", 404);
    }

    const variante = (producto.variantes || []).find((item) => Number(item._id) === idVariante);
    const stock = Number(variante && variante.stock ? variante.stock : 0);
    if (!variante || stock <= 0) {
        throw new ErrorNegocio("Esa presentación está agotada.", 409);
    }

    const actualizado = { ...(carrito || {}) };
    const actual = Number(actualizado[idVariante] || 0);
    const nuevaCantidad = Math.min(stock, actual + unidades);
    actualizado[idVariante] = nuevaCantidad;

    if (nuevaCantidad === actual) {
        return {
            carrito: actualizado,
            tipo: "error",
            mensaje: `No hay más stock disponible de ${producto.nombre}.`
        };
    }

    return {
        carrito: actualizado,
        tipo: "exito",
        mensaje: `${producto.nombre} se agregó al carrito.`
    };
}

async function actualizarItem(carrito, { id_variante, cantidad, accion }) {
    const idVariante = Number.parseInt(id_variante, 10);
    const actualizado = { ...(carrito || {}) };

    if (!Number.isInteger(idVariante) || idVariante <= 0) {
        throw new ErrorNegocio("El producto del carrito no es válido.", 400);
    }

    if (accion === "quitar") {
        delete actualizado[idVariante];
        return { carrito: actualizado, tipo: "exito", mensaje: "Producto retirado del carrito." };
    }

    let unidades = Number.parseInt(cantidad, 10);
    if (!Number.isInteger(unidades) || unidades <= 0) {
        delete actualizado[idVariante];
        return { carrito: actualizado, tipo: "exito", mensaje: "Producto retirado del carrito." };
    }

    const producto = await ProductosModel.findOne({ "variantes._id": idVariante }).lean();
    const variante = producto
        ? (producto.variantes || []).find((item) => Number(item._id) === idVariante)
        : null;
    const stock = Number(variante && variante.stock ? variante.stock : 0);

    if (!variante || stock <= 0) {
        delete actualizado[idVariante];
        return {
            carrito: actualizado,
            tipo: "error",
            mensaje: "La presentación ya no tiene stock y fue retirada del carrito."
        };
    }

    let aviso = "";
    if (unidades > stock) {
        unidades = stock;
        aviso = `Solo hay ${stock} unidades disponibles de ${producto.nombre}.`;
    }

    actualizado[idVariante] = unidades;
    return {
        carrito: actualizado,
        tipo: aviso ? "error" : "exito",
        mensaje: aviso || "Cantidad actualizada."
    };
}

async function aplicarCuponAlCarrito(carrito, codigo) {
    const limpio = limpiarTexto(codigo, 40);

    if (!limpio) {
        return { cupon: null, tipo: "exito", mensaje: "Cupón eliminado." };
    }

    const datos = await getCarrito(carrito || {}, "");
    if (!datos.items.length) {
        throw new ErrorNegocio("Agrega productos antes de aplicar un cupón.", 400);
    }

    const resultado = await validarCupon(limpio, datos.subtotal);
    if (!resultado.ok) {
        throw new ErrorNegocio(resultado.motivo, 400);
    }

    return {
        cupon: { codigo: resultado.cupon.codigo },
        tipo: "exito",
        mensaje: `Cupón ${resultado.cupon.codigo} aplicado: -S/ ${resultado.descuento.toFixed(2)}.`
    };
}

// ---------------------------------------------------------------------------
// Checkout
// ---------------------------------------------------------------------------

async function procesarCheckout({ usuario, carrito, codigoCupon, datos = {} }) {
    const resumen = await getCarrito(carrito || {}, codigoCupon);

    if (!resumen.items.length) {
        throw new ErrorNegocio("Tu carrito está vacío.", 400);
    }
    if (resumen.hayProblemas) {
        throw new ErrorNegocio("Revisa las cantidades: hay productos sin stock suficiente.", 409);
    }
    if (resumen.cuponError) {
        const error = new ErrorNegocio(resumen.cuponError, 400);
        error.cuponInvalido = true;
        throw error;
    }

    const usuarioDb = await UsuariosModel.findById(Number(usuario._id)).lean();
    if (!usuarioDb) {
        throw new ErrorNegocio("No se encontró tu cuenta.", 404);
    }

    const direcciones = usuarioDb.direcciones || [];
    const idDireccion = Number.parseInt(datos.id_direccion, 10) || 0;
    let direccion = direcciones.find((item) => Number(item._id) === idDireccion) || null;
    let nuevaDireccion = null;

    if (!direccion && limpiarTexto(datos.nueva_direccion_linea1, 150)) {
        const linea1 = limpiarTexto(datos.nueva_direccion_linea1, 150);
        const distrito = limpiarTexto(datos.nueva_direccion_distrito, 80);
        const ciudad = limpiarTexto(datos.nueva_direccion_ciudad, 80);

        if (!distrito || !ciudad) {
            throw new ErrorNegocio("Completa distrito y ciudad para la nueva dirección.", 400);
        }

        const siguienteId =
            direcciones.reduce((maximo, item) => Math.max(maximo, Number(item._id) || 0), 0) + 1;

        nuevaDireccion = {
            _id: siguienteId,
            direccion_linea1: linea1,
            referencia: limpiarTexto(datos.nueva_direccion_referencia, 150),
            distrito,
            ciudad,
            departamento: limpiarTexto(datos.nueva_direccion_departamento, 80) || ciudad,
            codigo_postal: limpiarTexto(datos.nueva_direccion_codigo_postal, 20),
            es_predeterminada: direcciones.length === 0
        };
        direccion = nuevaDireccion;
    }

    if (!direccion) {
        throw new ErrorNegocio("Selecciona o registra una dirección de entrega.", 400);
    }

    const metodoPago = METODOS_PAGO.includes(datos.metodo_pago) ? datos.metodo_pago : "TARJETA";
    const notas = limpiarTexto(datos.notas, 500) || null;
    const ahora = new Date();
    const descuento = resumen.cupon ? resumen.descuento : 0;
    const total = Number(Math.max(0, resumen.subtotal - descuento).toFixed(2));
    const numeroPedido = await siguienteNumeroPedido();
    const pedidoId = await siguienteIdPedido();

    const itemsSnapshot = resumen.items.map((item, indice) => ({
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

    const reservados = await reservarStock(resumen.items);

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
            cupon: resumen.cupon
                ? {
                      id_cupon: Number(resumen.cupon._id),
                      codigo: resumen.cupon.codigo,
                      tipo_descuento: resumen.cupon.tipo_descuento,
                      valor_descuento: decimal(numero(resumen.cupon.valor_descuento))
                  }
                : null,
            estado_pedido: "PAGADO",
            moneda: "PEN",
            tipo_entrega: "delivery",
            origen: "web",
            subtotal: decimal(resumen.subtotal),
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

    for (const item of resumen.items) {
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

    return {
        pedido: {
            _id: pedido._id,
            numero_pedido: numeroPedido,
            estado_pedido: "PAGADO",
            subtotal: resumen.subtotal,
            descuento,
            total
        },
        mensaje: `Pedido ${numeroPedido} creado correctamente.`
    };
}

// ---------------------------------------------------------------------------
// Pedidos
// ---------------------------------------------------------------------------

async function confirmarEntrega(id, usuario) {
    const pedidoId = Number.parseInt(id, 10);
    if (!Number.isInteger(pedidoId) || pedidoId <= 0) {
        throw new ErrorNegocio("El pedido no es válido.", 400);
    }

    const pedido = await PedidosModel.findById(pedidoId).lean();
    if (!pedido) {
        throw new ErrorNegocio("El pedido no existe.", 404);
    }
    if (Number(pedido.usuario && pedido.usuario.id_usuario) !== Number(usuario._id)) {
        throw new ErrorNegocio("No tienes acceso a este pedido.", 404);
    }
    if (!["PAGADO", "EN_PREPARACION", "ENVIADO"].includes(pedido.estado_pedido)) {
        throw new ErrorNegocio("Este pedido ya no puede confirmarse como recibido.", 409);
    }

    const ahora = new Date();
    await PedidosModel.updateOne(
        { _id: pedidoId },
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

    return {
        pedido: { _id: pedidoId, numero_pedido: pedido.numero_pedido, estado_pedido: "ENTREGADO" },
        mensaje: "Pedido marcado como entregado. ¡Ya puedes dejar tu reseña!"
    };
}

async function reordenar(id, usuario, carrito) {
    const pedidoId = Number.parseInt(id, 10);
    if (!Number.isInteger(pedidoId) || pedidoId <= 0) {
        throw new ErrorNegocio("El pedido no es válido.", 400);
    }

    const pedido = await PedidosModel.findById(pedidoId).lean();
    if (!pedido || Number(pedido.usuario && pedido.usuario.id_usuario) !== Number(usuario._id)) {
        throw new ErrorNegocio("No tienes acceso a este pedido.", 404);
    }
    if (pedido.estado_pedido === "CANCELADO") {
        throw new ErrorNegocio("No puedes repetir un pedido cancelado.", 409);
    }

    const actualizado = { ...(carrito || {}) };
    let agregados = 0;
    let sinStock = 0;

    for (const item of pedido.items || []) {
        const producto = await ProductosModel.findById(Number(item.id_producto)).lean();
        const variante = producto
            ? (producto.variantes || []).find((v) => Number(v._id) === Number(item.id_variante))
            : null;
        const stock = Number(variante && variante.stock ? variante.stock : 0);
        const actual = Number(actualizado[item.id_variante] || 0);
        const disponible = Math.max(0, stock - actual);
        const cantidad = Math.min(disponible, Number(item.cantidad) || 0);

        if (cantidad > 0) {
            actualizado[item.id_variante] = actual + cantidad;
            agregados += 1;
        } else {
            sinStock += 1;
        }
    }

    if (!agregados) {
        const error = new ErrorNegocio("Los productos de este pedido no tienen stock disponible.", 409);
        error.sinStock = true;
        throw error;
    }

    return {
        carrito: actualizado,
        agregados,
        sinStock,
        mensaje: sinStock
            ? `Se agregaron ${agregados} productos al carrito. Algunos no tenían stock suficiente.`
            : "Los productos del pedido se agregaron nuevamente al carrito."
    };
}

async function cambiarEstado(id, estadoSolicitado, usuario) {
    const pedidoId = Number.parseInt(id, 10);
    const estado = String(estadoSolicitado || "").toUpperCase();

    if (!Number.isInteger(pedidoId) || pedidoId <= 0 || !ESTADOS_PEDIDO.includes(estado)) {
        throw new ErrorNegocio("El estado solicitado no es válido.", 400);
    }

    const pedido = await PedidosModel.findById(pedidoId).lean();
    if (!pedido) {
        throw new ErrorNegocio("El pedido no existe.", 404);
    }
    if (pedido.estado_pedido === estado) {
        throw new ErrorNegocio("El pedido ya tiene ese estado.", 409);
    }
    if (pedido.estado_pedido === "CANCELADO") {
        throw new ErrorNegocio("Un pedido cancelado no puede reabrirse.", 409);
    }
    if (estado === "CANCELADO" && pedido.estado_pedido === "ENTREGADO") {
        throw new ErrorNegocio("Un pedido entregado no puede cancelarse.", 409);
    }

    const ahora = new Date();
    const cambios = { estado_pedido: estado, actualizado_en: ahora };
    if (estado === "ENVIADO") cambios["envio.fecha_envio"] = ahora;
    if (estado === "ENTREGADO") cambios["envio.fecha_entrega_real"] = ahora;

    const actualizacion = {
        $set: cambios,
        $push: {
            historial_estados: {
                estado,
                fecha: ahora,
                usuario: usuario.nombre_completo,
                comentario: "Estado actualizado desde el panel de pedidos"
            }
        }
    };

    if (estado === "CANCELADO") {
        actualizacion.$set["pagos.$[].estado_pago"] = "REEMBOLSADO";
        await restaurarStock(pedido.items || []);
    }

    await PedidosModel.updateOne({ _id: pedidoId }, actualizacion);

    await crearNotificacion({
        usuarioId: pedido.usuario && pedido.usuario.id_usuario,
        tipo: "pedido",
        titulo: "Actualización de tu pedido",
        mensaje: `Tu pedido ${pedido.numero_pedido} cambió al estado ${estado}.`,
        coleccion: "pedidos",
        referenciaId: pedido._id
    });

    return {
        pedido: { _id: pedidoId, numero_pedido: pedido.numero_pedido, estado_pedido: estado },
        mensaje: `Pedido ${pedido.numero_pedido} actualizado a ${estado}.`
    };
}

module.exports = {
    METODOS_PAGO,
    agregarItem,
    actualizarItem,
    aplicarCuponAlCarrito,
    procesarCheckout,
    confirmarEntrega,
    reordenar,
    cambiarEstado
};
