// Carrito: productos, cupón, dirección y checkout simulado.

import { arrancar } from "../../core/arranque.js";
import { api } from "../../core/api.js";
import { crearCarritoItem } from "../../componentes/carrito-item/carrito-item.js";
import { actualizarContadorCarrito } from "../../componentes/nav/nav.js";
import { toast } from "../../componentes/toast/toast.js";
import { moneda } from "../../core/formato.js";

const usuario = await arrancar({ requiereSesion: true });

if (usuario) {
    if (usuario.es_admin) {
        location.replace("/admin/pedidos");
    } else {
        conectarEventos();
        await cargar();
    }
}

function conectarEventos() {
    document.getElementById("btn-vaciar").addEventListener("click", async () => {
        try {
            const resultado = await api.delete("/api/tienda/carrito");
            toast(resultado.mensaje, "ok");
            await cargar();
        } catch (error) {
            toast(error.message, "error", 7000);
        }
    });

    document.getElementById("form-cupon").addEventListener("submit", async (evento) => {
        evento.preventDefault();
        const codigo = document.getElementById("cupon-codigo").value.trim();

        try {
            const resultado = await api.post("/api/tienda/carrito/cupon", { codigo });
            toast(resultado.mensaje, "ok");
            await cargar();
        } catch (error) {
            const mensaje = document.getElementById("cupon-mensaje");
            mensaje.textContent = error.message;
            toast(error.message, "error", 7000);
            await cargar();
        }
    });

    document.getElementById("form-checkout").addEventListener("submit", async (evento) => {
        evento.preventDefault();
        const boton = document.getElementById("btn-checkout");
        const datos = Object.fromEntries(new FormData(evento.currentTarget));

        boton.disabled = true;
        boton.textContent = "Procesando…";

        try {
            const resultado = await api.post("/api/tienda/checkout", datos);
            toast(resultado.mensaje, "ok");
            location.assign(`/pedido/${resultado.pedido._id}?nuevo=1`);
        } catch (error) {
            toast(error.message, "error", 7000);
            boton.disabled = false;
            boton.textContent = "Confirmar compra simulada";
            await cargar();
        }
    });
}

async function cargar() {
    const carrito = await api.get("/api/tienda/carrito");
    await pintar(carrito);
}

async function pintar(carrito) {
    const vacio = carrito.items.length === 0;

    document.getElementById("carrito-vacio").hidden = !vacio;
    document.getElementById("carrito-contenido").hidden = vacio;
    actualizarContadorCarrito(carrito.cantidad);

    if (vacio) return;

    document.getElementById("alerta-stock").hidden = !carrito.hayProblemas;

    const filas = await Promise.all(
        carrito.items.map((item) =>
            crearCarritoItem(item, {
                onActualizar: async (cantidad) => {
                    try {
                        const resultado = await api.patch(
                            `/api/tienda/carrito/items/${item.id_variante}`,
                            { cantidad }
                        );
                        if (resultado.aviso) toast(resultado.mensaje, "error", 6000);
                        await cargar();
                    } catch (error) {
                        toast(error.message, "error", 7000);
                        await cargar();
                    }
                },
                onQuitar: async () => {
                    try {
                        const resultado = await api.delete(
                            `/api/tienda/carrito/items/${item.id_variante}`
                        );
                        toast(resultado.mensaje, "ok");
                        await cargar();
                    } catch (error) {
                        toast(error.message, "error", 7000);
                        await cargar();
                    }
                }
            })
        )
    );

    document.getElementById("carrito-items").replaceChildren(...filas);

    document.getElementById("carrito-unidades").textContent =
        `${carrito.cantidad} unidad${carrito.cantidad === 1 ? "" : "es"} en total`;

    pintarCupon(carrito);
    pintarDirecciones(carrito.direcciones || []);
    pintarTotales(carrito);

    document.getElementById("btn-checkout").disabled = Boolean(carrito.hayProblemas);
}

function pintarCupon(carrito) {
    const aplicado = document.getElementById("cupon-aplicado");
    const mensaje = document.getElementById("cupon-mensaje");

    if (carrito.cupon) {
        aplicado.hidden = false;
        aplicado.replaceChildren();

        const chip = document.createElement("span");
        chip.className = "chip chip-verificado";
        chip.textContent = `🎟️ ${carrito.cupon.codigo}`;

        const texto = document.createElement("span");
        texto.className = "texto-suave";
        texto.textContent = `Descuento aplicado: -${moneda(carrito.descuento)}`;

        aplicado.append(chip, texto);
        document.getElementById("cupon-codigo").value = carrito.cupon.codigo;
    } else {
        aplicado.hidden = true;
        aplicado.replaceChildren();
    }

    mensaje.textContent = carrito.cuponError || "";
    mensaje.classList.toggle("texto-error", Boolean(carrito.cuponError));
}

function pintarDirecciones(direcciones) {
    const grupo = document.getElementById("grupo-direcciones");
    const nueva = document.getElementById("grupo-nueva-direccion");
    const select = document.getElementById("id_direccion");

    if (direcciones.length) {
        grupo.hidden = false;
        nueva.hidden = true;
        select.replaceChildren();

        for (const direccion of direcciones) {
            const opcion = document.createElement("option");
            opcion.value = String(direccion._id);
            opcion.textContent =
                `${direccion.direccion_linea1} (${direccion.distrito}, ${direccion.ciudad})` +
                (direccion.es_predeterminada ? " · Predeterminada" : "");
            select.append(opcion);
        }
    } else {
        grupo.hidden = true;
        nueva.hidden = false;
        select.replaceChildren();
    }
}

function pintarTotales(carrito) {
    const contenedor = document.getElementById("resumen-lineas");
    contenedor.replaceChildren();

    const lineas = [
        { etiqueta: "Subtotal", valor: moneda(carrito.subtotal) },
        { etiqueta: "Descuento", valor: `- ${moneda(carrito.descuento)}` },
        { etiqueta: "Envío", valor: moneda(carrito.costoEnvio) },
        { etiqueta: "Total", valor: moneda(carrito.total), total: true }
    ];

    for (const linea of lineas) {
        const caja = document.createElement("div");
        caja.className = `stat-mini${linea.total ? " total-linea" : ""}`;

        const etiqueta = document.createElement("span");
        etiqueta.textContent = linea.etiqueta;

        const valor = document.createElement("strong");
        valor.textContent = linea.valor;

        caja.append(etiqueta, valor);
        contenedor.append(caja);
    }
}
