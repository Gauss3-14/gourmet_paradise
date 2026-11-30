// Consultas del módulo de venta: catálogo, carrito, pedidos y cupones.

const ProductosModel = require("../models/productosModel.js");
const CategoriasModel = require("../models/categoriasModel.js");
const PedidosModel = require("../models/pedidosModel.js");
const ResenasModel = require("../models/resenasModel.js");
const PublicacionesModel = require("../models/publicacionesModel.js");
const UsuariosModel = require("../models/usuariosModel.js");
const CuponesModel = require("../models/cuponesModel.js");
const { numero } = require("./helpers.js");
const { puedeVerPedidos, puedeGestionarPedidos } = require("./auth.js");

const PEDIDOS_POR_PAGINA = 8;
const PRODUCTOS_POR_PAGINA = 12;
const ESTADOS_PEDIDO = ["PENDIENTE", "PAGADO", "EN_PREPARACION", "ENVIADO", "ENTREGADO", "CANCELADO"];

function escaparRegex(texto) {
    return String(texto).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function precioVariante(variante) {
    const regular = numero(variante.precio_regular);
    const oferta = numero(variante.precio_oferta);
    return oferta > 0 && oferta < regular ? oferta : regular;
}

function mapearProducto(producto) {
    const variantes = (producto.variantes || []).map((variante) => {
        const precio_regular_num = numero(variante.precio_regular);
        const precio_oferta_num = numero(variante.precio_oferta);
        const precio_efectivo = precioVariante(variante);
        return {
            ...variante,
            precio_regular_num,
            precio_oferta_num,
            precio_efectivo,
            disponible: Number(variante.stock) > 0
        };
    });

    const precios = variantes.map((variante) => variante.precio_efectivo).filter((precio) => precio > 0);
    const stock_real = variantes.reduce((total, variante) => total + Number(variante.stock || 0), 0);
    const resumen = producto.resumen_resenas || { promedio: 0, total: 0 };

    return {
        ...producto,
        variantes,
        precio_desde: precios.length ? Math.min(...precios) : numero(producto.precio_min),
        precio_hasta: precios.length ? Math.max(...precios) : numero(producto.precio_max),
        stock_real,
        disponible: variantes.some((variante) => variante.disponible),
        resumen: {
            promedio: numero(resumen.promedio),
            total: Number(resumen.total || 0),
            distribucion: resumen.distribucion || {}
        }
    };
}

async function getCategorias() {
    return CategoriasModel.find({ activo: { $ne: false } }).sort({ nombre: 1 }).lean();
}

async function getCatalogo({ q = "", categoria = "", orden = "relevancia", pagina = 1 } = {}) {
    const filtro = { activo: { $ne: false } };

    if (q) {
        const regex = new RegExp(escaparRegex(q.trim()), "i");
        filtro.$or = [
            { nombre: regex },
            { descripcion: regex },
            { notas_de_cata: regex },
            { tags: regex },
            { "marca.nombre": regex }
        ];
    }

    if (categoria) {
        const idCategoria = Number.parseInt(categoria, 10);
        if (Number.isInteger(idCategoria) && idCategoria > 0) {
            filtro["categoria.id_categoria"] = idCategoria;
        } else {
            const encontrada = await CategoriasModel.findOne({ slug: categoria }).select("_id").lean();
            if (encontrada) filtro["categoria.id_categoria"] = encontrada._id;
        }
    }

    const ordenes = {
        precio_asc: { precio_min: 1, nombre: 1 },
        precio_desc: { precio_min: -1, nombre: 1 },
        nombre: { nombre: 1 },
        nuevos: { creado_en: -1, _id: -1 },
        relevancia: { destacado: -1, creado_en: -1, _id: -1 }
    };
    const ordenMongo = ordenes[orden] || ordenes.relevancia;
    const limite = PRODUCTOS_POR_PAGINA;

    const [total, productos, categorias] = await Promise.all([
        ProductosModel.countDocuments(filtro),
        ProductosModel.find(filtro)
            .sort(ordenMongo)
            .skip((pagina - 1) * limite)
            .limit(limite)
            .lean(),
        getCategorias()
    ]);

    return {
        productos: productos.map(mapearProducto),
        categorias,
        total,
        pagina,
        totalPaginas: Math.max(1, Math.ceil(total / limite)),
        filtros: { q, categoria, orden }
    };
}

async function getProducto(slug) {
    const producto = await ProductosModel.findOne({ slug }).lean();
    if (!producto) return null;

    const productoMapeado = mapearProducto(producto);
    const idsCategoria = producto.categoria && producto.categoria.id_categoria;

    const [resenas, publicaciones, relacionados] = await Promise.all([
        ResenasModel.find({ "producto.id_producto": Number(producto._id), estado: "aprobada" })
            .sort({ fecha_resena: -1, _id: -1 })
            .limit(8)
            .lean(),
        PublicacionesModel.find({ "producto.id_producto": Number(producto._id), estado: { $in: ["activa", null] } })
            .sort({ creado_en: -1, _id: -1 })
            .limit(4)
            .lean(),
        idsCategoria
            ? ProductosModel.find({
                  "categoria.id_categoria": idsCategoria,
                  _id: { $ne: producto._id },
                  activo: { $ne: false }
              })
                  .sort({ destacado: -1, creado_en: -1 })
                  .limit(4)
                  .lean()
            : []
    ]);

    return {
        producto: productoMapeado,
        resenas,
        publicaciones,
        relacionados: relacionados.map(mapearProducto)
    };
}

async function validarCupon(codigo, subtotal) {
    const limpio = String(codigo || "").trim();
    if (!limpio) {
        return { ok: false, cupon: null, descuento: 0, motivo: "Ingresa un código de cupón." };
    }

    const cupon = await CuponesModel.findOne({
        codigo: new RegExp("^" + escaparRegex(limpio) + "$", "i")
    }).lean();

    if (!cupon) {
        return { ok: false, cupon: null, descuento: 0, motivo: "El cupón no existe." };
    }
    if (cupon.activo === false) {
        return { ok: false, cupon: null, descuento: 0, motivo: "El cupón está desactivado." };
    }
    if (cupon.fecha_expiracion && new Date(cupon.fecha_expiracion).getTime() < Date.now()) {
        return { ok: false, cupon: null, descuento: 0, motivo: "El cupón está vencido." };
    }

    const compraMinima = numero(cupon.compra_minima);
    if (compraMinima > 0 && Number(subtotal) < compraMinima) {
        return {
            ok: false,
            cupon: null,
            descuento: 0,
            motivo: `El cupón requiere una compra mínima de S/ ${compraMinima.toFixed(2)}.`
        };
    }

    const valor = numero(cupon.valor_descuento);
    let descuento = cupon.tipo_descuento === "PORCENTAJE"
        ? (Number(subtotal) * valor) / 100
        : valor;
    descuento = Math.min(Math.max(0, descuento), Number(subtotal));

    return {
        ok: true,
        cupon,
        descuento: Number(descuento.toFixed(2)),
        motivo: ""
    };
}

async function getCarrito(carrito = {}, codigoCupon = "") {
    const entradas = Object.entries(carrito || {});
    const ids = entradas
        .map(([id]) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 0);

    if (!ids.length) {
        return {
            items: [],
            eliminados: 0,
            subtotal: 0,
            descuento: 0,
            costoEnvio: 0,
            total: 0,
            cantidad: 0,
            cupon: null,
            cuponError: "",
            hayProblemas: false
        };
    }

    const productos = await ProductosModel.find({ "variantes._id": { $in: ids } }).lean();
    const mapa = new Map();
    productos.forEach((producto) => {
        (producto.variantes || []).forEach((variante) => {
            if (ids.includes(Number(variante._id))) {
                mapa.set(Number(variante._id), { producto, variante });
            }
        });
    });

    let eliminados = 0;
    const items = [];
    entradas.forEach(([clave, valor]) => {
        const idVariante = Number(clave);
        const encontrado = mapa.get(idVariante);
        if (!encontrado) {
            eliminados += 1;
            return;
        }

        const { producto, variante } = encontrado;
        const cantidad = Math.max(1, Number.parseInt(valor, 10) || 1);
        const precio = precioVariante(variante);
        const stock = Number(variante.stock || 0);

        items.push({
            id_variante: idVariante,
            id_producto: Number(producto._id),
            nombre_producto: producto.nombre,
            slug: producto.slug,
            categoria: producto.categoria && producto.categoria.nombre ? producto.categoria.nombre : "Gourmet",
            sku: variante.sku,
            presentacion: variante.presentacion,
            precio_unitario: precio,
            precio_regular_num: numero(variante.precio_regular),
            precio_oferta_num: numero(variante.precio_oferta),
            cantidad,
            subtotal: Number((precio * cantidad).toFixed(2)),
            stock,
            disponible: stock > 0,
            excede_stock: cantidad > stock
        });
    });

    const subtotal = Number(items.reduce((total, item) => total + item.subtotal, 0).toFixed(2));
    const cantidad = items.reduce((total, item) => total + item.cantidad, 0);

    let cupon = null;
    let descuento = 0;
    let cuponError = "";
    if (codigoCupon) {
        const resultado = await validarCupon(codigoCupon, subtotal);
        if (resultado.ok) {
            cupon = resultado.cupon;
            descuento = resultado.descuento;
        } else {
            cuponError = resultado.motivo;
        }
    }

    const costoEnvio = 0;
    const total = Number(Math.max(0, subtotal - descuento + costoEnvio).toFixed(2));

    return {
        items,
        eliminados,
        subtotal,
        descuento,
        costoEnvio,
        total,
        cantidad,
        cupon,
        cuponError,
        hayProblemas: items.some((item) => !item.disponible || item.excede_stock)
    };
}

async function getDirecciones(usuarioId) {
    const usuario = await UsuariosModel.findById(Number(usuarioId)).select("direcciones").lean();
    const direcciones = (usuario && usuario.direcciones) || [];
    return direcciones
        .slice()
        .sort((a, b) => Number(Boolean(b.es_predeterminada)) - Number(Boolean(a.es_predeterminada)));
}

async function getMisPedidos(usuarioId, filtro = "todos", pagina = 1) {
    const base = { "usuario.id_usuario": Number(usuarioId) };
    const estadoValido = ESTADOS_PEDIDO.includes(filtro) ? filtro : "todos";
    const consulta = estadoValido === "todos" ? base : { ...base, estado_pedido: estadoValido };
    const limite = PEDIDOS_POR_PAGINA;

    const [pedidos, total, porEstado] = await Promise.all([
        PedidosModel.find(consulta)
            .sort({ fecha_pedido: -1, _id: -1 })
            .skip((pagina - 1) * limite)
            .limit(limite)
            .lean(),
        PedidosModel.countDocuments(consulta),
        PedidosModel.aggregate([{ $match: base }, { $group: { _id: "$estado_pedido", total: { $sum: 1 } } }])
    ]);

    const conteos = { todos: 0 };
    ESTADOS_PEDIDO.forEach((estado) => {
        conteos[estado] = 0;
    });
    porEstado.forEach((item) => {
        if (conteos[item._id] !== undefined) conteos[item._id] = item.total;
        conteos.todos += item.total;
    });

    return {
        pedidos: pedidos.map((pedido) => ({
            ...pedido,
            total_num: numero(pedido.total),
            items_count: (pedido.items || []).reduce((suma, item) => suma + Number(item.cantidad || 0), 0)
        })),
        total,
        conteos,
        filtro: estadoValido,
        pagina,
        totalPaginas: Math.max(1, Math.ceil(total / limite))
    };
}

async function getPedido(id, usuario) {
    const numeroPedido = Number.parseInt(id, 10);
    if (!Number.isInteger(numeroPedido) || numeroPedido <= 0) return null;

    const pedido = await PedidosModel.findById(numeroPedido).lean();
    if (!pedido) return null;

    const esPropietario = Number(pedido.usuario && pedido.usuario.id_usuario) === Number(usuario._id);
    const puedeVer = esPropietario || puedeVerPedidos(usuario);
    if (!puedeVer) return null;

    const puedeGestionar = puedeGestionarPedidos(usuario);
    const idsProductos = (pedido.items || []).map((item) => Number(item.id_producto));
    const productos = idsProductos.length
        ? await ProductosModel.find({ _id: { $in: idsProductos } }).select("_id slug").lean()
        : [];
    const mapaSlugs = new Map(productos.map((producto) => [Number(producto._id), producto.slug]));

    let idsResenados = new Set();
    if (esPropietario && pedido.estado_pedido === "ENTREGADO" && idsProductos.length) {
        const resenas = await ResenasModel.find({
            "usuario.id_usuario": Number(usuario._id),
            "producto.id_producto": { $in: idsProductos }
        })
            .select("producto.id_producto")
            .lean();
        idsResenados = new Set(resenas.map((resena) => Number(resena.producto.id_producto)));
    }

    const items = (pedido.items || []).map((item) => ({
        ...item,
        producto_slug: mapaSlugs.get(Number(item.id_producto)) || null,
        precio_unitario_num: numero(item.precio_unitario),
        subtotal_linea_num: numero(item.subtotal_linea),
        ya_resenada: idsResenados.has(Number(item.id_producto))
    }));

    return {
        pedido: {
            ...pedido,
            subtotal_num: numero(pedido.subtotal),
            descuento_num: numero(pedido.descuento),
            costo_envio_num: numero(pedido.costo_envio),
            total_num: numero(pedido.total)
        },
        items,
        esPropietario,
        puedeGestionar,
        puedeEntregar:
            esPropietario && ["PAGADO", "EN_PREPARACION", "ENVIADO"].includes(pedido.estado_pedido),
        puedeReordenar: esPropietario && pedido.estado_pedido !== "CANCELADO",
        puedeCancelar:
            puedeGestionar && ["PENDIENTE", "PAGADO", "EN_PREPARACION", "ENVIADO"].includes(pedido.estado_pedido),
        estadosPedido: puedeGestionar ? ESTADOS_PEDIDO : []
    };
}

async function getAdminPedidos({ estado = "todos", q = "", pagina = 1 } = {}) {
    const base = {};
    if (ESTADOS_PEDIDO.includes(estado)) base.estado_pedido = estado;
    if (q) {
        const regex = new RegExp(escaparRegex(q.trim()), "i");
        base.$or = [
            { numero_pedido: regex },
            { "usuario.nombre": regex },
            { "usuario.email": regex }
        ];
    }

    const limite = 12;
    const [pedidos, total, porEstado, resumen] = await Promise.all([
        PedidosModel.find(base)
            .sort({ fecha_pedido: -1, _id: -1 })
            .skip((pagina - 1) * limite)
            .limit(limite)
            .lean(),
        PedidosModel.countDocuments(base),
        PedidosModel.aggregate([
            { $match: base },
            { $group: { _id: "$estado_pedido", total: { $sum: 1 } } }
        ]),
        PedidosModel.aggregate([
            { $match: { ...base, estado_pedido: { $ne: "CANCELADO" } } },
            { $group: { _id: null, total: { $sum: "$total" } } }
        ])
    ]);

    const conteos = { todos: 0 };
    ESTADOS_PEDIDO.forEach((valor) => {
        conteos[valor] = 0;
    });
    porEstado.forEach((item) => {
        if (conteos[item._id] !== undefined) conteos[item._id] = item.total;
        conteos.todos += item.total;
    });

    return {
        pedidos: pedidos.map((pedido) => ({
            ...pedido,
            total_num: numero(pedido.total),
            items_count: (pedido.items || []).reduce((suma, item) => suma + Number(item.cantidad || 0), 0)
        })),
        total,
        conteos,
        filtro: ESTADOS_PEDIDO.includes(estado) ? estado : "todos",
        q,
        pagina,
        totalPaginas: Math.max(1, Math.ceil(total / limite)),
        resumen: {
            total: resumen.length ? numero(resumen[0].total) : 0,
            pedidos: total
        }
    };
}

module.exports = {
    ESTADOS_PEDIDO,
    PEDIDOS_POR_PAGINA,
    PRODUCTOS_POR_PAGINA,
    mapearProducto,
    precioVariante,
    getCategorias,
    getCatalogo,
    getProducto,
    validarCupon,
    getCarrito,
    getDirecciones,
    getMisPedidos,
    getPedido,
    getAdminPedidos
};
