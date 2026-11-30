const { Router } = require("express");

const NotificacionesModel = require("../models/notificacionesModel.js");
const {
    esAdmin,
    esStaff,
    esCliente,
    puedeVerPedidos,
    puedeGestionarPedidos,
    iniciarSesion,
    cerrarSesion,
    requireAuth,
    requireAdmin,
    requireStaff,
    requireCliente,
    requirePedidos,
    requireGestionPedidos
} = require("../web/auth.js");
const {
    getFeed,
    getPostDetail,
    getProductos,
    getGrupos,
    getGrupo,
    getNotificaciones,
    getTickets,
    getTicket,
    getResenas,
    getPerfil,
    getSidebar,
    getAdminResumen
} = require("../web/queries.js");
const {
    getCatalogo,
    getProducto,
    getCarrito,
    getDirecciones,
    getMisPedidos,
    getPedido,
    getAdminPedidos
} = require("../web/shopQueries.js");
const {
    agregarAlCarrito,
    actualizarCarrito,
    vaciarCarrito,
    aplicarCupon,
    checkout,
    entregarPedido,
    reordenarPedido,
    cambiarEstadoPedido
} = require("../web/shopActions.js");
const {
    reaccionarPublicacion,
    reaccionarComentario,
    crearComentario,
    crearPublicacion,
    unirseGrupo,
    salirGrupo,
    marcarNotificacion,
    marcarTodasNotificaciones,
    crearTicket,
    responderTicket,
    cambiarEstadoTicket
} = require("../web/actions.js");
const { tomarFlash, paginaActual } = require("../web/helpers.js");

const router = Router();

router.use(async (req, res, next) => {
    res.locals.user = req.session.user || null;
    res.locals.currentUrl = req.originalUrl;
    res.locals.flash = tomarFlash(req);
    res.locals.noLeidas = 0;
    res.locals.activo = "";
    res.locals.carritoCount = Object.values(req.session.carrito || {}).reduce(
        (total, cantidad) => total + (Number.parseInt(cantidad, 10) || 0),
        0
    );
    res.locals.cupon = req.session.cupon || null;
    res.locals.puedeVerPedidos = puedeVerPedidos(req.session.user);
    res.locals.puedeGestionarPedidos = puedeGestionarPedidos(req.session.user);
    res.locals.esClienteUsuario = esCliente(req.session.user);

    if (req.session.user) {
        try {
            res.locals.noLeidas = await NotificacionesModel.countDocuments({
                usuario_id: Number(req.session.user._id),
                leida: false
            });
        } catch (error) {
            console.error("No se pudo contar las notificaciones:", error);
        }
    }

    next();
});

function renderError(res, estado, mensaje, detalle = "") {
    return res.status(estado).render("error", {
        title: `Error ${estado}`,
        activo: "",
        codigo: estado,
        mensaje,
        detalle
    });
}

router.get("/login", (req, res) => {
    if (req.session.user) {
        return res.redirect(esAdmin(req.session.user) ? "/admin" : "/catalogo");
    }
    return res.render("login", {
        title: "Iniciar sesión",
        activo: "login",
        tipo: req.query.tipo === "admin" ? "admin" : "cliente"
    });
});

router.post("/login", iniciarSesion);
router.post("/logout", cerrarSesion);

router.get("/", (req, res) => {
    if (!req.session.user) return res.redirect("/login");
    return res.redirect(esAdmin(req.session.user) ? "/admin" : "/catalogo");
});

router.get("/catalogo", requireAuth, async (req, res, next) => {
    try {
        const datos = await getCatalogo({
            q: String(req.query.q || "").trim(),
            categoria: String(req.query.categoria || "").trim(),
            orden: String(req.query.orden || "relevancia"),
            pagina: paginaActual(req)
        });

        return res.render("catalogo", {
            title: "Tienda",
            activo: "catalogo",
            ...datos
        });
    } catch (error) {
        return next(error);
    }
});

router.get("/producto/:slug", requireAuth, async (req, res, next) => {
    try {
        const datos = await getProducto(req.params.slug);
        if (!datos) {
            return renderError(res, 404, "El producto que buscas no existe.");
        }

        return res.render("producto", {
            title: datos.producto.nombre,
            activo: "catalogo",
            ...datos
        });
    } catch (error) {
        return next(error);
    }
});

router.post("/carrito/agregar", requireAuth, requireCliente, agregarAlCarrito);

router.get("/carrito", requireAuth, requireCliente, async (req, res, next) => {
    try {
        const [datos, direcciones] = await Promise.all([
            getCarrito(req.session.carrito || {}, req.session.cupon && req.session.cupon.codigo),
            getDirecciones(req.session.user._id)
        ]);

        return res.render("carrito", {
            title: "Carrito",
            activo: "carrito",
            ...datos,
            direcciones
        });
    } catch (error) {
        return next(error);
    }
});

router.post("/carrito/actualizar", requireAuth, requireCliente, actualizarCarrito);
router.post("/carrito/vaciar", requireAuth, requireCliente, vaciarCarrito);
router.post("/carrito/cupon", requireAuth, requireCliente, aplicarCupon);
router.post("/checkout", requireAuth, requireCliente, checkout);

router.get("/pedidos", requireAuth, async (req, res, next) => {
    try {
        const estados = ["todos", "PENDIENTE", "PAGADO", "EN_PREPARACION", "ENVIADO", "ENTREGADO", "CANCELADO"];
        const filtro = estados.includes(req.query.estado) ? req.query.estado : "todos";
        const datos = await getMisPedidos(req.session.user._id, filtro, paginaActual(req));

        return res.render("pedidos", {
            title: "Mis pedidos",
            activo: "pedidos",
            ...datos
        });
    } catch (error) {
        return next(error);
    }
});

router.get("/pedido/:id", requireAuth, async (req, res, next) => {
    try {
        const datos = await getPedido(req.params.id, req.session.user);
        if (!datos) {
            return renderError(res, 404, "El pedido no existe o no tienes acceso a él.");
        }

        return res.render("pedido", {
            title: `Pedido ${datos.pedido.numero_pedido}`,
            activo: "pedidos",
            nuevo: req.query.nuevo === "1",
            ...datos
        });
    } catch (error) {
        return next(error);
    }
});

router.post("/pedido/:id/entregar", requireAuth, entregarPedido);
router.post("/pedido/:id/reordenar", requireAuth, requireCliente, reordenarPedido);

router.get("/comunidad", requireAuth, async (req, res, next) => {
    try {
        const tabs = ["todo", "resenas", "grupos", "mios"];
        const tab = tabs.includes(req.query.tab) ? req.query.tab : "todo";
        const pagina = paginaActual(req);

        const [feed, sidebar] = await Promise.all([
            getFeed({ usuarioId: req.session.user._id, tab, pagina }),
            getSidebar(req.session.user._id)
        ]);

        return res.render("comunidad", {
            title: "Comunidad",
            activo: "comunidad",
            tab,
            ...feed,
            sidebar
        });
    } catch (error) {
        return next(error);
    }
});

router.get("/publicacion/nueva", requireAuth, async (req, res, next) => {
    try {
        const [productos, grupos] = await Promise.all([
            getProductos(),
            getGrupos(req.session.user._id)
        ]);
        const productoId = Number.parseInt(req.query.producto, 10);
        const productoSeleccionado = Number.isInteger(productoId) && productoId > 0 ? String(productoId) : "";

        return res.render("publicacion_nueva", {
            title: "Crear publicación",
            activo: "comunidad",
            productos,
            grupos,
            productoSeleccionado,
            tipoInicial:
                req.query.tipo === "resena" || productoSeleccionado ? "resena" : "publicacion",
            grupoSeleccionado: req.query.grupo || ""
        });
    } catch (error) {
        return next(error);
    }
});

router.post("/publicacion/nueva", requireAuth, crearPublicacion);

router.get("/publicacion/:id", requireAuth, async (req, res, next) => {
    try {
        const detalle = await getPostDetail(req.params.id, req.session.user._id);
        if (!detalle) {
            return renderError(res, 404, "La publicación que buscas no existe.");
        }

        return res.render("publicacion", {
            title: "Publicación",
            activo: "comunidad",
            ...detalle
        });
    } catch (error) {
        return next(error);
    }
});

router.post("/publicacion/:id/comentario", requireAuth, crearComentario);
router.post("/publicacion/:id/reaccion", requireAuth, reaccionarPublicacion);
router.post("/comentario/:id/reaccion", requireAuth, reaccionarComentario);

router.get("/grupos", requireAuth, async (req, res, next) => {
    try {
        const tab = req.query.tab === "mios" ? "mios" : "todos";
        const todos = await getGrupos(req.session.user._id);
        const grupos = tab === "mios" ? todos.filter((grupo) => grupo.esMiembro) : todos;

        return res.render("grupos", {
            title: "Grupos",
            activo: "grupos",
            tab,
            grupos,
            totalTodos: todos.length,
            totalMios: todos.filter((grupo) => grupo.esMiembro).length
        });
    } catch (error) {
        return next(error);
    }
});

router.get("/grupo/:slug", requireAuth, async (req, res, next) => {
    try {
        const detalle = await getGrupo(req.params.slug, req.session.user._id);
        if (!detalle) {
            return renderError(res, 404, "El grupo que buscas no existe.");
        }

        return res.render("grupo", {
            title: detalle.grupo.nombre,
            activo: "grupos",
            ...detalle
        });
    } catch (error) {
        return next(error);
    }
});

router.post("/grupo/:id/unirse", requireAuth, unirseGrupo);
router.post("/grupo/:id/salir", requireAuth, salirGrupo);

router.get("/notificaciones", requireAuth, async (req, res, next) => {
    try {
        const filtro = req.query.filtro === "no_leidas" ? "no_leidas" : "todas";
        const datos = await getNotificaciones(req.session.user._id, filtro);

        return res.render("notificaciones", {
            title: "Notificaciones",
            activo: "notificaciones",
            ...datos
        });
    } catch (error) {
        return next(error);
    }
});

router.post("/notificaciones/leer-todas", requireAuth, marcarTodasNotificaciones);
router.post("/notificaciones/:id/leer", requireAuth, marcarNotificacion);

router.get("/soporte", requireAuth, async (req, res, next) => {
    try {
        const estados = ["todos", "abierto", "en_proceso", "resuelto", "cerrado"];
        const filtro = estados.includes(req.query.estado) ? req.query.estado : "todos";
        const datos = await getTickets(req.session.user, filtro);

        return res.render("soporte", {
            title: "Soporte",
            activo: "soporte",
            ...datos
        });
    } catch (error) {
        return next(error);
    }
});

router.get("/soporte/nuevo", requireAuth, async (req, res, next) => {
    try {
        let pedidoAsociado = null;
        let asuntoInicial = "";
        const pedidoId = Number.parseInt(req.query.pedido, 10);

        if (Number.isInteger(pedidoId) && pedidoId > 0) {
            const datos = await getPedido(pedidoId, req.session.user);
            if (datos) {
                pedidoAsociado = datos.pedido;
                asuntoInicial = `Problema con el pedido ${datos.pedido.numero_pedido}`;
            }
        }

        return res.render("soporte_nuevo", {
            title: "Nuevo ticket",
            activo: "soporte",
            pedidoAsociado,
            asuntoInicial
        });
    } catch (error) {
        return next(error);
    }
});

router.post("/soporte/nuevo", requireAuth, crearTicket);

router.get("/soporte/:id", requireAuth, async (req, res, next) => {
    try {
        const datos = await getTicket(req.params.id, req.session.user);
        if (!datos) {
            return renderError(res, 404, "El ticket no existe o no tienes acceso a él.");
        }

        return res.render("ticket", {
            title: `Ticket ${datos.ticket.numero_ticket}`,
            activo: "soporte",
            ...datos
        });
    } catch (error) {
        return next(error);
    }
});

router.post("/soporte/:id/mensaje", requireAuth, responderTicket);
router.post("/soporte/:id/estado", requireAuth, requireStaff, cambiarEstadoTicket);

router.get("/resenas", requireAuth, async (req, res, next) => {
    try {
        const productoId = Number.parseInt(req.query.producto, 10);
        const calificacion = Number.parseInt(req.query.calificacion, 10);
        const pagina = paginaActual(req);

        const datos = await getResenas({
            productoId: Number.isInteger(productoId) && productoId > 0 ? productoId : null,
            calificacion:
                Number.isInteger(calificacion) && calificacion >= 1 && calificacion <= 5
                    ? calificacion
                    : null,
            pagina
        });

        return res.render("resenas", {
            title: "Reseñas",
            activo: "resenas",
            ...datos
        });
    } catch (error) {
        return next(error);
    }
});

router.get("/perfil", requireAuth, async (req, res, next) => {
    try {
        const datos = await getPerfil(req.session.user._id, req.session.user._id);
        if (!datos) return renderError(res, 404, "No se encontró tu perfil.");

        return res.render("perfil", {
            title: "Mi perfil",
            activo: "perfil",
            ...datos,
            esPropio: true
        });
    } catch (error) {
        return next(error);
    }
});

router.get("/perfil/:id", requireAuth, async (req, res, next) => {
    try {
        const id = Number.parseInt(req.params.id, 10);
        const datos = await getPerfil(id, req.session.user._id);
        if (!datos) {
            return renderError(res, 404, "El perfil que buscas no existe.");
        }

        return res.render("perfil", {
            title: `Perfil de ${datos.usuario.nombre}`,
            activo: "perfil",
            ...datos,
            esPropio: Number(id) === Number(req.session.user._id)
        });
    } catch (error) {
        return next(error);
    }
});

router.get("/admin", requireAdmin, async (req, res, next) => {
    try {
        const datos = await getAdminResumen();
        return res.render("admin", {
            title: "Panel administrativo",
            activo: "admin",
            ...datos
        });
    } catch (error) {
        return next(error);
    }
});

router.get("/admin/pedidos", requirePedidos, async (req, res, next) => {
    try {
        const estados = ["todos", "PENDIENTE", "PAGADO", "EN_PREPARACION", "ENVIADO", "ENTREGADO", "CANCELADO"];
        const filtro = estados.includes(req.query.estado) ? req.query.estado : "todos";
        const q = String(req.query.q || "").trim();
        const datos = await getAdminPedidos({
            estado: filtro,
            q,
            pagina: paginaActual(req)
        });

        return res.render("admin_pedidos", {
            title: "Pedidos",
            activo: "admin_pedidos",
            ...datos
        });
    } catch (error) {
        return next(error);
    }
});

router.post("/admin/pedido/:id/estado", requireGestionPedidos, cambiarEstadoPedido);

module.exports = router;
