// Creación de un ticket, opcionalmente asociado a un pedido entregado.

import { arrancar } from "../../core/arranque.js";
import { api } from "../../core/api.js";
import { toast } from "../../componentes/toast/toast.js";

const usuario = await arrancar({ requiereSesion: true });

if (usuario) {
    await iniciar();
}

async function iniciar() {
    const parametros = new URLSearchParams(location.search);
    const pedidoId = parametros.get("pedido");

    if (pedidoId) {
        await cargarPedido(pedidoId);
    }

    document.getElementById("form-ticket").addEventListener("submit", async (evento) => {
        evento.preventDefault();
        const boton = document.getElementById("btn-crear");
        boton.disabled = true;

        try {
            const datos = Object.fromEntries(new FormData(evento.currentTarget));
            const resultado = await api.post("/api/soporte", datos);
            toast(resultado.mensaje, "ok");
            location.assign(`/soporte/${resultado.ticket._id}`);
        } catch (error) {
            toast(error.message, "error", 7000);
            boton.disabled = false;
        }
    });
}

async function cargarPedido(pedidoId) {
    try {
        const datos = await api.get(`/api/tienda/pedidos/${encodeURIComponent(pedidoId)}`);
        const pedido = datos.pedido;

        document.getElementById("pedido_id").value = String(pedido._id);

        const alerta = document.getElementById("alerta-pedido");
        alerta.hidden = false;
        alerta.append("Ticket asociado al pedido ");
        const fuerte = document.createElement("strong");
        fuerte.textContent = pedido.numero_pedido;
        const enlace = document.createElement("a");
        enlace.href = `/pedido/${pedido._id}`;
        enlace.textContent = " Ver pedido";
        alerta.append(fuerte, enlace);

        document.getElementById("categoria").value = "pedido";
        document.getElementById("asunto").value = `Problema con el pedido ${pedido.numero_pedido}`;
        document.getElementById("asunto").focus();
    } catch (error) {
        // Si el pedido no existe o no es del usuario, se crea un ticket normal.
    }
}
