// Formato de datos. Espejo de src/web/helpers.js para que el cliente muestre
// exactamente lo mismo que mostraba el frontend EJS.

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

export function numero(valor) {
    if (valor === null || valor === undefined || valor === "") return 0;
    if (typeof valor === "number") return valor;
    if (typeof valor === "string") return Number(valor) || 0;
    if (valor.$numberDecimal) return Number(valor.$numberDecimal) || 0;
    return Number(valor) || 0;
}

export function moneda(valor) {
    return `S/ ${numero(valor).toFixed(2)}`;
}

function aFecha(valor) {
    if (!valor) return null;
    const fecha = valor instanceof Date ? valor : new Date(valor);
    return Number.isNaN(fecha.getTime()) ? null : fecha;
}

export function fecha(valor) {
    const f = aFecha(valor);
    return f ? FORMATO_FECHA.format(f) : "";
}

export function fechaCorta(valor) {
    const f = aFecha(valor);
    return f ? FORMATO_FECHA_CORTA.format(f) : "";
}

export function tiempo(valor) {
    const f = aFecha(valor);
    if (!f) return "";
    const minutos = Math.floor((Date.now() - f.getTime()) / 60000);
    if (minutos < 1) return "ahora";
    if (minutos < 60) return `hace ${minutos} min`;
    const horas = Math.floor(minutos / 60);
    if (horas < 24) return `hace ${horas} h`;
    const dias = Math.floor(horas / 24);
    if (dias < 7) return `hace ${dias} d`;
    return fechaCorta(f);
}

export function iniciales(nombre) {
    const limpio = String(nombre || "").trim();
    if (!limpio) return "GP";
    const partes = limpio.split(/\s+/).filter(Boolean);
    if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
    return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}

export function estrellas(calificacion) {
    const valor = Math.max(0, Math.min(5, Math.round(Number(calificacion) || 0)));
    return "★".repeat(valor) + "☆".repeat(5 - valor);
}
