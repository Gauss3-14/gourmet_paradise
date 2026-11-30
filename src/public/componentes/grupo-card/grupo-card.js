// Tarjeta de grupo con acción de unirse o salir.

import { crearElemento } from "../../core/plantilla.js";

export async function crearGrupoCard(grupo, { onMembresia } = {}) {
    const miembros = Number(grupo.miembros_reales) || 0;

    const nodo = await crearElemento("grupo-card", {
        nombre: grupo.nombre,
        categoria: (grupo.categoria && grupo.categoria.nombre) || "Comunidad",
        descripcion: grupo.descripcion || "",
        miembros: `👥 ${miembros} miembros`,
        privacidad: grupo.privacidad === "privado" ? "🔒 Privado" : "🌐 Público"
    });

    nodo.querySelector('[data-campo="ver"]').href = `/grupo/${grupo.slug}`;

    const boton = nodo.querySelector('[data-campo="membresia"]');
    const esMiembro = Boolean(grupo.esMiembro);
    boton.className = `btn btn-sm ${esMiembro ? "btn-danger" : "btn-success"}`;
    boton.textContent = esMiembro ? "Salir" : "Unirme";
    boton.addEventListener("click", async () => {
        boton.disabled = true;
        try {
            if (onMembresia) await onMembresia(esMiembro ? "salir" : "unirse");
        } finally {
            boton.disabled = false;
        }
    });

    return nodo;
}
