// Bandeja de notificaciones con filtro y marcado de lectura.

import { arrancar } from "../../core/arranque.js";
import { api } from "../../core/api.js";
import { crearNotifItem } from "../../componentes/notif-item/notif-item.js";
import { toast } from "../../componentes/toast/toast.js";

const usuario = await arrancar({ requiereSesion: true });

if (usuario) {
    await iniciar();
}

async function iniciar() {
    const parametros = new URLSearchParams(location.search);
    const filtro = parametros.get("filtro") === "no_leidas" ? "no_leidas" : "todas";

    const datos = await api.get("/api/comunidad/notificaciones", { filtro });

    document.getElementById("notif-resumen").textContent =
        `${datos.noLeidas} sin leer · ${datos.total} en total`;
    document.getElementById("btn-leer-todas").hidden = datos.noLeidas === 0;

    pintarTabs(filtro, datos);
    await pintarLista(datos, filtro);
    conectarBotonTodas();
}

function pintarTabs(filtroActual, datos) {
    const contenedor = document.getElementById("tabs-notif");
    const tabs = [
        { valor: "todas", texto: `Todas (${datos.total})` },
        { valor: "no_leidas", texto: `Sin leer (${datos.noLeidas})` }
    ];

    for (const tab of tabs) {
        const enlace = document.createElement("a");
        enlace.className = `tab-btn${filtroActual === tab.valor ? " activo" : ""}`;
        enlace.href = tab.valor === "todas" ? "/notificaciones" : `/notificaciones?filtro=${tab.valor}`;
        enlace.textContent = tab.texto;
        contenedor.append(enlace);
    }
}

async function pintarLista(datos, filtro) {
    const contenedor = document.getElementById("notif-lista");
    const vacio = document.getElementById("notif-vacio");

    if (!datos.notificaciones.length) {
        document.getElementById("notif-vacio-texto").textContent =
            filtro === "no_leidas"
                ? "No tienes notificaciones sin leer."
                : "Todavía no tienes notificaciones.";
        vacio.hidden = false;
        contenedor.replaceChildren();
        return;
    }

    const nodos = await Promise.all(
        datos.notificaciones.map((notificacion) =>
            crearNotifItem(notificacion, {
                onLeer: async () => {
                    try {
                        const resultado = await api.post(
                            `/api/comunidad/notificaciones/${notificacion._id}/leer`
                        );
                        location.assign(resultado.url || "/notificaciones");
                    } catch (error) {
                        toast(error.message, "error", 7000);
                    }
                }
            })
        )
    );

    contenedor.replaceChildren(...nodos);
}

function conectarBotonTodas() {
    document.getElementById("btn-leer-todas").addEventListener("click", async (evento) => {
        evento.currentTarget.disabled = true;
        try {
            const resultado = await api.post("/api/comunidad/notificaciones/leer-todas");
            toast(resultado.mensaje, "ok");
            setTimeout(() => location.reload(), 600);
        } catch (error) {
            toast(error.message, "error", 7000);
            evento.currentTarget.disabled = false;
        }
    });
}
