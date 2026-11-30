const mongoose = require("mongoose");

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
const { setFlash, urlSegura } = require("./helpers.js");
const { resolverUrlsNotificaciones } = require("./queries.js");

const TIPOS_REACCION = ["like", "love", "util"];
const ETIQUETAS_REACCION = { like: "Me gusta", love: "Me encanta", util: "Útil" };
const CATEGORIAS_TICKET = ["cuenta", "pedido", "pago", "producto", "otro"];
const PRIORIDADES_TICKET = ["baja", "media", "alta", "urgente"];
const ESTADOS_TICKET = ["abierto", "en_proceso", "resuelto", "cerrado"];

function esObjectIdValido(valor) {
    return mongoose.Types.ObjectId.isValid(String(valor || ""));
}

function limpiarTexto(valor, maximo = 3000) {
    return String(valor || "").trim().slice(0, maximo);
}

function parsearEtiquetas(valor) {
    return String(valor || "")
        .split(",")
        .map((etiqueta) => etiqueta.trim().replace(/^#/, "").toLowerCase())
        .filter(Boolean)
        .slice(0, 8);
}

async function crearNotificacion({ usuarioId, tipo, titulo, mensaje, coleccion, referenciaId }) {
    if (usuarioId === null || usuarioId === undefined) return;
    try {
        await NotificacionesModel.create({
            usuario_id: Number(usuarioId),
            tipo,
            titulo,
            mensaje,
            referencia: {
                coleccion,
                id: referenciaId
            },
            leida: false,
            creado_en: new Date()
        });
    } catch (error) {
        console.error("No se pudo crear la notificación:", error);
    }
}

async function sincronizarReaccionesPublicacion(publicacionId) {
    const total = await ReaccionesModel.countDocuments({
        objetivo_tipo: "publicacion",
        objetivo_id: publicacionId
    });
    await PublicacionesModel.updateOne({ _id: publicacionId }, { $set: { "metricas.reacciones": total } });
}

async function sincronizarReaccionesComentario(comentarioId) {
    const total = await ReaccionesModel.countDocuments({
        objetivo_tipo: "comentario",
        objetivo_id: comentarioId
    });
    await ComentariosModel.updateOne({ _id: comentarioId }, { $set: { reacciones_count: total } });
}

async function sincronizarComentariosPublicacion(publicacionId) {
    const total = await ComentariosModel.countDocuments({ publicacion_id: publicacionId });
    await PublicacionesModel.updateOne({ _id: publicacionId }, { $set: { "metricas.comentarios": total } });
}

async function sincronizarMiembrosGrupo(grupoId) {
    const total = await MiembrosGrupoModel.countDocuments({
        id_grupo: grupoId,
        estado: { $ne: "inactivo" }
    });
    await GruposModel.updateOne({ _id: grupoId }, { $set: { miembros_count: total } });
}

async function siguienteIdResena() {
    const ultima = await ResenasModel.findOne().sort({ _id: -1 }).select("_id").lean();
    return (ultima ? Number(ultima._id) : 0) + 1;
}

async function recalcularResumenProducto(productoId) {
    const id = Number(productoId);
    if (!Number.isInteger(id)) return;

    const resenas = await ResenasModel.find({
        "producto.id_producto": id,
        estado: "aprobada"
    })
        .select("calificacion")
        .lean();

    const distribucion = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let suma = 0;
    resenas.forEach((resena) => {
        const calificacion = Number(resena.calificacion) || 0;
        suma += calificacion;
        if (distribucion[calificacion] !== undefined) distribucion[calificacion] += 1;
    });

    await ProductosModel.updateOne(
        { _id: id },
        {
            $set: {
                resumen_resenas: {
                    promedio: resenas.length ? Number((suma / resenas.length).toFixed(2)) : 0,
                    total: resenas.length,
                    distribucion
                }
            }
        }
    );
}

async function toggleReaccion(req, res, objetivoTipo) {
    const usuario = req.session.user;
    const tipo = TIPOS_REACCION.includes(req.body.tipo) ? req.body.tipo : "like";
    const id = req.params.id;

    if (!esObjectIdValido(id)) {
        setFlash(req, "error", "El elemento ya no existe.");
        return res.redirect(urlSegura(req, "/comunidad"));
    }

    try {
        let objetivo = null;
        if (objetivoTipo === "publicacion") {
            objetivo = await PublicacionesModel.findById(id).lean();
        } else {
            objetivo = await ComentariosModel.findById(id).lean();
        }

        if (!objetivo) {
            setFlash(req, "error", "El elemento ya no existe.");
            return res.redirect(urlSegura(req, "/comunidad"));
        }

        const existente = await ReaccionesModel.findOne({
            objetivo_tipo: objetivoTipo,
            objetivo_id: objetivo._id,
            "usuario.id_usuario": usuario._id
        });

        if (existente) {
            if (existente.tipo === tipo) {
                await ReaccionesModel.deleteOne({ _id: existente._id });
            } else {
                await ReaccionesModel.updateOne({ _id: existente._id }, { $set: { tipo } });
            }
        } else {
            await ReaccionesModel.create({
                objetivo_tipo: objetivoTipo,
                objetivo_id: objetivo._id,
                usuario: {
                    id_usuario: usuario._id,
                    nombre: usuario.nombre_completo,
                    nombre_usuario: usuario.nombre_usuario,
                    avatar: usuario.avatar
                },
                tipo,
                creado_en: new Date()
            });

            const autorId =
                objetivoTipo === "publicacion"
                    ? objetivo.autor && objetivo.autor.id_usuario
                    : objetivo.autor && objetivo.autor.id_usuario;

            if (Number(autorId) !== Number(usuario._id)) {
                await crearNotificacion({
                    usuarioId: autorId,
                    tipo: "reaccion",
                    titulo: "Nueva reacción en tu contenido",
                    mensaje: `${usuario.nombre_completo} reaccionó con "${ETIQUETAS_REACCION[tipo]}" a tu ${
                        objetivoTipo === "publicacion" ? "publicación" : "comentario"
                    }.`,
                    coleccion: objetivoTipo === "publicacion" ? "publicaciones" : "comentarios",
                    referenciaId: objetivo._id
                });
            }
        }

        if (objetivoTipo === "publicacion") {
            await sincronizarReaccionesPublicacion(objetivo._id);
        } else {
            await sincronizarReaccionesComentario(objetivo._id);
        }

        return res.redirect(urlSegura(req, "/comunidad"));
    } catch (error) {
        console.error("Error al reaccionar:", error);
        setFlash(req, "error", "No se pudo registrar la reacción.");
        return res.redirect(urlSegura(req, "/comunidad"));
    }
}

async function reaccionarPublicacion(req, res) {
    return toggleReaccion(req, res, "publicacion");
}

async function reaccionarComentario(req, res) {
    return toggleReaccion(req, res, "comentario");
}

async function crearComentario(req, res) {
    const usuario = req.session.user;
    const publicacionId = req.params.id;
    const contenido = limpiarTexto(req.body.contenido, 2000);

    if (!esObjectIdValido(publicacionId)) {
        setFlash(req, "error", "La publicación ya no existe.");
        return res.redirect("/comunidad");
    }
    if (!contenido) {
        setFlash(req, "error", "El comentario no puede estar vacío.");
        return res.redirect(`/publicacion/${publicacionId}#comentarios`);
    }

    try {
        const publicacion = await PublicacionesModel.findById(publicacionId).lean();
        if (!publicacion) {
            setFlash(req, "error", "La publicación ya no existe.");
            return res.redirect("/comunidad");
        }

        const ahora = new Date();
        await ComentariosModel.create({
            publicacion_id: publicacion._id,
            autor: {
                id_usuario: usuario._id,
                nombre: usuario.nombre_completo,
                nombre_usuario: usuario.nombre_usuario,
                avatar: usuario.avatar
            },
            contenido,
            estado: "activo",
            reacciones_count: 0,
            creado_en: ahora,
            actualizado_en: ahora
        });

        await sincronizarComentariosPublicacion(publicacion._id);

        if (Number(publicacion.autor && publicacion.autor.id_usuario) !== Number(usuario._id)) {
            await crearNotificacion({
                usuarioId: publicacion.autor && publicacion.autor.id_usuario,
                tipo: "comentario",
                titulo: "Nuevo comentario en tu publicación",
                mensaje: `${usuario.nombre_completo} comentó tu publicación.`,
                coleccion: "publicaciones",
                referenciaId: publicacion._id
            });
        }

        setFlash(req, "exito", "Comentario publicado.");
        return res.redirect(`/publicacion/${publicacion._id}#comentarios`);
    } catch (error) {
        console.error("Error al comentar:", error);
        setFlash(req, "error", "No se pudo publicar el comentario.");
        return res.redirect(`/publicacion/${publicacionId}#comentarios`);
    }
}

async function crearPublicacion(req, res) {
    const usuario = req.session.user;
    const tipo = req.body.tipo === "resena" ? "resena" : "publicacion";
    const contenido = limpiarTexto(req.body.contenido, 3000);
    const etiquetas = parsearEtiquetas(req.body.etiquetas);
    const grupoId = req.body.grupo_id;
    const productoId = req.body.producto_id;
    const calificacion = Number(req.body.calificacion);

    if (!contenido) {
        setFlash(req, "error", "Debes escribir el contenido de la publicación.");
        return res.redirect(`/publicacion/nueva?tipo=${tipo}`);
    }

    try {
        let producto = null;
        let grupo = null;

        if (productoId) {
            const idProducto = Number(productoId);
            if (!Number.isInteger(idProducto) || idProducto <= 0) {
                setFlash(req, "error", "El producto seleccionado no es válido.");
                return res.redirect(`/publicacion/nueva?tipo=${tipo}`);
            }
            producto = await ProductosModel.findById(idProducto).lean();
        }
        if (grupoId && esObjectIdValido(grupoId)) {
            grupo = await GruposModel.findById(grupoId).lean();
        }

        if (tipo === "resena") {
            if (!producto) {
                setFlash(req, "error", "Selecciona un producto para publicar la reseña.");
                return res.redirect("/publicacion/nueva?tipo=resena");
            }
            if (!Number.isInteger(calificacion) || calificacion < 1 || calificacion > 5) {
                setFlash(req, "error", "La calificación debe estar entre 1 y 5 estrellas.");
                return res.redirect("/publicacion/nueva?tipo=resena");
            }
        }

        let resenaCreada = null;

        if (tipo === "resena") {
            const compraVerificada = await PedidosModel.exists({
                "usuario.id_usuario": Number(usuario._id),
                estado_pedido: "ENTREGADO",
                "items.id_producto": Number(producto._id)
            });

            const ahora = new Date();
            resenaCreada = await ResenasModel.create({
                _id: await siguienteIdResena(),
                producto: {
                    id_producto: producto._id,
                    nombre: producto.nombre,
                    slug: producto.slug
                },
                usuario: {
                    id_usuario: usuario._id,
                    nombre: usuario.nombre_completo
                },
                calificacion,
                comentario: contenido,
                fecha_resena: ahora,
                id_publicacion: null,
                imagenes: [],
                compra_verificada: Boolean(compraVerificada),
                estado: "aprobada",
                respuesta_vendedor: null,
                actualizado_en: ahora
            });
        }

        const ahora = new Date();
        let publicacion;
        try {
            publicacion = await PublicacionesModel.create({
                autor: {
                    id_usuario: usuario._id,
                    nombre: usuario.nombre_completo,
                    nombre_usuario: usuario.nombre_usuario,
                    avatar: usuario.avatar
                },
                tipo,
                contenido,
                medios: [],
                producto: producto
                    ? {
                          id_producto: producto._id,
                          nombre: producto.nombre,
                          slug: producto.slug
                      }
                    : null,
                grupo: grupo
                    ? {
                          _id: grupo._id,
                          nombre: grupo.nombre,
                          slug: grupo.slug
                      }
                    : null,
                resena_id: resenaCreada ? resenaCreada._id : null,
                etiquetas,
                visibilidad: "publica",
                estado: "activa",
                metricas: { reacciones: 0, comentarios: 0 },
                creado_en: ahora,
                actualizado_en: ahora
            });
        } catch (error) {
            if (resenaCreada) await ResenasModel.deleteOne({ _id: resenaCreada._id });
            throw error;
        }

        if (resenaCreada) {
            await ResenasModel.updateOne(
                { _id: resenaCreada._id },
                { $set: { id_publicacion: publicacion._id } }
            );
            await recalcularResumenProducto(producto._id);
        }

        await UsuariosModel.updateOne(
            { _id: usuario._id },
            { $inc: { publicaciones_count: 1 }, $set: { ultima_actividad: ahora } }
        );

        if (grupo) {
            await GruposModel.updateOne({ _id: grupo._id }, { $inc: { publicaciones_count: 1 } });
        }

        setFlash(req, "exito", tipo === "resena" ? "Reseña publicada." : "Publicación creada.");
        return res.redirect(`/publicacion/${publicacion._id}`);
    } catch (error) {
        console.error("Error al crear publicación:", error);
        setFlash(req, "error", "No se pudo crear la publicación.");
        return res.redirect(`/publicacion/nueva?tipo=${tipo}`);
    }
}

async function unirseGrupo(req, res) {
    const usuario = req.session.user;
    const grupoId = req.params.id;

    if (!esObjectIdValido(grupoId)) {
        setFlash(req, "error", "El grupo ya no existe.");
        return res.redirect("/grupos");
    }

    try {
        const grupo = await GruposModel.findById(grupoId).lean();
        if (!grupo) {
            setFlash(req, "error", "El grupo ya no existe.");
            return res.redirect("/grupos");
        }

        const existente = await MiembrosGrupoModel.findOne({
            id_grupo: grupo._id,
            id_usuario: Number(usuario._id)
        });

        if (existente) {
            await MiembrosGrupoModel.updateOne(
                { _id: existente._id },
                { $set: { estado: "activo", rol: existente.rol || "miembro" } }
            );
            setFlash(req, "exito", `Ya eras miembro de ${grupo.nombre}.`);
        } else {
            await MiembrosGrupoModel.create({
                id_grupo: grupo._id,
                id_usuario: Number(usuario._id),
                rol: "miembro",
                estado: "activo",
                unido_en: new Date()
            });

            if (Number(grupo.propietario_id) !== Number(usuario._id)) {
                await crearNotificacion({
                    usuarioId: grupo.propietario_id,
                    tipo: "grupo",
                    titulo: "Nuevo miembro en tu grupo",
                    mensaje: `${usuario.nombre_completo} se unió al grupo ${grupo.nombre}.`,
                    coleccion: "grupos",
                    referenciaId: grupo._id
                });
            }

            setFlash(req, "exito", `Te uniste al grupo ${grupo.nombre}.`);
        }

        await sincronizarMiembrosGrupo(grupo._id);
        return res.redirect(urlSegura(req, `/grupo/${grupo.slug}`));
    } catch (error) {
        console.error("Error al unirse al grupo:", error);
        setFlash(req, "error", "No se pudo completar la membresía.");
        return res.redirect(urlSegura(req, "/grupos"));
    }
}

async function salirGrupo(req, res) {
    const usuario = req.session.user;
    const grupoId = req.params.id;

    if (!esObjectIdValido(grupoId)) {
        setFlash(req, "error", "El grupo ya no existe.");
        return res.redirect("/grupos");
    }

    try {
        const grupo = await GruposModel.findById(grupoId).lean();
        if (!grupo) {
            setFlash(req, "error", "El grupo ya no existe.");
            return res.redirect("/grupos");
        }

        await MiembrosGrupoModel.deleteOne({
            id_grupo: grupo._id,
            id_usuario: Number(usuario._id)
        });
        await sincronizarMiembrosGrupo(grupo._id);

        setFlash(req, "exito", `Saliste del grupo ${grupo.nombre}.`);
        return res.redirect(urlSegura(req, "/grupos"));
    } catch (error) {
        console.error("Error al salir del grupo:", error);
        setFlash(req, "error", "No se pudo salir del grupo.");
        return res.redirect(urlSegura(req, "/grupos"));
    }
}

async function marcarNotificacion(req, res) {
    const usuario = req.session.user;
    const id = req.params.id;

    if (!esObjectIdValido(id)) {
        return res.redirect("/notificaciones");
    }

    try {
        const notificacion = await NotificacionesModel.findOneAndUpdate(
            { _id: id, usuario_id: Number(usuario._id) },
            { $set: { leida: true } },
            { returnDocument: "after" }
        ).lean();

        if (!notificacion) {
            setFlash(req, "error", "La notificación no existe.");
            return res.redirect("/notificaciones");
        }

        const [conUrl] = await resolverUrlsNotificaciones([notificacion]);
        return res.redirect(conUrl.url || "/notificaciones");
    } catch (error) {
        console.error("Error al marcar notificación:", error);
        return res.redirect("/notificaciones");
    }
}

async function marcarTodasNotificaciones(req, res) {
    const usuario = req.session.user;
    try {
        await NotificacionesModel.updateMany(
            { usuario_id: Number(usuario._id), leida: false },
            { $set: { leida: true } }
        );
        setFlash(req, "exito", "Todas las notificaciones fueron marcadas como leídas.");
    } catch (error) {
        console.error("Error al marcar notificaciones:", error);
        setFlash(req, "error", "No se pudieron actualizar las notificaciones.");
    }
    return res.redirect("/notificaciones");
}

async function siguienteNumeroTicket() {
    const anio = new Date().getFullYear();
    const prefijo = `TK-${anio}-`;
    const ultimo = await TicketsSoporteModel.findOne({ numero_ticket: { $regex: `^${prefijo}` } })
        .sort({ numero_ticket: -1 })
        .select("numero_ticket")
        .lean();

    let consecutivo = 1;
    if (ultimo) {
        const partes = String(ultimo.numero_ticket).split("-");
        consecutivo = (Number.parseInt(partes[2], 10) || 0) + 1;
    }
    return `${prefijo}${String(consecutivo).padStart(6, "0")}`;
}

async function crearTicket(req, res) {
    const usuario = req.session.user;
    const asunto = limpiarTexto(req.body.asunto, 120);
    const mensaje = limpiarTexto(req.body.mensaje, 3000);
    const categoria = CATEGORIAS_TICKET.includes(req.body.categoria) ? req.body.categoria : "otro";
    const prioridad = PRIORIDADES_TICKET.includes(req.body.prioridad) ? req.body.prioridad : "media";

    if (asunto.length < 5) {
        setFlash(req, "error", "El asunto debe tener al menos 5 caracteres.");
        return res.redirect("/soporte/nuevo");
    }
    if (!mensaje) {
        setFlash(req, "error", "Describe el problema en el mensaje inicial.");
        return res.redirect("/soporte/nuevo");
    }

    try {
        let pedidoAsociado = null;
        const pedidoId = Number.parseInt(req.body.pedido_id, 10);
        if (Number.isInteger(pedidoId) && pedidoId > 0) {
            const pedido = await PedidosModel.findById(pedidoId).lean();
            if (pedido && Number(pedido.usuario && pedido.usuario.id_usuario) === Number(usuario._id)) {
                pedidoAsociado = {
                    id_pedido: Number(pedido._id),
                    numero_pedido: pedido.numero_pedido
                };
            }
        }

        const ahora = new Date();
        const ticket = await TicketsSoporteModel.create({
            numero_ticket: await siguienteNumeroTicket(),
            usuario: {
                id_usuario: Number(usuario._id),
                nombre: usuario.nombre_completo,
                email: usuario.email
            },
            pedido: pedidoAsociado,
            asunto,
            categoria,
            prioridad,
            estado: "abierto",
            asignado_a: null,
            mensajes_count: 1,
            ultimo_mensaje_en: ahora,
            creado_en: ahora,
            actualizado_en: ahora,
            cerrado_en: null
        });

        await MensajesTicketModel.create({
            ticket_id: ticket._id,
            autor: {
                id_usuario: Number(usuario._id),
                nombre: usuario.nombre_completo,
                rol: esStaff(usuario) ? "agente" : "cliente"
            },
            mensaje,
            es_interno: false,
            creado_en: ahora
        });

        setFlash(req, "exito", `Ticket ${ticket.numero_ticket} creado correctamente.`);
        return res.redirect(`/soporte/${ticket._id}`);
    } catch (error) {
        console.error("Error al crear ticket:", error);
        setFlash(req, "error", "No se pudo crear el ticket.");
        return res.redirect("/soporte/nuevo");
    }
}

async function responderTicket(req, res) {
    const usuario = req.session.user;
    const id = req.params.id;
    const mensaje = limpiarTexto(req.body.mensaje, 3000);
    const staff = esStaff(usuario);

    if (!esObjectIdValido(id)) {
        setFlash(req, "error", "El ticket no existe.");
        return res.redirect("/soporte");
    }
    if (!mensaje) {
        setFlash(req, "error", "La respuesta no puede estar vacía.");
        return res.redirect(`/soporte/${id}`);
    }

    try {
        const ticket = await TicketsSoporteModel.findById(id).lean();
        if (!ticket) {
            setFlash(req, "error", "El ticket no existe.");
            return res.redirect("/soporte");
        }

        const esPropietario = Number(ticket.usuario && ticket.usuario.id_usuario) === Number(usuario._id);
        if (!esPropietario && !staff) {
            setFlash(req, "error", "No tienes acceso a este ticket.");
            return res.redirect("/soporte");
        }

        const ahora = new Date();
        const esInterno = staff && req.body.es_interno === "on";

        await MensajesTicketModel.create({
            ticket_id: ticket._id,
            autor: {
                id_usuario: Number(usuario._id),
                nombre: usuario.nombre_completo,
                rol: staff ? "agente" : "cliente"
            },
            mensaje,
            es_interno: esInterno,
            creado_en: ahora
        });

        const cambios = {
            $inc: { mensajes_count: 1 },
            $set: { ultimo_mensaje_en: ahora, actualizado_en: ahora }
        };

        if (!staff && ["cerrado", "resuelto"].includes(ticket.estado)) {
            cambios.$set.estado = "abierto";
            cambios.$set.cerrado_en = null;
        }

        await TicketsSoporteModel.updateOne({ _id: ticket._id }, cambios);

        if (staff && !esInterno && !esPropietario) {
            await crearNotificacion({
                usuarioId: ticket.usuario && ticket.usuario.id_usuario,
                tipo: "soporte",
                titulo: "Respuesta a tu ticket",
                mensaje: `El equipo de soporte respondió tu ticket ${ticket.numero_ticket}.`,
                coleccion: "tickets_soporte",
                referenciaId: ticket._id
            });
        }

        setFlash(req, "exito", "Respuesta enviada.");
        return res.redirect(`/soporte/${ticket._id}#hilo`);
    } catch (error) {
        console.error("Error al responder ticket:", error);
        setFlash(req, "error", "No se pudo enviar la respuesta.");
        return res.redirect(`/soporte/${id}`);
    }
}

async function cambiarEstadoTicket(req, res) {
    const usuario = req.session.user;
    const id = req.params.id;
    const estado = ESTADOS_TICKET.includes(req.body.estado) ? req.body.estado : null;

    if (!estado) {
        setFlash(req, "error", "Estado no válido.");
        return res.redirect(`/soporte/${id}`);
    }
    if (!esStaff(usuario)) {
        setFlash(req, "error", "No tienes permisos para cambiar el estado.");
        return res.redirect(`/soporte/${id}`);
    }

    try {
        const ticket = await TicketsSoporteModel.findById(id).lean();
        if (!ticket) {
            setFlash(req, "error", "El ticket no existe.");
            return res.redirect("/soporte");
        }

        const ahora = new Date();
        await TicketsSoporteModel.updateOne(
            { _id: ticket._id },
            {
                $set: {
                    estado,
                    cerrado_en: estado === "cerrado" ? ahora : null,
                    actualizado_en: ahora
                }
            }
        );

        if (Number(ticket.usuario && ticket.usuario.id_usuario) !== Number(usuario._id)) {
            await crearNotificacion({
                usuarioId: ticket.usuario && ticket.usuario.id_usuario,
                tipo: "soporte",
                titulo: "Actualización de tu ticket",
                mensaje: `Tu ticket ${ticket.numero_ticket} cambió al estado "${estado}".`,
                coleccion: "tickets_soporte",
                referenciaId: ticket._id
            });
        }

        setFlash(req, "exito", "Estado del ticket actualizado.");
        return res.redirect(`/soporte/${ticket._id}`);
    } catch (error) {
        console.error("Error al cambiar estado:", error);
        setFlash(req, "error", "No se pudo actualizar el estado.");
        return res.redirect(`/soporte/${id}`);
    }
}

module.exports = {
    crearNotificacion,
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
};
