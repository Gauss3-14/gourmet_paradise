// Utilidades compartidas por la API y los servicios.

// Convierte number, string o Decimal128 de Mongo a número.
function numero(valor) {
    if (valor === null || valor === undefined || valor === "") return 0;
    if (typeof valor === "number") return valor;
    if (typeof valor === "string") return Number(valor) || 0;
    if (valor.$numberDecimal) return Number(valor.$numberDecimal) || 0;
    if (typeof valor.toString === "function") return Number(valor.toString()) || 0;
    return Number(valor) || 0;
}

function paginaActual(req) {
    const numeroPagina = Number.parseInt(req.query.pagina, 10);
    return Number.isInteger(numeroPagina) && numeroPagina > 0 ? numeroPagina : 1;
}

module.exports = { numero, paginaActual };
