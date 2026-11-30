// Importamos Librerias
const fs = require("fs");
const path = require("path");
const express = require("express");
const mongoose = require("mongoose");
const session = require("express-session");
const MongoStore = require("connect-mongo").MongoStore;

const connectDB = require("./database.js");
const apiRoutes = require("./routes/index.routes.js");
const authApiRoutes = require("./api/auth.routes.js");
const tiendaApiRoutes = require("./api/tienda.routes.js");
const adminApiRoutes = require("./api/admin.routes.js");
const { comunidad: comunidadApiRoutes, soporte: soporteApiRoutes, perfil: perfilApiRoutes } = require("./api/social.routes.js");
const webRoutes = require("./routes/web.routes.js");
const helpers = require("./web/helpers.js");
const { esAdmin, esStaff } = require("./web/auth.js");

const MONGO_URI = process.env.MONGO_URI || "mongodb://localhost:27019/gourmet_paradise_db";
const PORT = process.env.PORT || 3000;

// Generamos la app web
const app = express();

// Configuración de vistas y archivos estáticos
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.use(express.static(path.join(__dirname, "public")));

// Middlewares para leer JSON y formularios
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Sesiones persistidas en MongoDB (colección "sesiones")
app.use(
    session({
        secret: process.env.SESSION_SECRET || "gourmet-paradise-demo-secret",
        resave: false,
        saveUninitialized: false,
        store: MongoStore.create({
            mongoUrl: MONGO_URI,
            dbName: "gourmet_paradise_db",
            collectionName: "sesiones",
            ttl: 60 * 60 * 24 * 7
        }),
        cookie: {
            httpOnly: true,
            sameSite: "lax",
            maxAge: 1000 * 60 * 60 * 24 * 7
        }
    })
);

// Helpers disponibles en todas las plantillas EJS
app.locals.numero = helpers.numero;
app.locals.fmtFecha = helpers.fmtFecha;
app.locals.fmtFechaCorta = helpers.fmtFechaCorta;
app.locals.tiempo = helpers.tiempo;
app.locals.iniciales = helpers.iniciales;
app.locals.estrellas = helpers.estrellas;
app.locals.claseEstado = helpers.claseEstado;
app.locals.clasePrioridad = helpers.clasePrioridad;
app.locals.iconoNotificacion = helpers.iconoNotificacion;
app.locals.etiquetaEstado = helpers.etiquetaEstado;
app.locals.etiquetaCategoria = helpers.etiquetaCategoria;
app.locals.etiquetaEstadoPedido = helpers.etiquetaEstadoPedido;
app.locals.claseEstadoPedido = helpers.claseEstadoPedido;
app.locals.esAdmin = esAdmin;
app.locals.esStaff = esStaff;

app.get("/health", (req, res) => {
    res.json({
        status: "ok",
        db: mongoose.connection.readyState === 1 ? "connected" : "disconnected"
    });
});

// ---------------------------------------------------------------------------
// Frontend estático: HTML + CSS + JS por componente (sin plantillas)
// ---------------------------------------------------------------------------
const PUBLIC_DIR = path.join(__dirname, "public");

function enviarPagina(res, carpeta, archivo = carpeta) {
    const ruta = path.join(PUBLIC_DIR, "paginas", carpeta, `${archivo}.html`);
    if (!fs.existsSync(ruta)) {
        return res.status(404).sendFile(path.join(PUBLIC_DIR, "paginas", "error", "error.html"));
    }
    return res.sendFile(ruta);
}

app.get("/login", (req, res) => {
    if (req.session.user) {
        return res.redirect(esAdmin(req.session.user) ? "/admin" : "/catalogo");
    }
    // El frontend EJS usaba flash; aquí se convierte en query para el toast.
    const flash = helpers.tomarFlash(req);
    if (flash) {
        return res.redirect(`/login?error=${encodeURIComponent(flash.mensaje)}`);
    }
    return enviarPagina(res, "login");
});

// Páginas migradas a HTML + JS estático.
app.get("/catalogo", (req, res) => enviarPagina(res, "catalogo"));
app.get("/producto/:slug", (req, res) => enviarPagina(res, "producto"));
app.get("/carrito", (req, res) => enviarPagina(res, "carrito"));
app.get("/pedidos", (req, res) => enviarPagina(res, "pedidos"));
app.get("/pedido/:id", (req, res) => enviarPagina(res, "pedido"));
app.get("/admin", (req, res) => enviarPagina(res, "admin"));
app.get("/admin/pedidos", (req, res) => enviarPagina(res, "admin-pedidos"));

app.get("/comunidad", (req, res) => enviarPagina(res, "comunidad"));
app.get("/publicacion/nueva", (req, res) => enviarPagina(res, "publicacion-nueva"));
app.get("/publicacion/:id", (req, res) => enviarPagina(res, "publicacion"));
app.get("/grupos", (req, res) => enviarPagina(res, "grupos"));
app.get("/grupo/:slug", (req, res) => enviarPagina(res, "grupo"));
app.get("/notificaciones", (req, res) => enviarPagina(res, "notificaciones"));
app.get("/soporte/nuevo", (req, res) => enviarPagina(res, "soporte-nuevo"));
app.get("/soporte/:id", (req, res) => enviarPagina(res, "ticket"));
app.get("/soporte", (req, res) => enviarPagina(res, "soporte"));
app.get("/resenas", (req, res) => enviarPagina(res, "resenas"));
app.get("/perfil/:id", (req, res) => enviarPagina(res, "perfil"));
app.get("/perfil", (req, res) => enviarPagina(res, "perfil"));

// API JSON del nuevo frontend. Va antes del CRUD genérico para no chocar con el 404 de /api.
app.use("/api/auth", authApiRoutes);
app.use("/api/tienda", tiendaApiRoutes);
app.use("/api/admin", adminApiRoutes);
app.use("/api/comunidad", comunidadApiRoutes);
app.use("/api/soporte", soporteApiRoutes);
app.use("/api/perfil", perfilApiRoutes);

// Rutas de la API REST
app.use("/api", apiRoutes);

// Cualquier ruta /api no encontrada responde en JSON
app.use("/api", (req, res) => {
    res.status(404).json({ error: "Ruta no encontrada" });
});

// Rutas del frontend server-side
app.use(webRoutes);

// Página no encontrada
app.use((req, res) => {
    res.status(404).render("error", {
        title: "Página no encontrada",
        activo: "",
        codigo: 404,
        mensaje: "La página que buscas no existe.",
        detalle: req.originalUrl,
        user: res.locals.user || null,
        flash: res.locals.flash || null,
        noLeidas: res.locals.noLeidas || 0,
        currentUrl: req.originalUrl
    });
});

// Manejo de errores
app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);

    if (req.originalUrl.startsWith("/api")) {
        if (err.name === "CastError") {
            return res.status(400).json({ error: "ID invalido" });
        }
        if (err.code === 11000) {
            return res.status(409).json({ error: "Registro duplicado" });
        }
        if (err.name === "ValidationError") {
            return res.status(400).json({ error: err.message });
        }
        console.error(err);
        return res.status(500).json({ error: "Error interno del servidor" });
    }

    console.error(err);
    const estado = err.name === "CastError" ? 400 : 500;
    return res.status(estado).render("error", {
        title: "Error del servidor",
        activo: "",
        codigo: estado,
        mensaje:
            estado === 400
                ? "La dirección solicitada no es válida."
                : "Ocurrió un error inesperado. Intenta nuevamente.",
        detalle: "",
        user: res.locals.user || null,
        flash: res.locals.flash || null,
        noLeidas: res.locals.noLeidas || 0,
        currentUrl: req.originalUrl
    });
});

connectDB()
    .then(() => {
        app.listen(PORT, () => {
            console.log("Server running on port ", PORT);
        });
    })
    .catch((err) => {
        console.error("Error connecting to DB:", err);
        process.exit(1);
    });
