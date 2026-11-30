// Utilidades de DOM compartidas por las páginas que construyen tablas.

export function crearEnlace(texto, href, clase = "") {
    const enlace = document.createElement("a");
    enlace.href = href;
    enlace.textContent = texto;
    if (clase) enlace.className = clase;
    return enlace;
}

export function crearBoton(texto, clase = "", onClick) {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.textContent = texto;
    if (clase) boton.className = clase;
    if (onClick) boton.addEventListener("click", onClick);
    return boton;
}

// filas: array de arrays. Cada celda puede ser texto, número o un Node.
export function crearTabla(encabezados, filas) {
    const contenedor = document.createElement("div");
    contenedor.className = "tabla-contenedor";

    const tabla = document.createElement("table");
    const thead = document.createElement("thead");
    const filaCabecera = document.createElement("tr");

    for (const encabezado of encabezados) {
        const th = document.createElement("th");
        th.textContent = encabezado;
        filaCabecera.append(th);
    }
    thead.append(filaCabecera);

    const tbody = document.createElement("tbody");
    for (const celdas of filas) {
        const fila = document.createElement("tr");
        for (const celda of celdas) {
            const td = document.createElement("td");
            if (celda instanceof Node) {
                td.append(celda);
            } else {
                td.textContent = celda === null || celda === undefined ? "" : String(celda);
            }
            fila.append(td);
        }
        tbody.append(fila);
    }

    tabla.append(thead, tbody);
    contenedor.append(tabla);
    return contenedor;
}

export function crearParrafoVacio(texto) {
    const parrafo = document.createElement("p");
    parrafo.className = "texto-suave";
    parrafo.textContent = texto;
    return parrafo;
}
