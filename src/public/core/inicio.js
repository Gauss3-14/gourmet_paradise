// Punto de entrada de "/": decide a dónde ir según la sesión.
import { sesionActual } from "./auth.js";

const sesion = await sesionActual({ refrescar: true });

if (!sesion) {
    location.replace("/login");
} else {
    location.replace(sesion.usuario.es_admin ? "/admin" : "/catalogo");
}
