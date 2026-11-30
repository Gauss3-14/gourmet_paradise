// Listado de grupos con pestañas Todos / Mis grupos.

import { arrancar } from "../../core/arranque.js";
import { api } from "../../core/api.js";
import { crearGrupoCard } from "../../componentes/grupo-card/grupo-card.js";
import { toast } from "../../componentes/toast/toast.js";

const usuario = await arrancar({ requiereSesion: true });

if (usuario) {
    await iniciar();
}

async function iniciar() {
    const parametros = new URLSearchParams(location.search);
    const tab = parametros.get("tab") === "mios" ? "mios" : "todos";

    const { grupos } = await api.get("/api/comunidad/grupos");
    const mios = grupos.filter((grupo) => grupo.esMiembro);

    pintarTabs(tab, grupos.length, mios.length);

    const visibles = tab === "mios" ? mios : grupos;
    await pintarGrupos(visibles, tab);
}

function pintarTabs(tabActual, totalTodos, totalMios) {
    const contenedor = document.getElementById("tabs-grupos");

    const tabs = [
        { valor: "todos", texto: `Todos (${totalTodos})` },
        { valor: "mios", texto: `Mis grupos (${totalMios})` }
    ];

    for (const tab of tabs) {
        const enlace = document.createElement("a");
        enlace.className = `tab-btn${tabActual === tab.valor ? " activo" : ""}`;
        enlace.href = tab.valor === "todos" ? "/grupos" : `/grupos?tab=${tab.valor}`;
        enlace.textContent = tab.texto;
        contenedor.append(enlace);
    }
}

async function pintarGrupos(grupos, tab) {
    const contenedor = document.getElementById("lista-grupos");
    const vacio = document.getElementById("grupos-vacio");

    if (!grupos.length) {
        document.getElementById("grupos-vacio-texto").textContent =
            tab === "mios" ? "Aún no perteneces a ningún grupo." : "No hay grupos disponibles.";
        vacio.hidden = false;
        contenedor.replaceChildren();
        return;
    }

    vacio.hidden = true;

    const tarjetas = await Promise.all(
        grupos.map((grupo) =>
            crearGrupoCard(grupo, {
                onMembresia: async (accion) => {
                    try {
                        const resultado = await api.post(
                            `/api/comunidad/grupos/${grupo._id}/${accion}`
                        );
                        toast(resultado.mensaje, "ok");
                        setTimeout(() => location.reload(), 700);
                    } catch (error) {
                        toast(error.message, "error", 7000);
                    }
                }
            })
        )
    );

    contenedor.replaceChildren(...tarjetas);
}
