// Página de inicio de sesión.
// Envía JSON a /api/auth/login y redirige según el rol.

import { arrancar } from "../../core/arranque.js";
import { api } from "../../core/api.js";
import { toast } from "../../componentes/toast/toast.js";

await arrancar({ requiereSesion: false });

const parametros = new URLSearchParams(location.search);

// /login?tipo=admin preselecciona la pestaña de administrador.
if (parametros.get("tipo") === "admin") {
    const radio = document.querySelector('input[name="tipo"][value="admin"]');
    if (radio) radio.checked = true;
}

// Mensajes que llegan por query (por ejemplo, del POST clásico sin JavaScript).
const error = parametros.get("error");
if (error) {
    toast(error, "error", 8000);
}

const formulario = document.getElementById("form-login");
const boton = document.getElementById("btn-login");

formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();

    const datos = Object.fromEntries(new FormData(formulario));

    boton.disabled = true;
    boton.textContent = "Ingresando…";

    try {
        const respuesta = await api.post("/api/auth/login", datos);
        location.assign(respuesta.redirigir || "/catalogo");
    } catch (fallo) {
        toast(fallo.message, "error", 7000);
        boton.disabled = false;
        boton.textContent = "Ingresar";
    }
});
