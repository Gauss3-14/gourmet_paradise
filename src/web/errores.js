// Error de negocio: se lanza desde los servicios y se traduce a una respuesta
// HTTP con su código. Evita repetir `if` de validación en cada ruta.

class ErrorNegocio extends Error {
    constructor(mensaje, status = 400) {
        super(mensaje);
        this.name = "ErrorNegocio";
        this.status = status;
    }
}

module.exports = { ErrorNegocio };
