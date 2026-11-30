// Arranque común de todas las páginas.
// Equivalente a bootstrapApplication de Angular: monta lo compartido,
// valida la sesión y deja listo el manejo de errores.

import { sesionActual } from "./auth.js";
import { montarNav } from "../componentes/nav/nav.js";
import { montarToast, toast } from "../componentes/toast/toast.js";

let capturaInstalada = false;

function instalarCapturaDeErrores() {
    if (capturaInstalada) return;
    capturaInstalada = true;

    window.addEventListener("unhandledrejection", (evento) => {
        const error = evento.reason;
        if (error && error.status === 401) {
            location.replace("/login");
            return;
        }
        console.error(error);
        toast((error && error.message) || "Ocurrió un error inesperado.", "error", 7000);
    });
}

export async function arrancar({ requiereSesion = true } = {}) {
    await montarToast();
    instalarCapturaDeErrores();

    const sesion = await sesionActual({ refrescar: true });

    if (!sesion) {
        if (requiereSesion) {
            location.replace("/login");
            return null;
        }
        return null;
    }

    const contenedorNav = document.getElementById("nav");
    if (contenedorNav) {
        await montarNav(contenedorNav, sesion.usuario);
    }

    return sesion.usuario;
}
