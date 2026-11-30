// Avisos flotantes. Reemplazan a los mensajes flash del frontend EJS.

import { crearElemento } from "../../core/plantilla.js";

let contenedor = null;

export async function montarToast() {
    if (contenedor && document.body.contains(contenedor)) return contenedor;

    contenedor = await crearElemento("toast");
    document.body.append(contenedor);
    return contenedor;
}

export function toast(mensaje, tipo = "info", duracion = 4500) {
    if (!contenedor) {
        contenedor = document.createElement("div");
        contenedor.className = "toast-contenedor";
        contenedor.id = "toast-contenedor";
        contenedor.setAttribute("aria-live", "polite");
        document.body.append(contenedor);
    }

    const elemento = document.createElement("div");
    elemento.className = `toast toast-${tipo}`;
    elemento.setAttribute("role", tipo === "error" ? "alert" : "status");
    elemento.textContent = mensaje;
    elemento.title = "Cerrar";
    contenedor.append(elemento);

    const cerrar = () => {
        elemento.classList.add("toast-saliendo");
        setTimeout(() => elemento.remove(), 180);
    };

    elemento.addEventListener("click", cerrar);
    setTimeout(cerrar, duracion);

    return elemento;
}

export const aviso = {
    ok: (mensaje) => toast(mensaje, "ok"),
    error: (mensaje) => toast(mensaje, "error", 7000),
    info: (mensaje) => toast(mensaje, "info")
};
