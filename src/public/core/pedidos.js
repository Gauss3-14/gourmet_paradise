// Etiquetas y badges de pedidos y tickets.
// Espejo de src/web/helpers.js para el frontend estático.

export const ESTADOS_PEDIDO = [
    "PENDIENTE",
    "PAGADO",
    "EN_PREPARACION",
    "ENVIADO",
    "ENTREGADO",
    "CANCELADO"
];

const ETIQUETAS_PEDIDO = {
    PENDIENTE: "Pendiente",
    PAGADO: "Pagado",
    EN_PREPARACION: "En preparación",
    ENVIADO: "Enviado",
    ENTREGADO: "Entregado",
    CANCELADO: "Cancelado"
};

const ETIQUETAS_TICKET = {
    abierto: "Abierto",
    en_proceso: "En proceso",
    resuelto: "Resuelto",
    cerrado: "Cerrado"
};

export function etiquetaEstadoPedido(estado) {
    return ETIQUETAS_PEDIDO[estado] || estado || "Sin estado";
}

export function claseEstadoPedido(estado) {
    return `estado-pedido estado-${String(estado || "").toLowerCase()}`;
}

export function crearBadgeEstadoPedido(estado) {
    const badge = document.createElement("span");
    badge.className = `badge-estado ${claseEstadoPedido(estado)}`;
    badge.textContent = etiquetaEstadoPedido(estado);
    return badge;
}

export function etiquetaEstadoTicket(estado) {
    return ETIQUETAS_TICKET[estado] || estado || "Sin estado";
}

export function claseEstadoTicket(estado) {
    const valor = String(estado || "").toLowerCase();
    const validos = ["abierto", "en_proceso", "resuelto", "cerrado"];
    return validos.includes(valor) ? `badge-${valor}` : "badge-cerrado";
}

export function crearBadgeEstadoTicket(estado) {
    const badge = document.createElement("span");
    badge.className = `badge ${claseEstadoTicket(estado)}`;
    badge.textContent = etiquetaEstadoTicket(estado);
    return badge;
}
