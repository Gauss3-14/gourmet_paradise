// Formulario para crear una publicación o una reseña.

import { arrancar } from "../../core/arranque.js";
import { api } from "../../core/api.js";
import { moneda, numero } from "../../core/formato.js";
import { toast } from "../../componentes/toast/toast.js";

const usuario = await arrancar({ requiereSesion: true });

if (usuario) {
    await iniciar();
}

async function iniciar() {
    const parametros = new URLSearchParams(location.search);
    const tipoInicial = parametros.get("tipo") === "resena" ? "resena" : "publicacion";
    const productoSeleccionado = parametros.get("producto") || "";
    const grupoSeleccionado = parametros.get("grupo") || "";

    const tipo = document.getElementById("tipo");
    tipo.value = tipoInicial;

    const [productos, grupos] = await Promise.all([
        api.get("/api/tienda/productos"),
        api.get("/api/comunidad/grupos")
    ]);

    const selectProducto = document.getElementById("producto_id");
    for (const producto of productos.productos) {
        const opcion = document.createElement("option");
        opcion.value = String(producto._id);
        const precio = producto.precio_min
            ? ` · ${moneda(numero(producto.precio_min))}`
            : "";
        opcion.textContent = `${producto.nombre}${precio}`;
        if (String(producto._id) === String(productoSeleccionado)) opcion.selected = true;
        selectProducto.append(opcion);
    }

    const selectGrupo = document.getElementById("grupo_id");
    for (const grupo of grupos.grupos) {
        const opcion = document.createElement("option");
        opcion.value = String(grupo._id);
        opcion.textContent = grupo.nombre;
        if (String(grupo._id) === String(grupoSeleccionado)) opcion.selected = true;
        selectGrupo.append(opcion);
    }

    const camposResena = document.getElementById("campos-resena");
    const calificacion = document.getElementById("calificacion");

    function actualizar() {
        const esResena = tipo.value === "resena";
        camposResena.style.display = esResena ? "" : "none";
        selectProducto.required = esResena;
        calificacion.required = esResena;
    }

    tipo.addEventListener("change", actualizar);
    actualizar();

    document.getElementById("form-publicacion").addEventListener("submit", async (evento) => {
        evento.preventDefault();
        const boton = document.getElementById("btn-publicar");
        boton.disabled = true;

        try {
            const datos = Object.fromEntries(new FormData(evento.currentTarget));
            const resultado = await api.post("/api/comunidad/publicaciones", datos);
            toast(resultado.mensaje, "ok");
            location.assign(`/publicacion/${resultado.publicacion._id}`);
        } catch (error) {
            toast(error.message, "error", 7000);
            boton.disabled = false;
        }
    });
}
