# Gourmet Paradise

Aplicación web del proyecto Gourmet Paradise:

- **Backend REST:** Node.js + Express + Mongoose + MongoDB.
- **Frontend estático:** HTML, CSS y JS por componente, servido por Express. Los datos viajan siempre como JSON.
- **Módulo postventa tipo red social:** feed, publicaciones, reseñas, comentarios, reacciones, grupos, notificaciones y tickets de soporte.
- **Sesiones persistidas en MongoDB** (colección `sesiones`).

## Requisitos

- Docker y Docker Compose
- Node.js >= 20.19 (solo si ejecutas la app fuera de Docker)
- MongoDB Compass (para cargar los datos)

## Levantar todo con Docker

```bash
docker compose up -d --build
```

Servicios creados:

| Servicio | Contenedor | Acceso |
| --- | --- | --- |
| `webapp` | `gourmet_paradise_app` | http://localhost:5000 |
| `database` | `gourmet_paradise_db` | `mongodb://localhost:27019` |

Los datos se guardan en el volumen `mongo_data`, por lo que sobreviven a `docker compose down`.

## Cargar los datos con Compass

1. Abrir Compass y conectarse a `mongodb://localhost:27019`.
2. Usar la base de datos `gourmet_paradise_db`.
3. Importar cada archivo JSON en una colección con el mismo nombre que el archivo:

```
roles, categorias, marcas, cupones, usuarios, productos, pedidos, resenas,
publicaciones, comentarios, reacciones, grupos, miembros_grupo,
notificaciones, tickets_soporte, mensajes_ticket
```

No importar `reporte_incidencias.json` (es un reporte de validación, no una colección).

## Ejecutar la app localmente (sin Docker)

Requiere un MongoDB escuchando en `localhost:27019` (puedes levantar solo la DB con `docker compose up -d database`).

```bash
npm install
npm start
```

La aplicación queda en http://localhost:3000.

## Variables de entorno

| Variable | Valor por defecto |
| --- | --- |
| `PORT` | `3000` |
| `MONGO_URI` | `mongodb://localhost:27019/gourmet_paradise_db` |
| `SESSION_SECRET` | `gourmet-paradise-demo-secret` |
| `CLAVE_DEMO` | `123456` |
| `PERMITIR_CLAVE_DEMO` | `true` (con `false` solo vale el hash de la base) |

En Docker Compose, `MONGO_URI` se define como `mongodb://database:27017/gourmet_paradise_db`.

---

# Frontend

## Acceso

Abrir http://localhost:5000 e ingresar con una de las cuentas demo. La pantalla de login permite elegir el tipo de usuario:

| Tipo | Correo | Contraseña |
| --- | --- | --- |
| Cliente | `beatriz.peralta@correo-demo.com` | `123456` |
| Administrador | `admin.montenegro@ficticiomail.com` | `123456` |

La contraseña se valida contra el hash bcrypt guardado en `usuarios.password_hash`. Además, igual que el proyecto PHP de referencia, se acepta la contraseña demo `123456`. El atajo se desactiva con `PERMITIR_CLAVE_DEMO=false`.

- **Cliente:** entra a `/catalogo` (tienda). Desde ahí puede comprar, ver sus pedidos y pasar a la comunidad o al soporte.
- **Administrador:** entra a `/admin` y puede gestionar pedidos en `/admin/pedidos`, además de la bandeja completa de soporte.
- Los usuarios con permisos `tickets.ver` / `tickets.responder` (roles de soporte, logística y sommelier) también ven todos los tickets.
- Los usuarios con permisos `pedidos.ver` / `pedidos.actualizar_estado` (logística y soporte) acceden a la bandeja de pedidos.

## Arquitectura del frontend

El frontend nuevo es estático y habla con el backend por JSON:

- **HTML sin datos**: solo estructura, en `src/public/paginas/<pagina>/`.
- **JS por página y por componente**, con módulos ES nativos (sin bundler).
- **CSS repartido**: `css/base.css` (global), `css/componentes.css` (compartido) y un `.css` por página.
- **Datos**: siempre JSON desde `/api/auth`, `/api/tienda` y `/api/comunidad`.

Cada página es una carpeta autocontenida:

```
src/public/paginas/login/
├── login.html      # estructura
├── login.js        # comportamiento
└── login.css       # estilos propios
```

Los componentes reutilizables (`nav`, `toast`) son carpetas con un `<template>` en su `.html` y su `.js`. El JS clona la plantilla y rellena con `textContent`, nunca `innerHTML`, para evitar XSS.

### Estado de la migración

El frontend estático está completo: no quedan plantillas ni rutas server-side. La tabla resume el recorrido.

| Fase | Contenido | Estado |
| --- | --- | --- |
| 0 | Rama y punto de retorno | ✅ |
| 1 | Núcleo JS, login estático y `/api/auth` | ✅ |
| 2 | API JSON de la tienda y la comunidad | ✅ |
| 3 | Catálogo, producto, carrito y checkout | ✅ |
| 4 | Pedidos y panel administrativo | ✅ |
| 5 | Comunidad, soporte, reseñas y perfil | ✅ |
| 6 | Retirar EJS, `web.routes.js` y repartir el CSS | ✅ |

## Flujo completo: venta + postventa

1. Login como Cliente → `/catalogo`.
2. Elegir un producto y una presentación, y agregarla al carrito.
3. En `/carrito`, ajustar cantidades y aplicar un cupón.
4. Confirmar el checkout con dirección y método de pago simulado.
5. El sistema crea el pedido como `PAGADO`, registra el pago como aprobado y descuenta stock.
6. En `/pedido/:id`, el cliente confirma la recepción y el pedido pasa a `ENTREGADO`.
7. Desde el pedido entregado puede:
   - Escribir una reseña del producto (`compra_verificada = true`).
   - Abrir un ticket de soporte asociado al pedido.
   - Volver a comprar los mismos productos.
8. El administrador/logística puede cambiar estados en `/admin/pedidos`; si cancela, se repone el stock y el pago se marca como reembolsado.

Cupones demo:

| Código | Beneficio | Compra mínima |
| --- | --- | --- |
| `BIENVENIDA2026` | 15% de descuento | S/ 60.00 |
| `ENVIOGRATIS70` | S/ 12.00 de descuento | S/ 70.00 |

El pago es **simulado**: no se conecta a una pasarela real.

## Páginas

| Ruta | Descripción |
| --- | --- |
| `/login` | Ingreso como Cliente o Administrador |
| `/catalogo` | Catálogo con búsqueda, categoría, orden y paginación |
| `/producto/:slug` | Detalle, presentaciones, stock, reseñas y publicaciones relacionadas |
| `/carrito` | Carrito, cupón, dirección y checkout simulado |
| `/pedidos` | Historial de pedidos del cliente |
| `/pedido/:id` | Detalle, historial, confirmación de recepción, reseña, ticket y recompra |
| `/comunidad` | Feed con tabs: Todo, Reseñas, Grupos y Mis publicaciones |
| `/publicacion/nueva` | Crear publicación o reseña de producto |
| `/publicacion/:id` | Detalle, comentarios y reacciones |
| `/grupos` | Listado de grupos y membresías |
| `/grupo/:slug` | Detalle del grupo, reglas, miembros y publicaciones |
| `/notificaciones` | Bandeja con filtro de no leídas |
| `/soporte` | Tickets propios (o todos, para staff) |
| `/soporte/nuevo` | Crear ticket, opcionalmente asociado a un pedido |
| `/soporte/:id` | Hilo de mensajes y gestión de estado |
| `/resenas` | Reseñas con filtros por producto y calificación |
| `/perfil` y `/perfil/:id` | Perfil, publicaciones, reseñas, grupos y compras |
| `/admin` | Panel con métricas de ventas, pedidos, comunidad y stock bajo |
| `/admin/pedidos` | Bandeja administrativa de pedidos y cambios de estado |

## Funcionalidades

- Catálogo con búsqueda, filtros por categoría, orden por precio/nombre/novedad y stock.
- Carrito en sesión MongoDB (`connect-mongo`), con actualización de cantidades y validación de stock.
- Cupones con validación de vigencia, compra mínima, porcentaje o monto fijo.
- Checkout simulado con dirección guardada o nueva, pago aprobado y descuento de stock.
- Pedidos con número `GP-AAAA-XXXXXX`, historial de estados, pago, cupón y dirección.
- Confirmación de recepción por el cliente y notificaciones de pedido.
- Panel de pedidos para admin/logística, con cambio de estado y cancelación con reposición de stock.
- Reseñas verificadas calculadas con pedidos `ENTREGADO`.
- Tickets vinculados a un pedido (`tickets_soporte.pedido`).
- Feed paginado con reacciones (👍 ❤️ 💡) y comentarios.
- Toggle de reacciones: crear, cambiar o quitar; los contadores se recalculan desde la colección `reacciones`.
- Creación de publicaciones y reseñas; las reseñas se vinculan en ambas direcciones (`publicaciones.resena_id` ↔ `resenas.id_publicacion`).
- Actualización del resumen de reseñas del producto.
- Membresías de grupos con contador sincronizado.
- Notificaciones automáticas por reacciones, comentarios, grupos, soporte y pedidos.
- Tickets con número secuencial `TK-AAAA-XXXXXX`, hilo de mensajes, notas internas y cambio de estado.
- Sesiones y datos persistidos en MongoDB.

## Estructura del frontend

```
src/
├── index.js                 # Express, sesiones, páginas estáticas y montaje de la API
├── api/
│   ├── auth.routes.js       # /api/auth (login, logout, session)
│   ├── tienda.routes.js     # /api/tienda (catálogo, carrito, checkout, pedidos)
│   ├── admin.routes.js      # /api/admin (métricas y gestión de pedidos)
│   ├── social.routes.js     # /api/comunidad, /api/soporte y /api/perfil
│   └── middlewares.js       # Guardas JSON y manejo de ErrorNegocio
├── routes/
│   └── index.routes.js      # CRUD genérico /api/<coleccion>
├── web/
│   ├── auth.js              # Autenticación, sesión y permisos
│   ├── passwords.js         # bcrypt + contraseña demo
│   ├── errores.js           # ErrorNegocio (mensaje + status)
│   ├── queries.js           # Consultas de comunidad y postventa
│   ├── socialService.js     # Reacciones, comentarios, grupos, tickets
│   ├── shopQueries.js       # Catálogo, carrito, cupones y pedidos
│   ├── shopService.js       # Carrito, checkout, entrega y estados
│   └── helpers.js           # Decimales y paginación
└── public/
    ├── index.html           # redirige según la sesión
    ├── core/                # api.js, auth.js, plantilla.js, formato.js, arranque.js, dom.js
    ├── componentes/         # nav, toast, tarjetas, filas y burbujas (html + js)
    ├── paginas/             # una carpeta por página (html + js + css)
    └── css/                 # base.css y componentes.css (estilos compartidos)
```

---

# API REST

Base: `/api/<coleccion>`. Todas las colecciones exponen el mismo CRUD:

| Método | Ruta | Acción |
| --- | --- | --- |
| GET | `/api/<coleccion>` | Listar documentos |
| GET | `/api/<coleccion>/:id` | Obtener uno por id |
| POST | `/api/<coleccion>` | Crear |
| PUT | `/api/<coleccion>/:id` | Actualizar |
| DELETE | `/api/<coleccion>/:id` | Eliminar |

Además: `GET /health` (estado de la app y la DB).

### Autenticación del frontend

El frontend estático usa su propia API JSON. La sesión sigue siendo la cookie `httpOnly` guardada en la colección `sesiones`.

| Método | Ruta | Acción |
| --- | --- | --- |
| `POST` | `/api/auth/login` | Inicia sesión. Devuelve `{ usuario, redirigir }` |
| `POST` | `/api/auth/logout` | Cierra la sesión |
| `GET` | `/api/auth/session` | Devuelve `{ usuario }`, o `{ usuario: null }` sin sesión |

```bash
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"beatriz.peralta@correo-demo.com","clave":"123456","tipo":"cliente"}'
```

La respuesta del usuario nunca incluye `password_hash`. `GET /api/usuarios` también lo excluye.

### Tienda

| Método | Ruta | Acción |
| --- | --- | --- |
| `GET` | `/api/tienda/catalogo` | Catálogo con `q`, `categoria`, `orden`, `pagina` |
| `GET` | `/api/tienda/categorias` | Categorías activas |
| `GET` | `/api/tienda/productos/:slug` | Producto, variantes, reseñas y relacionados |
| `GET` | `/api/tienda/carrito` | Carrito, totales, cupón y direcciones |
| `POST` | `/api/tienda/carrito/items` | Agregar `{ id_variante, cantidad }` |
| `PATCH` | `/api/tienda/carrito/items/:id` | Cambiar cantidad |
| `DELETE` | `/api/tienda/carrito/items/:id` | Quitar presentación |
| `DELETE` | `/api/tienda/carrito` | Vaciar carrito |
| `POST` | `/api/tienda/carrito/cupon` | Aplicar `{ codigo }` |
| `DELETE` | `/api/tienda/carrito/cupon` | Quitar cupón |
| `POST` | `/api/tienda/checkout` | Crear el pedido como `PAGADO` |
| `GET` | `/api/tienda/pedidos` | Pedidos del usuario |
| `GET` | `/api/tienda/pedidos/:id` | Detalle (404 si no es propio) |
| `POST` | `/api/tienda/pedidos/:id/entregar` | Confirmar recepción |
| `POST` | `/api/tienda/pedidos/:id/reordenar` | Volver a comprar |

### Administración

| Método | Ruta | Permiso |
| --- | --- | --- |
| `GET` | `/api/admin/metricas` | Administrador |
| `GET` | `/api/admin/pedidos` | `pedidos.ver` |
| `PATCH` | `/api/admin/pedidos/:id/estado` | `pedidos.actualizar_estado` |

Todos los endpoints de la tienda exigen sesión, igual que el frontend anterior. Códigos de respuesta: `401` sin sesión, `403` sin permiso, `404` no existe o no te pertenece, `409` stock insuficiente o estado no permitido.

### Comunidad

| Método | Ruta | Acción |
| --- | --- | --- |
| `GET` | `/api/comunidad/feed` | Feed con `tab` y `pagina` |
| `GET` | `/api/comunidad/publicaciones/:id` | Publicación con comentarios |
| `POST` | `/api/comunidad/publicaciones` | Crear publicación o reseña |
| `POST` | `/api/comunidad/publicaciones/:id/comentarios` | Comentar |
| `POST` | `/api/comunidad/publicaciones/:id/reacciones` | Reaccionar (crear, cambiar o quitar) |
| `POST` | `/api/comunidad/comentarios/:id/reacciones` | Reaccionar a un comentario |
| `GET` | `/api/comunidad/grupos` | Grupos y membresías |
| `GET` | `/api/comunidad/grupos/:slug` | Detalle del grupo |
| `POST` | `/api/comunidad/grupos/:id/unirse` | Unirse al grupo |
| `POST` | `/api/comunidad/grupos/:id/salir` | Salir del grupo |
| `GET` | `/api/comunidad/notificaciones` | Bandeja de notificaciones |
| `POST` | `/api/comunidad/notificaciones/:id/leer` | Marcar una como leída |
| `POST` | `/api/comunidad/notificaciones/leer-todas` | Marcar todas como leídas |
| `GET` | `/api/comunidad/resenas` | Reseñas con filtros de producto y calificación |

### Soporte y perfil

| Método | Ruta | Acción |
| --- | --- | --- |
| `GET` | `/api/soporte` | Tickets propios (todos para staff) |
| `POST` | `/api/soporte` | Crear ticket |
| `GET` | `/api/soporte/:id` | Hilo del ticket |
| `POST` | `/api/soporte/:id/mensajes` | Responder |
| `PATCH` | `/api/soporte/:id/estado` | Cambiar estado (solo staff) |
| `GET` | `/api/perfil` | Perfil propio |
| `GET` | `/api/perfil/:id` | Perfil público |

Las rutas de comunidad, soporte y perfil viven en prefijos propios para no chocar con el CRUD genérico (`/api/publicaciones`, `/api/notificaciones`, `/api/resenas`).

### Colecciones y tipo de `_id`

| `_id` numérico | `_id` ObjectId |
| --- | --- |
| roles, categorias, marcas, cupones, usuarios, productos, pedidos, resenas | publicaciones, comentarios, reacciones, grupos, miembros_grupo, notificaciones, tickets_soporte, mensajes_ticket |

- En colecciones con `_id` numérico, el `POST` calcula el siguiente entero automáticamente.
- En colecciones con `_id` ObjectId, el `_id` lo genera MongoDB.
- La colección `sesiones` la administra `connect-mongo` y no forma parte del modelo de datos.

### Ejemplos

```bash
curl http://localhost:5000/api/productos
curl http://localhost:5000/api/productos/1

curl -X POST http://localhost:5000/api/categorias \
  -H "Content-Type: application/json" \
  -d "{\"nombre\":\"Postres\",\"slug\":\"postres\",\"descripcion\":\"Dulces\",\"activo\":true}"

curl -X PUT http://localhost:5000/api/categorias/9 \
  -H "Content-Type: application/json" \
  -d "{\"activo\":false}"

curl -X DELETE http://localhost:5000/api/categorias/9
```
