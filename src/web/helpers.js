// Utilidades compartidas por las vistas y los controladores web.

const FORMATO_FECHA = new Intl.DateTimeFormat("es-PE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
});

const FORMATO_FECHA_CORTA = new Intl.DateTimeFormat("es-PE", {
    day: "2-digit",
    month: "short",
    year: "numeric"
});

function numero(valor) {
    if (valor === null || valor === undefined || valor === "") return 0;
    if (typeof valor === "number") return valor;
    if (typeof valor === "string") return Number(valor) || 0;
    if (valor.$numberDecimal) return Number(valor.$numberDecimal) || 0;
    if (typeof valor.toString === "function") return Number(valor.toString()) || 0;
    return Number(valor) || 0;
}

function aFecha(valor) {
    if (!valor) return null;
    const fecha = valor instanceof Date ? valor : new Date(valor);
    return Number.isNaN(fecha.getTime()) ? null : fecha;
}

function fmtFecha(valor) {
    const fecha = aFecha(valor);
    return fecha ? FORMATO_FECHA.format(fecha) : "";
}

function fmtFechaCorta(valor) {
    const fecha = aFecha(valor);
    return fecha ? FORMATO_FECHA_CORTA.format(fecha) : "";
}

function tiempo(valor) {
    const fecha = aFecha(valor);
    if (!fecha) return "";
    const diferencia = Date.now() - fecha.getTime();
    const minutos = Math.floor(diferencia / 60000);
    if (minutos < 1) return "ahora";
    if (minutos < 60) return `hace ${minutos} min`;
    const horas = Math.floor(minutos / 60);
    if (horas < 24) return `hace ${horas} h`;
    const dias = Math.floor(horas / 24);
    if (dias < 7) return `hace ${dias} d`;
    return fmtFechaCorta(fecha);
}

function iniciales(nombre) {
    const limpio = String(nombre || "").trim();
    if (!limpio) return "GP";
    const partes = limpio.split(/\s+/).filter(Boolean);
    if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
    return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}

function estrellas(calificacion) {
    const valor = Math.max(0, Math.min(5, Math.round(Number(calificacion) || 0)));
    return "★".repeat(valor) + "☆".repeat(5 - valor);
}

function setFlash(req, tipo, mensaje) {
    req.session.flash = { tipo, mensaje };
}

function tomarFlash(req) {
    const flash = req.session.flash || null;
    if (flash) delete req.session.flash;
    return flash;
}

function urlSegura(req, alternativa = "/comunidad") {
    const valor = (req.body && req.body.volver) || (req.query && req.query.volver);
    if (typeof valor === "string" && valor.startsWith("/") && !valor.startsWith("//")) {
        return valor;
    }
    return alternativa;
}

function paginaActual(req) {
    const numeroPagina = Number.parseInt(req.query.pagina, 10);
    return Number.isInteger(numeroPagina) && numeroPagina > 0 ? numeroPagina : 1;
}

function claseEstado(estado) {
    const valor = String(estado || "").toLowerCase();
    if (["abierto", "en_proceso", "resuelto", "cerrado"].includes(valor)) return `badge-${valor}`;
    return "badge-cerrado";
}

function clasePrioridad(prioridad) {
    const valor = String(prioridad || "").toLowerCase();
    if (["urgente", "alta", "media", "baja"].includes(valor)) return `prioridad-${valor}`;
    return "prioridad-baja";
}

function iconoNotificacion(tipo) {
    const iconos = {
        reaccion: "👍",
        comentario: "💬",
        grupo: "👥",
        soporte: "🎧",
        pedido: "📦"
    };
    return iconos[tipo] || "🔔";
}

function etiquetaEstadoPedido(estado) {
    const etiquetas = {
        PENDIENTE: "Pendiente",
        PAGADO: "Pagado",
        EN_PREPARACION: "En preparación",
        ENVIADO: "Enviado",
        ENTREGADO: "Entregado",
        CANCELADO: "Cancelado"
    };
    return etiquetas[estado] || estado || "Sin estado";
}

function claseEstadoPedido(estado) {
    const valor = String(estado || "").toLowerCase();
    return `estado-pedido estado-${valor}`;
}

function etiquetaEstado(estado) {
    const etiquetas = {
        abierto: "Abierto",
        en_proceso: "En proceso",
        resuelto: "Resuelto",
        cerrado: "Cerrado"
    };
    return etiquetas[estado] || estado || "Sin estado";
}

function etiquetaCategoria(categoria) {
    const etiquetas = {
        cuenta: "Cuenta",
        pedido: "Pedido",
        pago: "Pago",
        producto: "Producto",
        otro: "Otro"
    };
    return etiquetas[categoria] || categoria || "Otro";
}

module.exports = {
    numero,
    fmtFecha,
    fmtFechaCorta,
    tiempo,
    iniciales,
    estrellas,
    setFlash,
    tomarFlash,
    urlSegura,
    paginaActual,
    claseEstado,
    clasePrioridad,
    iconoNotificacion,
    etiquetaEstado,
    etiquetaCategoria,
    etiquetaEstadoPedido,
    claseEstadoPedido
};
