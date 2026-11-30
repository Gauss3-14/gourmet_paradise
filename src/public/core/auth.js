// Estado de sesión en el cliente.
// El servidor sigue siendo la autoridad: aquí solo se cachea la consulta.

import { api } from "./api.js";

let cache = null;

export async function sesionActual({ refrescar = false } = {}) {
    if (cache && !refrescar) return cache;

    const respuesta = await api.get("/api/auth/session");
    if (!respuesta || !respuesta.usuario) return null;

    cache = respuesta;
    return cache;
}

export function olvidarSesion() {
    cache = null;
}

export async function cerrarSesionCliente() {
    try {
        await api.post("/api/auth/logout");
    } finally {
        olvidarSesion();
        location.replace("/login");
    }
}
