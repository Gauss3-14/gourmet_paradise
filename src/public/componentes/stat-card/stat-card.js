// Tarjeta de métrica del panel administrativo.

import { crearElemento } from "../../core/plantilla.js";

export async function crearStatCard(valor, etiqueta) {
    return crearElemento("stat-card", {
        valor: String(valor),
        etiqueta
    });
}
