// Carga las plantillas HTML de los componentes y las hidrata con datos.
//
// Cada componente vive en /componentes/<nombre>/<nombre>.html y contiene un
// <template>. Se descarga una vez por sesión de página y se cachea en memoria.
//
// Los datos se escriben con textContent: nunca innerHTML. Así un comentario
// con <script> se muestra como texto y no se ejecuta.

const cache = new Map();

export async function plantilla(nombre) {
    if (cache.has(nombre)) return cache.get(nombre);

    const respuesta = await fetch(`/componentes/${nombre}/${nombre}.html`);
    if (!respuesta.ok) {
        throw new Error(`No se pudo cargar el componente "${nombre}".`);
    }

    const texto = await respuesta.text();
    const documento = new DOMParser().parseFromString(texto, "text/html");
    const template = documento.querySelector("template");
    if (!template) {
        throw new Error(`El componente "${nombre}" no contiene un <template>.`);
    }

    cache.set(nombre, template);
    return template;
}

// Devuelve un DocumentFragment listo para insertar (soporta varios nodos raíz).
export async function hidratar(nombre, campos = {}) {
    const template = await plantilla(nombre);
    const fragmento = template.content.cloneNode(true);

    for (const [clave, valor] of Object.entries(campos)) {
        const nodos = fragmento.querySelectorAll(`[data-campo="${clave}"]`);
        for (const nodo of nodos) {
            nodo.textContent = valor ?? "";
        }
    }

    return fragmento;
}

// Para componentes de un solo nodo raíz.
export async function crearElemento(nombre, campos = {}) {
    const fragmento = await hidratar(nombre, campos);
    return fragmento.firstElementChild;
}

export function vaciarCache() {
    cache.clear();
}
