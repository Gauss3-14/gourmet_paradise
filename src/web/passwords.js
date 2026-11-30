// Verificación de contraseñas.
//
// Los usuarios de la base guardan bcrypt de PHP ($2y$...). bcryptjs es JS puro,
// no necesita compilación y acepta ese prefijo sin conversión.
//
// Igual que el proyecto PHP de referencia (controllers/auth.php:32), se acepta
// la contraseña demo o el hash almacenado:
//     $password === '123456' || password_verify($password, $hash)
// El atajo se puede desactivar con PERMITIR_CLAVE_DEMO=false.

const bcrypt = require("bcryptjs");

const CLAVE_DEMO = process.env.CLAVE_DEMO || "123456";
const PERMITIR_CLAVE_DEMO = process.env.PERMITIR_CLAVE_DEMO !== "false";

async function verificarClave(clave, hash) {
    const texto = String(clave ?? "");

    if (PERMITIR_CLAVE_DEMO && texto === CLAVE_DEMO) return true;
    if (!hash) return false;

    // bcrypt.compare es asíncrono: no bloquea el event loop con el coste 10.
    return bcrypt.compare(texto, hash);
}

async function hashearClave(clave) {
    return bcrypt.hash(String(clave), 10);
}

module.exports = { verificarClave, hashearClave, CLAVE_DEMO, PERMITIR_CLAVE_DEMO };
