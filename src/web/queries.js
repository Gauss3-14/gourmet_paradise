const PublicacionesModel = require("../models/publicacionesModel.js");
const ComentariosModel = require("../models/comentariosModel.js");
const ReaccionesModel = require("../models/reaccionesModel.js");
const GruposModel = require("../models/gruposModel.js");
const MiembrosGrupoModel = require("../models/miembrosGrupoModel.js");
const NotificacionesModel = require("../models/notificacionesModel.js");
const TicketsSoporteModel = require("../models/ticketsSoporteModel.js");
const MensajesTicketModel = require("../models/mensajesTicketModel.js");
const ResenasModel = require("../models/resenasModel.js");
const UsuariosModel = require("../models/usuariosModel.js");
const ProductosModel = require("../models/productosModel.js");
const PedidosModel = require("../models/pedidosModel.js");
const { esStaff } = require("./auth.js");

const POSTS_POR_PAGINA = 8;

async function adjuntarResenas(publicaciones) {
    const ids = publicaciones
        .filter((publicacion) => publicacion.resena_id !== null && publicacion.resena_id !== undefined)
        .map((publicacion) => Number(publicacion.resena_id));

    if (!ids.length) {
        publicaciones.forEach((publicacion) => {
            publicacion.resena = null;
        });
        return publicaciones;
    }

    const resenas = await ResenasModel.find({ _id: { $in: ids } }).lean();
    const mapa = new Map(resenas.map((resena) => [Number(resena._id), resena]));

    publicaciones.forEach((publicacion) => {
        publicacion.resena =
            publicacion.resena_id !== null && publicacion.resena_id !== undefined
                ? mapa.get(Number(publicacion.resena_id)) || null
                : null;
    });

    return publicaciones;
}

async function reaccionesPropias(publicaciones, usuarioId) {
    const ids = publicaciones.map((publicacion) => publicacion._id);
    if (!ids.length) return {};

    const reacciones = await ReaccionesModel.find({
        objetivo_tipo: "publicacion",
        objetivo_id: { $in: ids },
        "usuario.id_usuario": usuarioId
    })
        .select("objetivo_id tipo")
        .lean();

    const mapa = {};
    reacciones.forEach((reaccion) => {
        mapa[String(reaccion.objetivo_id)] = reaccion.tipo;
    });
    return mapa;
}

async function getFeed({ usuarioId, tab = "todo", pagina = 1, limite = POSTS_POR_PAGINA }) {
    const filtro = { estado: { $in: ["activa", null] } };

    if (tab === "mios") {
        filtro["autor.id_usuario"] = usuarioId;
    } else {
        filtro.visibilidad = { $in: ["publica", null] };
        if (tab === "resenas") filtro.tipo = "resena";
        if (tab === "grupos") filtro.grupo = { $ne: null };
    }

    const [total, publicaciones] = await Promise.all([
        PublicacionesModel.countDocuments(filtro),
        PublicacionesModel.find(filtro)
            .sort({ creado_en: -1, _id: -1 })
            .skip((pagina - 1) * limite)
            .limit(limite)
            .lean()
    ]);

    await adjuntarResenas(publicaciones);
    const miReaccion = await reaccionesPropias(publicaciones, usuarioId);

    return {
        publicaciones,
        miReaccion,
        total,
        pagina,
        totalPaginas: Math.max(1, Math.ceil(total / limite))
    };
}

async function getPostDetail(id, usuarioId) {
    if (!id || !/^[a-f0-9]{24}$/i.test(String(id))) return null;

    const publicacion = await PublicacionesModel.findById(id).lean();
    if (!publicacion) return null;

    await adjuntarResenas([publicacion]);

    const comentarios = await ComentariosModel.find({ publicacion_id: publicacion._id })
        .sort({ creado_en: 1 })
        .lean();

    const idsComentarios = comentarios.map((comentario) => comentario._id);
    const reacciones = await ReaccionesModel.find({
        $or: [
            { objetivo_tipo: "publicacion", objetivo_id: publicacion._id },
            { objetivo_tipo: "comentario", objetivo_id: { $in: idsComentarios } }
        ]
    }).lean();

    const conteoPublicacion = { like: 0, love: 0, util: 0, total: 0 };
    const conteosComentarios = {};
    const miReaccionComentarios = {};
    let miReaccionPublicacion = null;

    idsComentarios.forEach((idComentario) => {
        conteosComentarios[String(idComentario)] = { like: 0, love: 0, util: 0, total: 0 };
    });

    reacciones.forEach((reaccion) => {
        const esPropia = Number(reaccion.usuario && reaccion.usuario.id_usuario) === Number(usuarioId);

        if (reaccion.objetivo_tipo === "publicacion") {
            if (conteoPublicacion[reaccion.tipo] !== undefined) conteoPublicacion[reaccion.tipo] += 1;
            conteoPublicacion.total += 1;
            if (esPropia) miReaccionPublicacion = reaccion.tipo;
            return;
        }

        const clave = String(reaccion.objetivo_id);
        if (!conteosComentarios[clave]) {
            conteosComentarios[clave] = { like: 0, love: 0, util: 0, total: 0 };
        }
        if (conteosComentarios[clave][reaccion.tipo] !== undefined) {
            conteosComentarios[clave][reaccion.tipo] += 1;
        }
        conteosComentarios[clave].total += 1;
        if (esPropia) miReaccionComentarios[clave] = reaccion.tipo;
    });

    return {
        publicacion,
        comentarios,
        conteoPublicacion,
        conteosComentarios,
        miReaccionPublicacion,
        miReaccionComentarios
    };
}

async function getProductos() {
    return ProductosModel.find({ activo: { $ne: false } })
        .select("_id nombre slug precio_min precio_max resumen_resenas")
        .sort({ nombre: 1 })
        .lean();
}

async function getGrupos(usuarioId) {
    const [grupos, membresias, conteos] = await Promise.all([
        GruposModel.find().sort({ nombre: 1 }).lean(),
        MiembrosGrupoModel.find({ id_usuario: usuarioId, estado: { $ne: "inactivo" } }).lean(),
        MiembrosGrupoModel.aggregate([{ $group: { _id: "$id_grupo", total: { $sum: 1 } } }])
    ]);

    const misGrupos = new Set(membresias.map((membresia) => String(membresia.id_grupo)));
    const mapaConteos = new Map(conteos.map((conteo) => [String(conteo._id), conteo.total]));

    grupos.forEach((grupo) => {
        grupo.esMiembro = misGrupos.has(String(grupo._id));
        grupo.miembros_reales = mapaConteos.get(String(grupo._id)) || 0;
    });

    return grupos;
}

async function getGrupo(slug, usuarioId) {
    const grupo = await GruposModel.findOne({ slug }).lean();
    if (!grupo) return null;

    const [miembros, publicaciones] = await Promise.all([
        MiembrosGrupoModel.find({ id_grupo: grupo._id, estado: { $ne: "inactivo" } }).lean(),
        PublicacionesModel.find({
            "grupo._id": grupo._id,
            estado: { $in: ["activa", null] }
        })
            .sort({ creado_en: -1 })
            .limit(30)
            .lean()
    ]);

    const idsUsuarios = miembros.map((miembro) => miembro.id_usuario);
    const usuarios = idsUsuarios.length
        ? await UsuariosModel.find({ _id: { $in: idsUsuarios } })
              .select("_id nombre apellido nombre_usuario avatar rol")
              .lean()
        : [];
    const mapaUsuarios = new Map(usuarios.map((usuario) => [Number(usuario._id), usuario]));

    const miembrosConDatos = miembros.map((miembro) => {
        const usuario = mapaUsuarios.get(Number(miembro.id_usuario));
        return {
            ...miembro,
            usuario: usuario || {
                _id: miembro.id_usuario,
                nombre: `Usuario ${miembro.id_usuario}`,
                apellido: "",
                nombre_usuario: "",
                avatar: null
            }
        };
    });

    const esMiembro = miembros.some((miembro) => Number(miembro.id_usuario) === Number(usuarioId));

    await adjuntarResenas(publicaciones);
    const miReaccion = await reaccionesPropias(publicaciones, usuarioId);

    grupo.esMiembro = esMiembro;
    grupo.miembros_reales = miembros.length;

    return {
        grupo,
        miembros: miembrosConDatos,
        publicaciones,
        miReaccion
    };
}

async function resolverUrlsNotificaciones(notificaciones) {
    const idsGrupos = [];
    const idsComentarios = [];

    notificaciones.forEach((notificacion) => {
        const referencia = notificacion.referencia || {};
        if (referencia.id === null || referencia.id === undefined) return;
        if (referencia.coleccion === "grupos") idsGrupos.push(referencia.id);
        if (referencia.coleccion === "comentarios") idsComentarios.push(referencia.id);
    });

    const [grupos, comentarios] = await Promise.all([
        idsGrupos.length
            ? GruposModel.find({ _id: { $in: idsGrupos } }).select("_id slug").lean()
            : [],
        idsComentarios.length
            ? ComentariosModel.find({ _id: { $in: idsComentarios } }).select("_id publicacion_id").lean()
            : []
    ]);

    const mapaGrupos = new Map(grupos.map((grupo) => [String(grupo._id), grupo.slug]));
    const mapaComentarios = new Map(
        comentarios.map((comentario) => [String(comentario._id), String(comentario.publicacion_id)])
    );

    return notificaciones.map((notificacion) => {
        const referencia = notificacion.referencia || {};
        let url = "/notificaciones";

        if (referencia.coleccion === "publicaciones" && referencia.id) {
            url = `/publicacion/${referencia.id}`;
        } else if (referencia.coleccion === "comentarios" && referencia.id) {
            const publicacionId = mapaComentarios.get(String(referencia.id));
            url = publicacionId ? `/publicacion/${publicacionId}#comentarios` : "/notificaciones";
        } else if (referencia.coleccion === "grupos" && referencia.id) {
            const slug = mapaGrupos.get(String(referencia.id));
            url = slug ? `/grupo/${slug}` : "/grupos";
        } else if (referencia.coleccion === "tickets_soporte" && referencia.id) {
            url = `/soporte/${referencia.id}`;
        } else if (referencia.coleccion === "pedidos" && referencia.id) {
            url = `/pedido/${referencia.id}`;
        }

        return { ...notificacion, url };
    });
}

async function getNotificaciones(usuarioId, filtro = "todas") {
    const base = { usuario_id: Number(usuarioId) };
    const consulta = filtro === "no_leidas" ? { ...base, leida: false } : base;

    const [notificaciones, total, noLeidas] = await Promise.all([
        NotificacionesModel.find(consulta).sort({ creado_en: -1 }).lean(),
        NotificacionesModel.countDocuments(base),
        NotificacionesModel.countDocuments({ ...base, leida: false })
    ]);

    return {
        notificaciones: await resolverUrlsNotificaciones(notificaciones),
        total,
        noLeidas,
        filtro
    };
}

async function getTickets(usuario, filtro = "todos") {
    // El staff ve todos los tickets; el cliente solo los propios.
    const staff = esStaff(usuario);
    const alcance = staff ? {} : { "usuario.id_usuario": Number(usuario._id) };
    const consulta = filtro === "todos" ? alcance : { ...alcance, estado: filtro };

    const [tickets, porEstado] = await Promise.all([
        TicketsSoporteModel.find(consulta).sort({ actualizado_en: -1, creado_en: -1 }).lean(),
        TicketsSoporteModel.aggregate([
            { $match: alcance },
            { $group: { _id: "$estado", total: { $sum: 1 } } }
        ])
    ]);

    const conteos = { todos: 0, abierto: 0, en_proceso: 0, resuelto: 0, cerrado: 0 };
    porEstado.forEach((item) => {
        if (conteos[item._id] !== undefined) conteos[item._id] = item.total;
        conteos.todos += item.total;
    });

    return { tickets, conteos, filtro, esStaff: staff };
}

async function getTicket(id, usuario) {
    if (!id || !/^[a-f0-9]{24}$/i.test(String(id))) return null;

    const ticket = await TicketsSoporteModel.findById(id).lean();
    if (!ticket) return null;

    const esPropietario = Number(ticket.usuario && ticket.usuario.id_usuario) === Number(usuario._id);
    const staff = esStaff(usuario);

    if (!esPropietario && !staff) return null;

    const consultaMensajes = { ticket_id: ticket._id };
    if (!staff) consultaMensajes.es_interno = { $ne: true };

    const mensajes = await MensajesTicketModel.find(consultaMensajes).sort({ creado_en: 1 }).lean();

    return {
        ticket,
        mensajes,
        esPropietario,
        esStaff: staff
    };
}

async function getResenas({ productoId, calificacion, pagina = 1, limite = 8 }) {
    const filtro = { estado: "aprobada" };
    if (productoId) filtro["producto.id_producto"] = Number(productoId);
    if (calificacion) filtro.calificacion = Number(calificacion);

    const [total, resenas, productos, conteosProductos, resumen] = await Promise.all([
        ResenasModel.countDocuments(filtro),
        ResenasModel.find(filtro)
            .sort({ fecha_resena: -1, _id: -1 })
            .skip((pagina - 1) * limite)
            .limit(limite)
            .lean(),
        ProductosModel.find({ activo: { $ne: false } }).select("_id nombre").sort({ nombre: 1 }).lean(),
        ResenasModel.aggregate([{ $group: { _id: "$producto.id_producto", total: { $sum: 1 } } }]),
        ResenasModel.aggregate([
            { $match: { estado: "aprobada" } },
            { $group: { _id: null, total: { $sum: 1 }, promedio: { $avg: "$calificacion" } } }
        ])
    ]);

    const mapaConteos = new Map(conteosProductos.map((item) => [Number(item._id), item.total]));
    productos.forEach((producto) => {
        producto.resenas_count = mapaConteos.get(Number(producto._id)) || 0;
    });

    return {
        resenas,
        productos,
        total,
        pagina,
        totalPaginas: Math.max(1, Math.ceil(total / limite)),
        promedio: resumen.length ? Number(resumen[0].promedio.toFixed(1)) : 0,
        totalGeneral: resumen.length ? resumen[0].total : 0,
        productoId: productoId ? Number(productoId) : null,
        calificacion: calificacion ? Number(calificacion) : null
    };
}

async function getPerfil(usuarioId, visitanteId) {
    const id = Number(usuarioId);
    if (!Number.isInteger(id)) return null;

    const usuario = await UsuariosModel.findById(id).lean();
    if (!usuario) return null;

    const [
        publicaciones,
        resenas,
        membresias,
        reaccionesDadas,
        reaccionesRecibidas,
        totalPublicaciones,
        totalResenas,
        pedidos,
        compras
    ] = await Promise.all([
        PublicacionesModel.find({ "autor.id_usuario": id }).sort({ creado_en: -1 }).limit(12).lean(),
        ResenasModel.find({ "usuario.id_usuario": id }).sort({ fecha_resena: -1 }).limit(12).lean(),
        MiembrosGrupoModel.find({ id_usuario: id, estado: { $ne: "inactivo" } }).lean(),
        ReaccionesModel.countDocuments({ "usuario.id_usuario": id }),
        PublicacionesModel.aggregate([
            { $match: { "autor.id_usuario": id } },
            { $group: { _id: null, total: { $sum: "$metricas.reacciones" } } }
        ]),
        PublicacionesModel.countDocuments({ "autor.id_usuario": id }),
        ResenasModel.countDocuments({ "usuario.id_usuario": id }),
        Number(visitanteId) === id
            ? PedidosModel.find({ "usuario.id_usuario": id })
                  .sort({ fecha_pedido: -1, _id: -1 })
                  .limit(6)
                  .lean()
            : [],
        Number(visitanteId) === id
            ? PedidosModel.aggregate([
                  { $match: { "usuario.id_usuario": id, estado_pedido: { $ne: "CANCELADO" } } },
                  { $group: { _id: null, total: { $sum: "$total" }, pedidos: { $sum: 1 } } }
              ])
            : []
    ]);

    const idsGrupos = membresias.map((membresia) => membresia.id_grupo);
    const grupos = idsGrupos.length
        ? await GruposModel.find({ _id: { $in: idsGrupos } }).select("_id nombre slug imagen").lean()
        : [];

    await adjuntarResenas(publicaciones);
    const miReaccion = await reaccionesPropias(publicaciones, visitanteId);

    return {
        usuario,
        publicaciones,
        miReaccion,
        resenas,
        grupos,
        pedidos,
        estadisticas: {
            publicaciones: totalPublicaciones,
            resenas: totalResenas,
            grupos: grupos.length,
            reaccionesDadas,
            reaccionesRecibidas: reaccionesRecibidas.length ? reaccionesRecibidas[0].total : 0,
            pedidos: compras.length ? compras[0].pedidos : 0,
            compras: compras.length ? Number(compras[0].total.toString()) : 0
        }
    };
}

async function getSidebar(usuarioId) {
    const [membresias, ticketsAbiertos, pedidosAbiertos, etiquetas] = await Promise.all([
        MiembrosGrupoModel.find({ id_usuario: usuarioId, estado: { $ne: "inactivo" } }).lean(),
        TicketsSoporteModel.countDocuments({
            "usuario.id_usuario": Number(usuarioId),
            estado: { $in: ["abierto", "en_proceso"] }
        }),
        PedidosModel.countDocuments({
            "usuario.id_usuario": Number(usuarioId),
            estado_pedido: { $in: ["PAGADO", "EN_PREPARACION", "ENVIADO"] }
        }),
        PublicacionesModel.aggregate([
            { $unwind: "$etiquetas" },
            { $group: { _id: "$etiquetas", total: { $sum: 1 } } },
            { $sort: { total: -1, _id: 1 } },
            { $limit: 6 }
        ])
    ]);

    const idsGrupos = membresias.map((membresia) => membresia.id_grupo);
    const grupos = idsGrupos.length
        ? await GruposModel.find({ _id: { $in: idsGrupos } }).select("_id nombre slug").sort({ nombre: 1 }).lean()
        : [];

    return { grupos, ticketsAbiertos, pedidosAbiertos, etiquetas };
}

async function getAdminResumen() {
    const [
        usuarios,
        publicaciones,
        comentarios,
        reacciones,
        grupos,
        ticketsAbiertos,
        ticketsEnProceso,
        ultimosTickets,
        ultimasPublicaciones,
        ticketsPorEstado,
        pedidosTotales,
        pedidosActivos,
        ventas,
        ultimosPedidos,
        pedidosPorEstado,
        stockBajo
    ] = await Promise.all([
        UsuariosModel.countDocuments({ activo: { $ne: false } }),
        PublicacionesModel.countDocuments(),
        ComentariosModel.countDocuments(),
        ReaccionesModel.countDocuments(),
        GruposModel.countDocuments(),
        TicketsSoporteModel.countDocuments({ estado: "abierto" }),
        TicketsSoporteModel.countDocuments({ estado: "en_proceso" }),
        TicketsSoporteModel.find().sort({ actualizado_en: -1 }).limit(6).lean(),
        PublicacionesModel.find().sort({ creado_en: -1 }).limit(6).lean(),
        TicketsSoporteModel.aggregate([{ $group: { _id: "$estado", total: { $sum: 1 } } }]),
        PedidosModel.countDocuments(),
        PedidosModel.countDocuments({
            estado_pedido: { $in: ["PAGADO", "EN_PREPARACION", "ENVIADO"] }
        }),
        PedidosModel.aggregate([
            { $match: { estado_pedido: { $ne: "CANCELADO" } } },
            { $group: { _id: null, total: { $sum: "$total" } } }
        ]),
        PedidosModel.find().sort({ fecha_pedido: -1, _id: -1 }).limit(6).lean(),
        PedidosModel.aggregate([{ $group: { _id: "$estado_pedido", total: { $sum: 1 } } }]),
        ProductosModel.aggregate([
            { $unwind: "$variantes" },
            { $match: { "variantes.stock": { $lte: 5 } } },
            {
                $project: {
                    nombre: 1,
                    presentacion: "$variantes.presentacion",
                    sku: "$variantes.sku",
                    stock: "$variantes.stock"
                }
            },
            { $sort: { stock: 1 } },
            { $limit: 8 }
        ])
    ]);

    await adjuntarResenas(ultimasPublicaciones);

    return {
        metricas: {
            usuarios,
            publicaciones,
            comentarios,
            reacciones,
            grupos,
            ticketsAbiertos,
            ticketsEnProceso,
            pedidos: pedidosTotales,
            pedidosActivos,
            ventas: ventas.length ? Number(ventas[0].total.toString()) : 0
        },
        ultimosTickets,
        ultimasPublicaciones,
        ticketsPorEstado,
        ultimosPedidos,
        pedidosPorEstado,
        stockBajo
    };
}

module.exports = {
    POSTS_POR_PAGINA,
    adjuntarResenas,
    getFeed,
    getPostDetail,
    getProductos,
    getGrupos,
    getGrupo,
    getNotificaciones,
    resolverUrlsNotificaciones,
    getTickets,
    getTicket,
    getResenas,
    getPerfil,
    getSidebar,
    getAdminResumen
};
