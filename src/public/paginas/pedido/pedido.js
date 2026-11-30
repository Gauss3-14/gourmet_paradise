// Detalle de un pedido: productos, historial, resumen, acciones y gestión.

import { arrancar } from "../../core/arranque.js";
import { api } from "../../core/api.js";
import { crearPedidoItem } from "../../componentes/pedido-item/pedido-item.js";
import { crearBadgeEstadoPedido, ESTADOS_PEDIDO, etiquetaEstadoPedido } from "../../core/pedidos.js";
import { moneda, fecha } from "../../core/formato.js";
import { toast } from "../../componentes/toast/toast.js";

const usuario = await arrancar({ requiereSesion: true });

if (usuario) {
    await iniciar(usuario);
}

async function iniciar(usuarioActual) {
    const id = location.pathname.split("/").filter(Boolean).pop();
    let datos;

    try {
        datos = await api.get(`/api/tienda/pedidos/${encodeURIComponent(id)}`);
    } catch (error) {
        document.getElementById("pedido-error-texto").textContent =
            error.status === 404 ? "No encontramos este pedido o no tienes acceso." : error.message;
        document.getElementById("pedido-error").hidden = false;
        return;
    }

    const { pedido, items, esPropietario, puedeGestionar, puedeEntregar, puedeReordenar } = datos;

    document.title = `Pedido ${pedido.numero_pedido} — Gourmet Paradise`;
    document.getElementById("pedido-contenido").hidden = false;
    document.getElementById("alerta-nuevo").hidden = !new URLSearchParams(location.search).has("nuevo");

    const volver = document.getElementById("volver");
    volver.href = esPropietario ? "/pedidos" : "/admin/pedidos";
    volver.textContent = `← Volver a ${esPropietario ? "mis pedidos" : "pedidos"}`;

    pintarCabecera(pedido);
    await pintarItems(pedido, items, { esPropietario });
    pintarTimeline(pedido);
    pintarResumen(pedido);
    pintarEntrega(pedido);
    pintarCliente(pedido, { esPropietario, puedeGestionar });
    pintarAcciones(pedido, { id: pedido._id, esPropietario, puedeEntregar, puedeReordenar });
    pintarPanelAdmin(pedido, { id: pedido._id, puedeGestionar });

    if (usuarioActual.es_admin && !esPropietario) {
        const boton = document.getElementById("btn-resena");
        if (boton) boton.remove();
    }
}

function pintarCabecera(pedido) {
    document.getElementById("pedido-numero").textContent = pedido.numero_pedido;

    const meta = document.getElementById("pedido-meta");
    const pago = pedido.pagos && pedido.pagos[0] ? pedido.pagos[0].metodo_pago : "Sin pago";
    for (const texto of [
        `📅 ${fecha(pedido.fecha_pedido)}`,
        `💳 ${pago}`,
        `📦 ${pedido.tipo_entrega || "delivery"}`
    ]) {
        const span = document.createElement("span");
        span.textContent = texto;
        meta.append(span);
    }

    document.getElementById("pedido-estado").replaceChildren(crearBadgeEstadoPedido(pedido.estado_pedido));
    document.getElementById("pedido-total").textContent = moneda(pedido.total_num);
}

async function pintarItems(pedido, items, { esPropietario }) {
    const mostrarPostventa = pedido.estado_pedido === "ENTREGADO" && esPropietario;

    document.getElementById("pedido-lineas").textContent =
        `${items.length} línea${items.length === 1 ? "" : "s"} de compra`;
    document.getElementById("th-postventa").hidden = !mostrarPostventa;

    const filas = await Promise.all(items.map((item) => crearPedidoItem(item, { mostrarPostventa })));
    document.getElementById("pedido-items").replaceChildren(...filas);

    if (mostrarPostventa && items.length) {
        const boton = document.getElementById("btn-resena");
        boton.href = `/publicacion/nueva?tipo=resena&producto=${items[0].id_producto}`;
        boton.hidden = false;
    }
}

function pintarTimeline(pedido) {
    const contenedor = document.getElementById("timeline");
    const historial = (pedido.historial_estados || []).slice().reverse();

    for (const evento of historial) {
        const item = document.createElement("div");
        item.className = "timeline-item";

        const punto = document.createElement("span");
        punto.className = "timeline-dot";

        const caja = document.createElement("div");

        const titulo = document.createElement("strong");
        titulo.textContent = etiquetaEstadoPedido(evento.estado);

        const detalle = document.createElement("div");
        detalle.className = "texto-suave";
        detalle.textContent = `${fecha(evento.fecha)} · ${evento.usuario || "sistema"}`;

        caja.append(titulo, detalle);

        if (evento.comentario) {
            const comentario = document.createElement("p");
            comentario.textContent = evento.comentario;
            caja.append(comentario);
        }

        item.append(punto, caja);
        contenedor.append(item);
    }
}

function pintarResumen(pedido) {
    const contenedor = document.getElementById("resumen");

    const lineas = [
        { etiqueta: "Subtotal", valor: moneda(pedido.subtotal_num) },
        { etiqueta: "Descuento", valor: `- ${moneda(pedido.descuento_num)}` },
        { etiqueta: "Envío", valor: moneda(pedido.costo_envio_num) },
        { etiqueta: "Total", valor: moneda(pedido.total_num), total: true }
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

    if (pedido.cupon && pedido.cupon.codigo) {
        const ayuda = document.getElementById("resumen-cupon");
        ayuda.hidden = false;
        ayuda.append("Cupón: ");
        const chip = document.createElement("span");
        chip.className = "chip chip-verificado";
        chip.textContent = pedido.cupon.codigo;
        ayuda.append(chip);
    }
}

function pintarEntrega(pedido) {
    const direccion = pedido.direccion_envio || {};
    const contenedor = document.getElementById("entrega");

    const linea = document.createElement("p");
    const fuerte = document.createElement("strong");
    fuerte.textContent = direccion.direccion_linea1 || "";
    linea.append(fuerte);

    const detalle = document.createElement("span");
    detalle.className = "texto-suave";
    detalle.textContent = `${direccion.distrito || ""}, ${direccion.ciudad || ""}` +
        (direccion.referencia ? ` · ${direccion.referencia}` : "");

    const salto = document.createElement("br");
    linea.append(salto, detalle);
    contenedor.append(linea);

    if (pedido.notas) {
        const notas = document.getElementById("entrega-notas");
        notas.hidden = false;
        notas.textContent = `Nota: ${pedido.notas}`;
    }
}

function pintarCliente(pedido, { esPropietario, puedeGestionar }) {
    if (esPropietario && !puedeGestionar) return;

    const panel = document.getElementById("panel-cliente");
    const contenedor = document.getElementById("cliente");
    panel.hidden = false;

    const parrafo = document.createElement("p");
    const nombre = document.createElement("strong");
    nombre.textContent = pedido.usuario.nombre;
    const correo = document.createElement("span");
    correo.className = "texto-suave";
    correo.textContent = pedido.usuario.email;
    parrafo.append(nombre, document.createElement("br"), correo);

    const stat = document.createElement("div");
    stat.className = "stat-mini";
    const etiqueta = document.createElement("span");
    etiqueta.textContent = "ID cliente";
    const valor = document.createElement("strong");
    valor.textContent = `#${pedido.usuario.id_usuario}`;
    stat.append(etiqueta, valor);

    contenedor.append(parrafo, stat);
}

function pintarAcciones(pedido, { id, esPropietario, puedeEntregar, puedeReordenar }) {
    const contenedor = document.getElementById("acciones");

    if (puedeEntregar) {
        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "btn btn-success btn-block";
        boton.textContent = "Confirmar recepción (demo)";
        boton.addEventListener("click", async () => {
            boton.disabled = true;
            try {
                const resultado = await api.post(`/api/tienda/pedidos/${id}/entregar`);
                toast(resultado.mensaje, "ok");
                setTimeout(() => location.reload(), 800);
            } catch (error) {
                toast(error.message, "error", 7000);
                boton.disabled = false;
            }
        });
        contenedor.append(boton);
    }

    if (pedido.estado_pedido === "ENTREGADO" && esPropietario) {
        const enlace = document.createElement("a");
        enlace.className = "btn btn-secondary btn-block";
        enlace.href = `/soporte/nuevo?pedido=${id}`;
        enlace.textContent = "Abrir ticket de este pedido";
        contenedor.append(enlace);
    }

    if (puedeReordenar) {
        const boton = document.createElement("button");
        boton.type = "button";
        boton.className = "btn btn-secondary btn-block";
        boton.textContent = "Volver a comprar";
        boton.addEventListener("click", async () => {
            boton.disabled = true;
            try {
                const resultado = await api.post(`/api/tienda/pedidos/${id}/reordenar`);
                toast(resultado.mensaje, "ok");
                setTimeout(() => location.assign("/carrito"), 800);
            } catch (error) {
                toast(error.message, "error", 7000);
                boton.disabled = false;
            }
        });
        contenedor.append(boton);
    }

    const estadosCerrados = ["ENTREGADO", "CANCELADO"];
    if (!puedeEntregar && !estadosCerrados.includes(pedido.estado_pedido)) {
        const ayuda = document.createElement("p");
        ayuda.className = "form-ayuda";
        ayuda.textContent =
            "La recepción se habilita cuando el pedido está pagado, en preparación o enviado.";
        contenedor.append(ayuda);
    }
}

function pintarPanelAdmin(pedido, { id, puedeGestionar }) {
    if (!puedeGestionar) return;

    const panel = document.getElementById("panel-admin");
    panel.hidden = false;

    const select = document.getElementById("estado");
    for (const estado of ESTADOS_PEDIDO) {
        const opcion = document.createElement("option");
        opcion.value = estado;
        opcion.textContent = etiquetaEstadoPedido(estado);
        if (estado === pedido.estado_pedido) opcion.selected = true;
        select.append(opcion);
    }

    const boton = document.getElementById("btn-estado");
    const ayuda = document.getElementById("ayuda-estado");

    if (pedido.estado_pedido === "CANCELADO") {
        boton.disabled = true;
        ayuda.textContent = "El pedido está cancelado; su stock ya fue repuesto.";
    } else {
        ayuda.textContent = "Si cancelas, el stock se repone y el pago se marca como reembolsado.";
    }

    document.getElementById("form-estado").addEventListener("submit", async (evento) => {
        evento.preventDefault();
        boton.disabled = true;

        try {
            const resultado = await api.patch(`/api/admin/pedidos/${id}/estado`, {
                estado: select.value
            });
            toast(resultado.mensaje, "ok");
            setTimeout(() => location.reload(), 800);
        } catch (error) {
            toast(error.message, "error", 7000);
            boton.disabled = false;
        }
    });
}
