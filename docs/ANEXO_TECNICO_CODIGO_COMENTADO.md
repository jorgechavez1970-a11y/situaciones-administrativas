# Anexo A
## Código comentado y guía de lectura técnica

### Aplicación STATUS
### Registro y Consulta de Novedades Administrativas Especiales

---

## Control documental

**Nombre del documento:** Anexo técnico comentado del código fuente de STATUS  
**Código interno sugerido:** AT-STATUS-001  
**Versión del documento:** 1.0  
**Estado:** Entrega formal  
**Clasificación sugerida:** Uso interno  
**Área emisora:** Desarrollo de software  
**Área receptora:** Área de Tecnología

### Historial de versiones del documento

| Versión | Fecha | Responsable | Descripción |
|---|---|---|---|
| 1.0 | 21/04/2026 | Desarrollo | Emisión inicial del anexo técnico comentado del código fuente. |

---

## 1. Propósito del anexo

Este anexo fue preparado para acompañar la entrega técnica del sistema y facilitar el entendimiento del código fuente por parte del equipo que reciba la solución.

No busca reproducir cada línea del proyecto, sino dejar una guía comentada, práctica y honesta sobre las piezas más importantes del código, el motivo de su existencia y las precauciones que vale la pena tener presentes cuando se intervenga el sistema.

La idea es que este documento sirva como el tipo de explicación que uno agradecería encontrar cuando recibe una aplicación que no desarrolló desde cero.

---

## 2. Lectura general del sistema

Si alguien va a entrar por primera vez al proyecto, mi recomendación es hacerlo en este orden:

1. `backend/app/main.py`
2. `backend/app/core/config.py`
3. `backend/app/api/router.py`
4. `backend/app/api/routes/`
5. `backend/app/services/`
6. `frontend/index.html`
7. `frontend/app.js`
8. `frontend/super_pages.js`
9. `frontend/nginx.conf`
10. `deploy/linux/docker-compose.prod.yml`

Ese recorrido permite entender primero cómo arranca el backend, luego cómo se autorizan las operaciones, después cómo consume la API el frontend, y finalmente cómo se publica todo en servidor.

---

## 3. Backend comentado

### 3.1 `backend/app/main.py`

Este archivo es el arranque real de la aplicación.

Qué hace:

- carga configuración,
- valida que el entorno sea coherente,
- crea tablas si no existen,
- ejecuta migraciones de compatibilidad,
- garantiza bootstrap de catálogo y roles,
- registra CORS,
- aplica `TrustedHostMiddleware`,
- publica `/health`.

Cómo leerlo:

- Lo primero que vale revisar es `settings.validate_runtime_settings()`, porque ahí quedó concentrada la defensa para evitar configuraciones inseguras en producción.
- El `lifespan` se usa para inicialización controlada del sistema.
- No hay lógica de negocio aquí; el objetivo de este archivo es arrancar de forma segura.

Comentario de mantenedor:

> Si algo falla al levantar en producción, este es uno de los primeros archivos que revisaría, porque aquí convergen entorno, base de datos, middleware y bootstrap.

---

### 3.2 `backend/app/core/config.py`

Este módulo define la configuración central del backend.

Qué concentra:

- nombre de aplicación,
- ambiente (`dev` o `prod`),
- `SECRET_KEY`,
- expiración del token,
- base de datos,
- CORS,
- hosts confiables,
- bootstrap de superadministrador.

Qué tiene de importante:

- La validación de producción evita levantar el backend con una clave débil.
- Obliga a definir `TRUSTED_HOSTS`.
- Evita bootstrap parcial de superadministrador.
- Permite credencial temporal en desarrollo sin forzarla en producción.

Comentario de mantenedor:

> Este archivo se volvió especialmente importante cuando el sistema se publicó detrás del WAF. Una configuración correcta de `TRUSTED_HOSTS` y `CORS_ORIGINS` no es un detalle menor: si se omite, la aplicación puede “verse arriba” y aun así fallar en login o en consumo de API.

---

### 3.3 `backend/app/core/security.py`

Aquí está la base de autenticación.

Qué hace:

- verifica contraseñas,
- genera hashes,
- crea JWT con algoritmo HS256.

Comentario de mantenedor:

> Está pensado para ser simple y claro. Si en el futuro se cambia la estrategia de autenticación, este sería uno de los puntos más sensibles del sistema.

---

### 3.4 `backend/app/core/deps.py`

Este archivo resuelve el usuario autenticado desde el token y expone validadores de rol.

Qué hace:

- extrae el token bearer,
- lo decodifica,
- busca el usuario activo,
- expone `require_roles(...)`.

Comentario de mantenedor:

> En FastAPI, este archivo cumple el papel de portero. Si algo “misteriosamente” devuelve 401 o 403, normalmente el origen está aquí o en las rutas que invocan `get_current_user` o `require_roles`.

---

### 3.5 `backend/app/api/router.py`

Este archivo es breve, pero útil como mapa.

Agrupa los routers:

- autenticación,
- catálogo,
- usuarios,
- permisos,
- situaciones,
- auditoría.

Comentario de mantenedor:

> Es el archivo adecuado para entender el “menú” de la API sin entrar todavía a cada módulo.

---

## 4. Rutas principales comentadas

### 4.1 `auth.py`

La autenticación se resolvió de forma directa:

- recibe usuario y contraseña,
- busca usuario activo,
- verifica hash,
- emite token con rol.

Comentario de mantenedor:

> Aquí el comportamiento debe ser predecible y sobrio. No conviene sobrecargar esta ruta con lógica de negocio adicional.

---

### 4.2 `users.py`

Este módulo concentra la administración de cuentas.

Incluye:

- creación de usuarios,
- reseteo de contraseña,
- consulta de usuarios,
- activación/inactivación,
- cambio de rol,
- cambio de contraseña del usuario autenticado,
- eliminación de usuarios.

Detalles importantes:

- No permite crear superadministradores por operación normal.
- Valida fortaleza de contraseña.
- Impide que un usuario se autoinhabilite o se cambie a sí mismo el rol cuando no corresponde.
- Registra auditoría.

Comentario de mantenedor:

> Este archivo cruza seguridad, gobierno de usuarios y auditoría. Cuando se hagan cambios aquí, hay que pensar siempre en el impacto funcional y en la trazabilidad.

---

### 4.3 `permissions.py`

Maneja la autorización granular por Situación Administrativa Especial.

Incluye:

- asignación de permisos a un usuario,
- consulta de permisos de un usuario,
- consulta de permisos propios.

Detalle importante:

- El administrador solo puede asignar permisos a usuarios de rol `usuario`.
- Cada asignación reemplaza la matriz previa del usuario.

Comentario de mantenedor:

> En la práctica, este módulo es el que vuelve realmente útil el rol administrador. Sin esta tabla intermedia, la seguridad sería demasiado gruesa.

---

### 4.4 `situations.py`

Es el módulo más grande porque concentra la lógica principal del negocio.

Incluye:

- consulta general,
- búsqueda por cédula,
- consulta por id,
- creación,
- actualización,
- eliminación,
- búsqueda masiva por lista de cédulas,
- búsqueda por Excel,
- vista previa de importación,
- importación masiva.

Aspectos importantes:

- Normaliza búsquedas por texto.
- Soporta filtros por nombres, apellidos, fechas y situación.
- Restringe al superadministrador de los flujos operativos normales.
- Controla conflictos de identidad por cédula.
- Exige motivo para actualizar o eliminar.
- Propaga cambios de identidad en registros hermanos cuando corresponde.

Comentario de mantenedor:

> Si el sistema tiene un “núcleo”, es este archivo. Cualquier cambio aquí debe probarse con mucho cuidado porque toca reglas de negocio, autorización, consistencia de identidad y auditoría.

---

### 4.5 `audit.py`

Este módulo expone la consulta de trazabilidad.

Está deliberadamente restringido al superadministrador.

Comentario de mantenedor:

> Conviene mantener este módulo simple. La auditoría pierde valor cuando se mezcla con demasiada lógica adicional.

---

## 5. Servicios comentados

### 5.1 `bootstrap.py`

Su función es garantizar que existan:

- roles base,
- catálogo base,
- eventualmente un superadministrador inicial.

Comentario de mantenedor:

> Este archivo es útil para una base vacía, pero en producción no debe convertirse en una fuente de credenciales persistentes conocidas. Por eso el bootstrap quedó condicionado por la configuración del entorno.

---

### 5.2 `permissions.py`

Este servicio resuelve si un usuario puede ejecutar una acción sobre una situación determinada.

Comentario de mantenedor:

> Está bien que sea explícito y no “inteligente”. En seguridad prefiero una lógica clara a una demasiado sofisticada.

---

### 5.3 `excel_service.py`

Se encarga de validar y convertir el archivo Excel a una estructura segura para el backend.

Responsabilidades:

- validar tipo de archivo,
- validar encabezados,
- validar obligatoriedad,
- validar fechas,
- validar consistencia interna por cédula,
- devolver filas normalizadas.

Comentario de mantenedor:

> Es uno de esos módulos donde conviene ser más estricto que flexible. Cuando un archivo entra mal y pasa silenciosamente, el problema termina siempre en la base de datos.

---

## 6. Modelo de datos comentado

### 6.1 `User`

Representa una cuenta del sistema.

Campos relevantes:

- `username`
- `password_hash`
- `role_id`
- `is_active`
- `force_password_change`
- `created_at`

Comentario de mantenedor:

> El campo `force_password_change` fue útil para obligar a rotar contraseñas temporales sin introducir una complejidad adicional de flujos.

---

### 6.2 `UserSituationPermission`

Representa la matriz de permisos por usuario y situación.

Campos:

- `user_id`
- `situacion_id`
- `can_view`
- `can_create`
- `can_update`
- `can_delete`

Comentario de mantenedor:

> Esta tabla es la que hace realmente fina la autorización. Merece mucho respeto en mantenimiento porque cualquier simplificación mal hecha puede abrir acceso de más o bloquear operación legítima.

---

### 6.3 `SituacionAdministrativa`

Es la tabla núcleo del sistema.

Contiene:

- cédula,
- apellidos,
- nombres,
- fecha de solicitud,
- fecha de terminación,
- situación administrativa especial,
- observaciones,
- soportes faltantes,
- seguimiento.

Comentario de mantenedor:

> Aquí vive la información del negocio. Cualquier cambio estructural debe coordinarse con cuidado entre SQL, modelos ORM, esquemas Pydantic y frontend.

---

### 6.4 `AuditLog`

Representa la huella de las operaciones importantes.

Comentario de mantenedor:

> Si en algún momento se requiere una investigación funcional, esta tabla debería ser uno de los primeros lugares a consultar.

---

## 7. Frontend comentado

### 7.1 `frontend/index.html`

Es la portada principal del sistema.

Qué hace:

- presenta login,
- define la estructura visual de la portada,
- hospeda las secciones del flujo general,
- muestra menú interno según rol.

Comentario de mantenedor:

> Este archivo sufrió varias iteraciones porque conviven diferentes estados de navegación y porque hubo que adaptarlo a publicación bajo `/status/`.

---

### 7.2 `frontend/app.js`

Es el archivo más importante del frontend general.

Qué resuelve:

- cálculo de base path,
- cálculo de base API,
- login,
- sesión,
- navegación interna,
- búsquedas,
- CRUD,
- alertas,
- exportación y paginación,
- consumo de servicios.

Comentario de mantenedor:

> Es un archivo extenso porque concentra bastante comportamiento de la aplicación principal. No sería el ideal de modularidad teórica, pero sí deja toda la lógica operativa principal en un punto fácil de ubicar.

---

### 7.3 `frontend/super_pages.js`

Centraliza la lógica de las pantallas internas del superadministrador.

Incluye:

- validación de sesión,
- cierre de sesión,
- gestión de usuarios,
- reseteo de contraseña,
- carga masiva,
- auditoría.

Comentario de mantenedor:

> Haber separado esto del `app.js` principal ayudó mucho a estabilizar la navegación del superadministrador, sobre todo cuando las páginas se publican dentro de `/status/`.

---

### 7.4 `frontend/nginx.conf`

Es una pieza muy importante del despliegue.

Qué resuelve:

- publicación bajo `/status/`,
- publicación de recursos estáticos,
- proxy inverso a `/status/api/`,
- encabezados de seguridad.

Comentario de mantenedor:

> Este archivo parece pequeño, pero tuvo un impacto enorme en la estabilidad del despliegue real. Un upstream mal nombrado o una subruta mal resuelta aquí puede dejar la aplicación “visible” pero no funcional.

---

## 8. Despliegue comentado

### 8.1 `deploy/linux/docker-compose.prod.yml`

Es la definición principal del entorno productivo Linux.

Qué declara:

- PostgreSQL con volumen persistente,
- backend con variables de entorno,
- frontend con publicación del puerto web,
- healthchecks,
- dependencias por estado saludable.

Comentario de mantenedor:

> Este archivo es el contrato de infraestructura mínima del sistema. Antes de cambiarlo, hay que entender muy bien cómo afecta puertos, volúmenes, nombres de servicio y conectividad entre contenedores.

---

### 8.2 Sobre la publicación real

Durante la salida a producción se confirmó algo importante: el entorno tenía una convivencia de stacks viejos y nuevos, y la base con información real estaba asociada al stack correcto de producción, no al entorno heredado.

Comentario de mantenedor:

> En una aplicación institucional con datos reales, el despliegue no debe asumirse como “subir y ya”. Validar qué contenedor sirve tráfico y qué contenedor contiene la base verdadera fue una parte crítica del cierre exitoso.

---

## 9. Inventario técnico mínimo sugerido para mantenimiento

Para un mantenimiento seguro del sistema, recomiendo que el equipo receptor identifique y preserve al menos estos elementos:

1. Variables efectivas de entorno del backend y frontend.
2. Definición del `docker-compose` productivo.
3. Archivo `nginx.conf` activo.
4. Scripts SQL de esquema y compatibilidad.
5. Rutas principales del backend.
6. Evidencia de validaciones funcionales mínimas de despliegue.
7. Procedimiento de respaldo previo a cambios.

---

## 10. Notas finales para quien reciba el código

1. Leer primero el backend y luego el frontend.
2. No asumir que la documentación antigua del repo describe exactamente el comportamiento actual.
3. Cualquier cambio en despliegue debe revisar juntos:
   - `frontend/nginx.conf`
   - `deploy/linux/docker-compose.prod.yml`
   - `.env.prod`
4. Antes de tocar carga masiva, revisar tanto `preview` como `import`.
5. Antes de tocar seguridad, revisar al tiempo:
   - `config.py`
   - `security.py`
   - `deps.py`
   - configuración del WAF o reverse proxy

---

## 11. Espacio sugerido para observaciones del receptor

**Observaciones técnicas del área que recibe:**

____________________________________________________________________

____________________________________________________________________

____________________________________________________________________

____________________________________________________________________

---

## 12. Firmas de revisión y recibo

### Elaboró

**Nombre:** ________________________________________  
**Cargo / Rol:** Desarrollo de software  
**Firma:** _________________________________________  
**Fecha:** _________________________________________

### Revisó / Recibió

**Nombre:** ________________________________________  
**Cargo / Rol:** Área de Tecnología  
**Firma:** _________________________________________  
**Fecha:** _________________________________________

---

## 13. Cierre del anexo

El código quedó estructurado de forma suficientemente clara para ser mantenido por un equipo técnico que conozca Python, FastAPI, JavaScript y Docker, pero como ocurre con cualquier sistema que ya pasó por ajustes reales de despliegue, hay piezas que merecen especial respeto: autenticación, subruta `/status/`, carga masiva, permisos y entorno productivo.

Si alguien nuevo tiene que continuar este sistema, mi consejo práctico sería:

- primero entender el flujo completo,
- después tocar configuración,
- luego intervenir módulos aislados,
- y dejar cualquier cambio en importación, seguridad o despliegue para momentos con respaldo y validación.

Ese enfoque probablemente ahorrará tiempo, retrabajo y sustos innecesarios.
