// Barra superior compartida. Sustituye a views/partials/nav.ejs.
// Los enlaces cambian según el rol que devuelve /api/auth/session.

import { hidratar } from "../../core/plantilla.js";
import { iniciales } from "../../core/formato.js";
import { api } from "../../core/api.js";

function enlacesPara(usuario) {
    const enlaces = [];

    if (usuario.es_admin) {
        enlaces.push(
            { texto: "Panel", href: "/admin" },
            { texto: "Pedidos", href: "/admin/pedidos" }
        );
    } else {
        enlaces.push(
            { texto: "Tienda", href: "/catalogo" },
            { texto: "Carrito", href: "/carrito" },
            {
                texto: "Pedidos",
                href: usuario.puede_ver_pedidos ? "/admin/pedidos" : "/pedidos"
            }
        );
    }

    enlaces.push(
        { texto: "Comunidad", href: "/comunidad" },
        { texto: "Grupos", href: "/grupos" },
        { texto: "Reseñas", href: "/resenas" },
        { texto: "Soporte", href: "/soporte" },
        { texto: "Notificaciones", href: "/notificaciones" },
        { texto: "Mi perfil", href: "/perfil" }
    );

    return enlaces;
}

function esActivo(href) {
    const ruta = location.pathname.replace(/\/$/, "") || "/";
    if (href === "/perfil") return ruta === "/perfil" || ruta.startsWith("/perfil/");
    return ruta === href;
}

export async function montarNav(contenedor, usuario) {
    const fragmento = await hidratar("nav", {
        subtitulo: "Tienda, comunidad y postventa",
        nombre: usuario.nombre_completo,
        usuario: `@${usuario.nombre_usuario}`,
        rol: (usuario.rol && usuario.rol.nombre) || "Cliente"
    });

    const marca = fragmento.querySelector(".marca");
    if (marca) marca.href = usuario.es_admin ? "/admin" : "/catalogo";

    const avatar = fragmento.querySelector('[data-campo="avatar"]');
    if (usuario.avatar) {
        const imagen = document.createElement("img");
        imagen.src = usuario.avatar;
        imagen.alt = "";
        avatar.append(imagen);
    } else {
        avatar.textContent = iniciales(usuario.nombre_completo);
    }

    const lista = fragmento.querySelector("[data-nav-links]");
    for (const item of enlacesPara(usuario)) {
        const enlace = document.createElement("a");
        enlace.className = "nav-link" + (esActivo(item.href) ? " activo" : "");
        enlace.href = item.href;
        enlace.textContent = item.texto;
        lista.append(enlace);
    }

    const salir = document.createElement("form");
    salir.method = "POST";
    salir.action = "/logout";
    salir.className = "form-inline";

    const boton = document.createElement("button");
    boton.type = "submit";
    boton.className = "btn btn-danger btn-sm";
    boton.textContent = "Salir";
    salir.append(boton);

    salir.addEventListener("submit", async (evento) => {
        evento.preventDefault();
        try {
            await api.post("/api/auth/logout");
        } catch (error) {
            // Si la sesión ya expiró, igual se sale.
        }
        location.replace("/login");
    });

    lista.append(salir);

    const chipCarrito = fragmento.querySelector("[data-nav-carrito]");
    if (chipCarrito) {
        if (usuario.es_admin) {
            chipCarrito.remove();
        } else {
            chipCarrito.textContent = "🛒 Carrito";
        }
    }

    contenedor.replaceChildren(fragmento);
}

// Actualiza el contador del carrito sin recargar la página.
export function actualizarContadorCarrito(cantidad) {
    const chip = document.querySelector("[data-nav-carrito]");
    if (!chip) return;
    const total = Number(cantidad) || 0;
    chip.textContent = total > 0 ? `🛒 Carrito (${total})` : "🛒 Carrito";
}
