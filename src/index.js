// Servidor Express: API JSON + frontend estático (HTML, CSS y JS por componente).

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
const {
    comunidad: comunidadApiRoutes,
    soporte: soporteApiRoutes,
    perfil: perfilApiRoutes
} = require("./api/social.routes.js");
const {
    esAdmin,
    autenticar,
    guardarSesion,
    destruirSesion
} = require("./web/auth.js");

const MONGO_URI = process.env.MONGO_URI || "mongodb://localhost:27019/gourmet_paradise_db";
const PORT = process.env.PORT || 3000;

const app = express();

const PUBLIC_DIR = path.join(__dirname, "public");
const PAGINA_ERROR = path.join(PUBLIC_DIR, "paginas", "error", "error.html");

// Archivos estáticos: CSS, JS, componentes y páginas HTML.
app.use(express.static(PUBLIC_DIR));

// Middlewares para leer JSON y formularios.
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Sesiones persistidas en MongoDB (colección "sesiones").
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

app.get("/health", (req, res) => {
    res.json({
        status: "ok",
        db: mongoose.connection.readyState === 1 ? "connected" : "disconnected"
    });
});

// ---------------------------------------------------------------------------
// Páginas HTML estáticas
// ---------------------------------------------------------------------------

function enviarPagina(res, carpeta, archivo = carpeta) {
    const ruta = path.join(PUBLIC_DIR, "paginas", carpeta, `${archivo}.html`);
    if (!fs.existsSync(ruta)) {
        return res.status(404).sendFile(PAGINA_ERROR);
    }
    return res.sendFile(ruta);
}

app.get("/login", (req, res) => {
    if (req.session.user) {
        return res.redirect(esAdmin(req.session.user) ? "/admin" : "/catalogo");
    }
    return enviarPagina(res, "login");
});

// Respaldo sin JavaScript para el formulario de acceso.
app.post("/login", async (req, res) => {
    if (req.session.user) {
        return res.redirect(esAdmin(req.session.user) ? "/admin" : "/catalogo");
    }

    try {
        const usuario = await autenticar({
            email: req.body && req.body.email,
            clave: req.body && req.body.clave,
            tipo: req.body && req.body.tipo
        });

        req.session.user = usuario;
        await guardarSesion(req);
        return res.redirect(esAdmin(usuario) ? "/admin" : "/catalogo");
    } catch (error) {
        const mensaje = (error && error.message) || "No se pudo iniciar sesión.";
        return res.redirect(`/login?error=${encodeURIComponent(mensaje)}`);
    }
});

app.post("/logout", async (req, res) => {
    await destruirSesion(req);
    res.clearCookie("connect.sid");
    return res.redirect("/login");
});

app.get("/", (req, res) => res.sendFile(path.join(PUBLIC_DIR, "index.html")));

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

// ---------------------------------------------------------------------------
// API JSON
// ---------------------------------------------------------------------------

app.use("/api/auth", authApiRoutes);
app.use("/api/tienda", tiendaApiRoutes);
app.use("/api/admin", adminApiRoutes);
app.use("/api/comunidad", comunidadApiRoutes);
app.use("/api/soporte", soporteApiRoutes);
app.use("/api/perfil", perfilApiRoutes);

// CRUD genérico de colecciones.
app.use("/api", apiRoutes);

app.use("/api", (req, res) => {
    res.status(404).json({ error: "Ruta no encontrada" });
});

// Página no encontrada.
app.use((req, res) => {
    res.status(404).sendFile(PAGINA_ERROR);
});

// Manejo de errores.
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
    return res.status(estado).sendFile(PAGINA_ERROR);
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
