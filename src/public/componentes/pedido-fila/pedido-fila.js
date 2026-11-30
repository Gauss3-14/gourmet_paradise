// Fila de pedido para /pedidos (cliente) y /admin/pedidos (administración).
// El modo "cliente" elimina las columnas de cliente y pago, que no aplican.

import { crearElemento } from "../../core/plantilla.js";
import { moneda, fechaCorta } from "../../core/formato.js";
import { crearBadgeEstadoPedido } from "../../core/pedidos.js";

export async function crearPedidoFila(pedido, { modo = "cliente" } = {}) {
    const metodoPago = pedido.pagos && pedido.pagos[0] ? pedido.pagos[0].metodo_pago : "";
    const unidades = Number(pedido.items_count) || 0;

    const nodo = await crearElemento("pedido-fila", {
        numero: pedido.numero_pedido,
        pago: metodoPago,
        "cliente-nombre": (pedido.usuario && pedido.usuario.nombre) || "-",
        "cliente-email": (pedido.usuario && pedido.usuario.email) || "",
        fecha: fechaCorta(pedido.fecha_pedido),
        productos: modo === "admin" ? `${unidades} unid.` : `${unidades} unidad${unidades === 1 ? "" : "es"}`,
        total: moneda(pedido.total_num),
        metodo: metodoPago || "-"
    });

    const celdaEstado = nodo.querySelector('[data-campo="estado"]');
    celdaEstado.replaceChildren(crearBadgeEstadoPedido(pedido.estado_pedido));

    const boton = nodo.querySelector('[data-campo="accion"] a');
    boton.href = `/pedido/${pedido._id}`;

    if (modo === "cliente") {
        nodo.querySelector('[data-campo="cliente"]').remove();
        nodo.querySelector('[data-campo="metodo"]').remove();
    }

    return nodo;
}
