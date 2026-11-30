// Detalle de producto: variantes, reseñas, conversaciones y relacionados.

import { arrancar } from "../../core/arranque.js";
import { api } from "../../core/api.js";
import { crearVarianteItem } from "../../componentes/variante-item/variante-item.js";
import { crearResenaCard } from "../../componentes/resena-card/resena-card.js";
import { crearProductoCard } from "../../componentes/producto-card/producto-card.js";
import { actualizarContadorCarrito } from "../../componentes/nav/nav.js";
import { toast } from "../../componentes/toast/toast.js";
import { estrellas, moneda, tiempo } from "../../core/formato.js";

const usuario = await arrancar({ requiereSesion: true });

if (usuario) {
    await iniciar(usuario);
}

async function iniciar(usuarioActual) {
    const slug = decodeURIComponent(location.pathname.split("/").filter(Boolean).pop() || "");
    let datos;

    try {
        datos = await api.get(`/api/tienda/productos/${encodeURIComponent(slug)}`);
    } catch (error) {
        document.getElementById("producto-error-texto").textContent =
            error.status === 404 ? "No encontramos este producto." : error.message;
        document.getElementById("producto-error").hidden = false;
        return;
    }

    const producto = datos.producto;
    document.title = `${producto.nombre} — Gourmet Paradise`;
    document.getElementById("producto-contenido").hidden = false;

    pintarCabecera(producto);
    await pintarVariantes(producto, usuarioActual);
    await pintarResenas(producto, datos.resenas);
    pintarPublicaciones(datos.publicaciones);
    await pintarRelacionados(datos.relacionados);

    if (!usuarioActual.es_admin) {
        const boton = document.getElementById("btn-resenar");
        boton.href = `/publicacion/nueva?tipo=resena&producto=${producto._id}`;
        boton.hidden = false;
        await refrescarCarrito();
    } else {
        const boton = document.getElementById("ir-carrito");
        boton.href = "/admin/pedidos";
        boton.textContent = "Gestionar pedidos";
        document.getElementById("variantes").querySelectorAll("form").forEach((f) => f.remove());
    }
}

function pintarCabecera(producto) {
    document.getElementById("producto-categoria").textContent =
        (producto.categoria && producto.categoria.nombre) || "Gourmet";
    document.getElementById("producto-nombre").textContent = producto.nombre;

    if (producto.marca && producto.marca.nombre) {
        document.getElementById("producto-marca-nombre").textContent = producto.marca.nombre;
        document.getElementById("producto-marca").hidden = false;
    }

    document.getElementById("producto-estrellas").textContent = estrellas(producto.resumen.promedio);
    document.getElementById("producto-promedio").textContent = Number(producto.resumen.promedio).toFixed(1);
    document.getElementById("producto-total-resenas").textContent =
        `${producto.resumen.total} reseña${producto.resumen.total === 1 ? "" : "s"}`;

    document.getElementById("producto-descripcion").textContent = producto.descripcion || "";

    const contenedor = document.getElementById("producto-datos");
    const datos = [
        { etiqueta: "Notas de cata", valor: producto.notas_de_cata },
        { etiqueta: "Maridaje sugerido", valor: producto.maridaje_sugerido },
        { etiqueta: "Origen", valor: producto.valle_o_region }
    ];

    for (const dato of datos) {
        if (!dato.valor) continue;
        const caja = document.createElement("div");
        caja.className = "producto-dato";
        const etiqueta = document.createElement("span");
        etiqueta.className = "texto-suave";
        etiqueta.textContent = dato.etiqueta;
        const valor = document.createElement("strong");
        valor.textContent = dato.valor;
        caja.append(etiqueta, valor);
        contenedor.append(caja);
    }
}

async function pintarVariantes(producto, usuarioActual) {
    const contenedor = document.getElementById("variantes");

    if (!producto.variantes.length) {
        document.getElementById("sin-variantes").hidden = false;
        return;
    }

    const items = await Promise.all(
        producto.variantes.map((variante) =>
            crearVarianteItem(variante, {
                onAgregar: async (cantidad) => {
                    try {
                        const respuesta = await api.post("/api/tienda/carrito/items", {
                            id_variante: variante._id,
                            cantidad
                        });
                        toast(respuesta.mensaje, respuesta.aviso ? "error" : "ok");
                        actualizarContadorCarrito(respuesta.carrito.cantidad);
                        actualizarBotonCarrito(respuesta.carrito.cantidad);
                    } catch (error) {
                        toast(error.message, "error", 7000);
                    }
                }
            })
        )
    );

    contenedor.replaceChildren(...items);
}

function actualizarBotonCarrito(cantidad) {
    const boton = document.getElementById("ir-carrito");
    if (boton && boton.href.endsWith("/carrito")) {
        boton.textContent = `Ir al carrito (${cantidad})`;
    }
}

async function refrescarCarrito() {
    try {
        const carrito = await api.get("/api/tienda/carrito");
        actualizarContadorCarrito(carrito.cantidad);
        actualizarBotonCarrito(carrito.cantidad);
    } catch (error) {
        // Informativo.
    }
}

async function pintarResenas(producto, resenas) {
    const contenedor = document.getElementById("resenas");

    if (!resenas.length) {
        document.getElementById("sin-resenas").hidden = false;
        return;
    }

    const tarjetas = await Promise.all(resenas.map((resena) => crearResenaCard(resena)));
    contenedor.replaceChildren(...tarjetas);
}

function pintarPublicaciones(publicaciones) {
    if (!publicaciones.length) return;

    const seccion = document.getElementById("seccion-publicaciones");
    const contenedor = document.getElementById("publicaciones");
    seccion.hidden = false;

    for (const publicacion of publicaciones) {
        const caja = document.createElement("div");
        caja.className = "producto-publicacion";

        const autor = document.createElement("a");
        autor.href = `/publicacion/${publicacion._id}`;
        const nombre = document.createElement("strong");
        nombre.textContent = publicacion.autor.nombre;
        autor.append(nombre);

        const hace = document.createElement("span");
        hace.className = "texto-suave";
        hace.textContent = `· ${tiempo(publicacion.creado_en)}`;

        const texto = document.createElement("p");
        texto.textContent = publicacion.contenido;

        caja.append(autor, hace, texto);
        contenedor.append(caja);
    }
}

async function pintarRelacionados(relacionados) {
    if (!relacionados.length) return;

    document.getElementById("seccion-relacionados").hidden = false;
    const tarjetas = await Promise.all(relacionados.map(crearProductoCard));
    document.getElementById("relacionados").replaceChildren(...tarjetas);
}
