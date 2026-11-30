// Cliente HTTP único. Todas las páginas hablan con el backend por aquí.
// La cookie de sesión viaja sola (same-origin), nunca se manipula desde JS.

export class ApiError extends Error {
    constructor(mensaje, status, datos) {
        super(mensaje);
        this.name = "ApiError";
        this.status = status;
        this.datos = datos;
    }
}

function querystring(params) {
    if (!params) return "";
    const limpios = {};
    for (const [clave, valor] of Object.entries(params)) {
        if (valor === undefined || valor === null || valor === "") continue;
        limpios[clave] = valor;
    }
    const texto = new URLSearchParams(limpios).toString();
    return texto ? `?${texto}` : "";
}

async function peticion(metodo, url, cuerpo) {
    const opciones = {
        method: metodo,
        credentials: "same-origin",
        headers: { Accept: "application/json" }
    };

    if (cuerpo !== undefined) {
        opciones.headers["Content-Type"] = "application/json";
        opciones.body = JSON.stringify(cuerpo);
    }

    let respuesta;
    try {
        respuesta = await fetch(url, opciones);
    } catch (error) {
        throw new ApiError("No se pudo conectar con el servidor.", 0);
    }

    const texto = await respuesta.text();
    let datos = null;
    if (texto) {
        try {
            datos = JSON.parse(texto);
        } catch (error) {
            datos = null;
        }
    }

    if (!respuesta.ok) {
        const mensaje = (datos && datos.error) || `Error ${respuesta.status}`;
        throw new ApiError(mensaje, respuesta.status, datos);
    }

    return datos;
}

export const api = {
    get: (url, params) => peticion("GET", url + querystring(params)),
    post: (url, cuerpo) => peticion("POST", url, cuerpo === undefined ? {} : cuerpo),
    put: (url, cuerpo) => peticion("PUT", url, cuerpo),
    patch: (url, cuerpo) => peticion("PATCH", url, cuerpo),
    delete: (url) => peticion("DELETE", url)
};
