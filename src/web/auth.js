const UsuariosModel = require("../models/usuariosModel.js");
const RolesModel = require("../models/rolesModel.js");
const { setFlash } = require("./helpers.js");
const { ErrorNegocio } = require("./errores.js");
const { verificarClave, CLAVE_DEMO } = require("./passwords.js");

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

// Autentica contra la base y devuelve el usuario normalizado para la sesión.
// Lanza ErrorNegocio con el status HTTP correcto si algo falla.
async function autenticar({ email, clave, tipo }) {
    const correo = String(email || "").trim().toLowerCase();
    const password = String(clave || "");
    const rol = tipo === "admin" ? "admin" : "cliente";

    if (!correo || !password) {
        throw new ErrorNegocio("Debes ingresar tu correo y la contraseña.", 400);
    }

    const usuario = await UsuariosModel.findOne({ email: correo }).lean();

    // La contraseña se valida antes que el tipo de cuenta para no revelar
    // qué correos existen ni cuáles son administradores.
    if (!usuario) {
        throw new ErrorNegocio("No existe una cuenta registrada con ese correo.", 401);
    }

    const claveCorrecta = await verificarClave(password, usuario.password_hash);
    if (!claveCorrecta) {
        throw new ErrorNegocio(
            `Contraseña incorrecta. La contraseña demo del proyecto es ${CLAVE_DEMO}.`,
            401
        );
    }

    if (usuario.activo === false || usuario.estado === "inactivo") {
        throw new ErrorNegocio("La cuenta está desactivada.", 403);
    }

    if (rol === "admin" && !esAdmin(usuario)) {
        throw new ErrorNegocio("Ese correo no pertenece a un usuario administrador.", 403);
    }
    if (rol === "cliente" && esAdmin(usuario)) {
        throw new ErrorNegocio("Ese correo es de administrador. Usa la pestaña Administrador.", 403);
    }

    // Los usuarios solo guardan { id_rol, nombre }; los permisos viven en "roles".
    if (usuario.rol && usuario.rol.id_rol !== undefined) {
        const rolCompleto = await RolesModel.findById(Number(usuario.rol.id_rol)).lean();
        usuario.rol = {
            ...usuario.rol,
            permisos: (rolCompleto && rolCompleto.permisos) || usuario.rol.permisos || []
        };
    }

    return normalizarUsuario(usuario);
}

function guardarSesion(req) {
    return new Promise((resolve, reject) => {
        req.session.save((error) => (error ? reject(error) : resolve()));
    });
}

function regenerarSesion(req) {
    return new Promise((resolve, reject) => {
        req.session.regenerate((error) => (error ? reject(error) : resolve()));
    });
}

function destruirSesion(req) {
    return new Promise((resolve) => {
        if (!req.session) return resolve();
        req.session.destroy(() => resolve());
    });
}

// Datos seguros para enviar al cliente: nunca incluye password_hash.
function usuarioPublico(usuario) {
    if (!usuario) return null;
    return {
        _id: usuario._id,
        nombre_completo: usuario.nombre_completo,
        nombre_usuario: usuario.nombre_usuario,
        email: usuario.email,
        avatar: usuario.avatar || null,
        rol: usuario.rol || { id_rol: 1, nombre: "Cliente", permisos: [] },
        es_admin: esAdmin(usuario),
        es_cliente: esCliente(usuario),
        puede_ver_pedidos: puedeVerPedidos(usuario),
        puede_gestionar_pedidos: puedeGestionarPedidos(usuario)
    };
}

// Inicio de sesión clásico (formulario POST + redirect) heredado del frontend EJS.
// El nuevo frontend usa POST /api/auth/login.
async function iniciarSesion(req, res) {
    try {
        const usuario = await autenticar({
            email: req.body.email,
            clave: req.body.clave,
            tipo: req.body.tipo
        });

        req.session.user = usuario;
        await guardarSesion(req);

        return res.redirect(esAdmin(usuario) ? "/admin" : "/catalogo");
    } catch (error) {
        if (!(error instanceof ErrorNegocio)) {
            console.error("Error al iniciar sesión:", error);
        }
        setFlash(req, "error", error.message || "No se pudo iniciar sesión. Intenta nuevamente.");
        return res.redirect(req.body.tipo === "admin" ? "/login?tipo=admin" : "/login");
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
    autenticar,
    guardarSesion,
    regenerarSesion,
    destruirSesion,
    usuarioPublico,
    iniciarSesion,
    cerrarSesion,
    requireAuth,
    requireAdmin,
    requireStaff,
    requireCliente,
    requirePedidos,
    requireGestionPedidos
};
