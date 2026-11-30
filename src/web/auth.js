const UsuariosModel = require("../models/usuariosModel.js");
const RolesModel = require("../models/rolesModel.js");
const { setFlash } = require("./helpers.js");

// Contraseña única de demostración para todos los usuarios del proyecto.
const CLAVE_DEMO = process.env.CLAVE_DEMO || "123456";

function esAdmin(usuario) {
    if (!usuario || !usuario.rol) return false;
    return Number(usuario.rol.id_rol) === 2 || usuario.rol.nombre === "Administrador";
}

function esStaff(usuario) {
    if (!usuario) return false;
    if (esAdmin(usuario)) return true;
    const permisos = (usuario.rol && usuario.rol.permisos) || [];
    return permisos.some((permiso) =>
        ["tickets.ver", "tickets.responder", "resenas.moderar", "publicaciones.moderar"].includes(permiso)
    );
}

function tienePermiso(usuario, permiso) {
    if (!usuario) return false;
    if (esAdmin(usuario)) return true;
    const permisos = (usuario.rol && usuario.rol.permisos) || [];
    return permisos.includes("*") || permisos.includes(permiso);
}

function puedeVerPedidos(usuario) {
    return tienePermiso(usuario, "pedidos.ver");
}

function puedeGestionarPedidos(usuario) {
    return tienePermiso(usuario, "pedidos.actualizar_estado");
}

function esCliente(usuario) {
    return Boolean(usuario) && !esAdmin(usuario);
}

function normalizarUsuario(usuario) {
    return {
        _id: usuario._id,
        nombre: usuario.nombre || "",
        apellido: usuario.apellido || "",
        nombre_completo: `${usuario.nombre || ""} ${usuario.apellido || ""}`.trim(),
        nombre_usuario: usuario.nombre_usuario || "",
        email: usuario.email || "",
        avatar: usuario.avatar || null,
        biografia: usuario.biografia || "",
        sitio_web: usuario.sitio_web || null,
        rol: usuario.rol || { id_rol: 1, nombre: "Cliente", permisos: [] }
    };
}

async function iniciarSesion(req, res) {
    const correo = String(req.body.email || "").trim().toLowerCase();
    const clave = String(req.body.clave || "");
    const tipo = req.body.tipo === "admin" ? "admin" : "cliente";

    if (!correo || !clave) {
        setFlash(req, "error", "Debes ingresar tu correo y la contraseña demo.");
        return res.redirect("/login");
    }

    if (clave !== CLAVE_DEMO) {
        setFlash(req, "error", "Contraseña incorrecta. La contraseña demo del proyecto es 123456.");
        return res.redirect("/login");
    }

    try {
        const usuario = await UsuariosModel.findOne({ email: correo }).lean();

        if (!usuario) {
            setFlash(req, "error", "No existe una cuenta registrada con ese correo.");
            return res.redirect("/login");
        }
        if (usuario.activo === false || usuario.estado === "inactivo") {
            setFlash(req, "error", "La cuenta está desactivada.");
            return res.redirect("/login");
        }

        if (tipo === "admin" && !esAdmin(usuario)) {
            setFlash(req, "error", "Ese correo no pertenece a un usuario administrador.");
            return res.redirect("/login?tipo=admin");
        }
        if (tipo === "cliente" && esAdmin(usuario)) {
            setFlash(req, "error", "Ese correo es de administrador. Usa la pestaña Administrador.");
            return res.redirect("/login");
        }

        // Los usuarios solo guardan { id_rol, nombre }; los permisos viven en "roles".
        if (usuario.rol && usuario.rol.id_rol !== undefined) {
            const rolCompleto = await RolesModel.findById(Number(usuario.rol.id_rol)).lean();
            usuario.rol = {
                ...usuario.rol,
                permisos: (rolCompleto && rolCompleto.permisos) || usuario.rol.permisos || []
            };
        }

        req.session.user = normalizarUsuario(usuario);

        req.session.save((error) => {
            if (error) {
                console.error("No se pudo guardar la sesión:", error);
                return res.redirect("/login");
            }
            return res.redirect(esAdmin(usuario) ? "/admin" : "/catalogo");
        });
    } catch (error) {
        console.error("Error al iniciar sesión:", error);
        setFlash(req, "error", "No se pudo iniciar sesión. Intenta nuevamente.");
        return res.redirect("/login");
    }
}

function cerrarSesion(req, res) {
    req.session.destroy(() => {
        res.clearCookie("connect.sid");
        res.redirect("/login");
    });
}

function requireAuth(req, res, next) {
    if (!req.session.user) {
        setFlash(req, "error", "Inicia sesión para acceder a la comunidad.");
        return res.redirect("/login");
    }
    return next();
}

function requireAdmin(req, res, next) {
    if (!req.session.user) {
        setFlash(req, "error", "Inicia sesión para acceder al panel.");
        return res.redirect("/login");
    }
    if (!esAdmin(req.session.user)) {
        setFlash(req, "error", "No cuentas con permisos de administrador.");
        return res.redirect("/comunidad");
    }
    return next();
}

function requireStaff(req, res, next) {
    if (!req.session.user) {
        setFlash(req, "error", "Inicia sesión para acceder al soporte.");
        return res.redirect("/login");
    }
    if (!esStaff(req.session.user)) {
        setFlash(req, "error", "No cuentas con permisos de soporte.");
        return res.redirect("/comunidad");
    }
    return next();
}

function requireCliente(req, res, next) {
    if (!req.session.user) {
        setFlash(req, "error", "Inicia sesión para comprar.");
        return res.redirect("/login");
    }
    if (!esCliente(req.session.user)) {
        setFlash(req, "error", "Usa una cuenta de cliente para comprar.");
        return res.redirect("/catalogo");
    }
    return next();
}

function requirePedidos(req, res, next) {
    if (!req.session.user) {
        setFlash(req, "error", "Inicia sesión para ver los pedidos.");
        return res.redirect("/login");
    }
    if (!puedeVerPedidos(req.session.user)) {
        setFlash(req, "error", "No cuentas con permisos para ver los pedidos.");
        return res.redirect("/comunidad");
    }
    return next();
}

function requireGestionPedidos(req, res, next) {
    if (!req.session.user) {
        setFlash(req, "error", "Inicia sesión para gestionar los pedidos.");
        return res.redirect("/login");
    }
    if (!puedeGestionarPedidos(req.session.user)) {
        setFlash(req, "error", "No cuentas con permisos para actualizar pedidos.");
        return res.redirect("/comunidad");
    }
    return next();
}

module.exports = {
    CLAVE_DEMO,
    esAdmin,
    esStaff,
    esCliente,
    tienePermiso,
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
};
