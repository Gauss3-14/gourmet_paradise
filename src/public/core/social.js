// Utilidades del módulo social: iconos, categorías y prioridades de soporte.

const ICONOS = {
    reaccion: "👍",
    comentario: "💬",
    grupo: "👥",
    soporte: "🎧",
    pedido: "📦"
};

const CATEGORIAS_TICKET = {
    cuenta: "Cuenta",
    pedido: "Pedido",
    pago: "Pago",
    producto: "Producto",
    otro: "Otro"
};

export function iconoNotificacion(tipo) {
    return ICONOS[tipo] || "🔔";
}

export function etiquetaCategoriaTicket(categoria) {
    return CATEGORIAS_TICKET[categoria] || categoria || "Otro";
}

export function clasePrioridad(prioridad) {
    const valor = String(prioridad || "").toLowerCase();
    const validas = ["urgente", "alta", "media", "baja"];
    return validas.includes(valor) ? `prioridad-${valor}` : "prioridad-baja";
}
