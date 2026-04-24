# Documento de Entrega Técnica

## Aplicación STATUS
### Registro y Consulta de Novedades Administrativas Especiales

**Proyecto:** Aplicación web STATUS  
**Área receptora:** Área de Tecnología  
**Rol que entrega:** Desarrollo de software  
**Fecha:** 21 de abril de 2026

---

## Control documental

**Nombre del documento:** Entrega técnica de la aplicación STATUS  
**Código interno sugerido:** ET-STATUS-001  
**Versión del documento:** 1.0  
**Estado:** Entrega formal  
**Clasificación sugerida:** Uso interno  
**Área emisora:** Desarrollo de software  
**Área receptora:** Área de Tecnología  
**Medio de entrega:** Repositorio de código, documentación técnica y despliegue operativo en servidor

### Historial de versiones del documento

| Versión | Fecha | Responsable | Descripción |
|---|---|---|---|
| 1.0 | 21/04/2026 | Desarrollo | Emisión inicial del documento de entrega técnica de la aplicación STATUS. |

---

## 1. Propósito del documento

El presente documento tiene como propósito formalizar la entrega técnica de la aplicación **STATUS - Registro y Consulta de Novedades Administrativas Especiales**, desarrollada para soportar el registro, consulta, control de acceso, auditoría y carga masiva de información relacionada con novedades administrativas especiales.

La intención de esta entrega es dejar a disposición del Área de Tecnología una visión completa y ordenada del sistema: su arquitectura, su funcionamiento, las decisiones técnicas relevantes, la estructura de datos, el mecanismo de despliegue, las consideraciones de seguridad y los lineamientos mínimos de operación y mantenimiento.

Este documento fue redactado desde la perspectiva del equipo de desarrollo, buscando no solo describir componentes, sino también dejar contexto útil para la continuidad operativa y técnica del sistema.

---

## 2. Resumen ejecutivo

La aplicación STATUS fue construida como una solución web de arquitectura separada por capas, compuesta por un **frontend estático** en HTML, CSS y JavaScript, un **backend API REST** desarrollado en Python con FastAPI, y una **base de datos PostgreSQL** para persistencia transaccional.

El sistema implementa autenticación mediante **JWT**, control de acceso por **roles**, autorización granular por **Situación Administrativa Especial**, auditoría de operaciones críticas y un mecanismo de **carga masiva incremental desde archivo Excel**, diseñado para agregar registros y resolver conflictos de identidad sin reemplazar la base de datos existente.

Durante el proceso de ajuste final se fortaleció además la publicación del aplicativo bajo la subruta:

`/status/`

y su exposición detrás de WAF a través de:

`https://apps.procuraduria.gov.co/status/`

La salida a producción se realizó preservando la base de datos existente, sin reprovisionamiento ni reinicialización de información, debido a que el entorno ya contaba con más de 17.000 registros y una base de usuarios operativa.

---

## 3. Alcance funcional de la solución

La aplicación cubre los siguientes procesos:

1. Autenticación de usuarios.
2. Cambio obligatorio de contraseña cuando aplica.
3. Gestión de usuarios por parte del superadministrador.
4. Asignación de permisos por parte del administrador.
5. Consulta individual y masiva de registros.
6. Búsqueda avanzada por múltiples criterios.
7. Creación, actualización y eliminación de registros, de acuerdo con permisos.
8. Visualización de alertas de vencimiento de fecha de terminación.
9. Carga masiva de información desde archivo Excel.
10. Auditoría de operaciones relevantes del sistema.

---

## 4. Arquitectura general de la solución

La solución fue implementada con una arquitectura de tres capas:

### 4.1 Capa de presentación

Implementada en:

- HTML
- CSS
- JavaScript puro
- Nginx como servidor web y reverse proxy

Esta capa contiene la experiencia de usuario, los formularios, la navegación interna, la interacción con los servicios backend y la publicación del aplicativo bajo la subruta `/status/`.

### 4.2 Capa de servicios

Implementada en:

- Python 3.11
- FastAPI
- SQLAlchemy
- Pydantic
- Passlib / bcrypt
- python-jose

Esta capa concentra la lógica de negocio, la autenticación, el control de acceso, la validación de reglas, el procesamiento de archivos Excel y la exposición de la API REST.

### 4.3 Capa de persistencia

Implementada en:

- PostgreSQL 16

Esta capa almacena usuarios, roles, catálogo de situaciones administrativas, registros de novedades, permisos granulares y trazabilidad de auditoría.

### 4.4 Contenerización y despliegue

La solución se encuentra preparada para ejecución mediante:

- Docker
- Docker Compose

En el despliegue Linux se utilizan tres servicios principales:

- `postgres`
- `backend`
- `frontend`

---

## 5. Estructura física del proyecto

La estructura del repositorio quedó organizada de la siguiente manera:

- `backend/`: API REST, modelos, servicios, seguridad, pruebas y scripts SQL.
- `frontend/`: cliente web estático, estilos, navegación y páginas del superadministrador.
- `imagenes/`: recursos gráficos usados en la publicación del frontend.
- `deploy/linux/`: archivos de despliegue para servidor Linux.
- `docs/`: documentación complementaria.
- `docker-compose.yml`: stack local completo.

Componentes especialmente relevantes:

- `backend/app/main.py`
- `backend/app/core/config.py`
- `backend/app/api/routes/`
- `backend/app/services/`
- `backend/sql/schema_completo.sql`
- `frontend/index.html`
- `frontend/app.js`
- `frontend/super_pages.js`
- `frontend/nginx.conf`
- `deploy/linux/docker-compose.prod.yml`

---

## 6. Descripción del frontend

### 6.1 Tecnología adoptada

El frontend fue desarrollado en **HTML, CSS y JavaScript puro**, sin frameworks de frontend como React, Angular o Vue. Esta decisión buscó mantener una solución ligera, fácilmente desplegable y sencilla de mantener en entornos institucionales con requerimientos de publicación controlada.

### 6.2 Componentes principales del frontend

El cliente web se divide en dos grupos funcionales:

1. **Portada y operación general**
   - Archivo principal: `frontend/index.html`
   - Lógica asociada: `frontend/app.js`

2. **Páginas internas del superadministrador**
   - `frontend/super_users.html`
   - `frontend/super_upload.html`
   - `frontend/super_audit.html`
   - Lógica compartida: `frontend/super_pages.js`

### 6.3 Funcionalidades del frontend

Entre las funciones principales implementadas se encuentran:

- Formulario de autenticación.
- Gestión del estado de sesión en `sessionStorage`.
- Redirección controlada entre portada y páginas internas.
- Resolución automática de la base del aplicativo (`/status/`).
- Resolución automática de la base de API (`/status/api/` cuando aplica).
- Consumo de endpoints REST mediante `fetch`.
- Presentación de resultados tabulares.
- Búsqueda avanzada.
- Consulta masiva por archivo Excel.
- Gestión de usuarios y permisos.
- Carga masiva de información.
- Visualización de auditoría.
- Alertas de vencimiento de fecha de terminación.

### 6.4 Publicación bajo subruta

Un ajuste importante del frontend fue su adaptación para operar correctamente bajo la subruta:

`/status/`

Esto implicó:

- Resolver correctamente navegación interna.
- Publicar imágenes bajo `/status/imagenes/`.
- Encaminamiento de llamadas de API hacia `/status/api/`.
- Compatibilidad con publicación detrás de WAF.

### 6.5 Nginx del frontend

El frontend se sirve por Nginx y cumple dos funciones:

1. Publicación del contenido estático.
2. Reverse proxy hacia el backend para la ruta `/status/api/`.

Adicionalmente se configuraron encabezados de seguridad básicos:

- `X-Content-Type-Options`
- `Referrer-Policy`
- `X-Frame-Options`
- ocultamiento de `server_tokens`

---

## 7. Descripción del backend

### 7.1 Tecnología adoptada

El backend fue construido en **Python con FastAPI**, apoyado en SQLAlchemy para la capa ORM, Pydantic para validaciones y serialización, y PostgreSQL como motor de persistencia.

### 7.2 Punto de entrada

El ingreso principal del backend se encuentra en:

`backend/app/main.py`

En este módulo se realiza:

- creación de la aplicación FastAPI,
- registro de middleware,
- inclusión del router principal,
- creación de tablas,
- migraciones de compatibilidad,
- bootstrap de roles y catálogos,
- publicación del endpoint de salud `/health`.

### 7.3 Router principal

La API expone su funcionalidad bajo el prefijo:

`/api`

Rutas principales:

- `auth`
- `catalog`
- `users`
- `permissions`
- `situaciones`
- `audit`

### 7.4 Seguridad implementada

El backend usa:

- **JWT** para autenticación,
- **bcrypt** para hash de contraseñas,
- validación de sesiones mediante token,
- middleware `TrustedHostMiddleware` para restringir hosts válidos en producción,
- política CORS configurable,
- endurecimiento de entorno productivo mediante validación de variables críticas.

### 7.5 Validaciones de entorno en producción

El backend incluye validaciones explícitas para el entorno productivo, entre ellas:

- `SECRET_KEY` segura y suficientemente larga.
- `TRUSTED_HOSTS` definido de forma explícita.
- control sobre bootstrap de superadministrador.
- rechazo de configuraciones inseguras o incompletas.

Estas validaciones fueron importantes para estabilizar la publicación detrás del dominio institucional y el WAF.

---

## 8. Modelo de seguridad y control de acceso

### 8.1 Roles implementados

El sistema trabaja con tres roles:

1. `usuario`
2. `administrador`
3. `superadministrador`

### 8.2 Responsabilidades por rol

**Usuario**

- Consulta información según permisos asignados.
- Puede visualizar únicamente las Situaciones Administrativas Especiales autorizadas.

**Administrador**

- Asigna permisos por situación a usuarios de rol `usuario`.
- Consulta usuarios.
- Puede operar sobre registros conforme a la lógica del sistema.

**Superadministrador**

- Gestiona usuarios.
- Habilita e inhabilita cuentas.
- Cambia roles.
- Ejecuta carga masiva.
- Consulta auditoría.
- No tiene acceso a la gestión operativa normal de registros, por diseño.

### 8.3 Permisos granulares

Los permisos por usuario se asignan por cada Situación Administrativa Especial y por acción:

- ver
- crear
- actualizar
- eliminar

Este modelo permite segmentar el acceso con granularidad funcional sin necesidad de multiplicar roles.

---

## 9. Base de datos

### 9.1 Motor de base de datos

La base de datos utilizada es **PostgreSQL 16**.

### 9.2 Tablas principales

El esquema contempla, entre otras, las siguientes tablas:

1. `roles`
2. `users`
3. `situaciones_catalogo`
4. `situaciones_administrativas`
5. `user_situation_permissions`
6. `audit_logs`

### 9.3 Descripción de las tablas

**roles**

Almacena los tipos de rol del sistema.

**users**

Almacena las cuentas de usuario, hash de contraseña, rol, estado, obligatoriedad de cambio de contraseña y fecha de creación.

**situaciones_catalogo**

Almacena el catálogo cerrado de Situaciones Administrativas Especiales permitidas por el sistema.

**situaciones_administrativas**

Tabla principal del negocio. Contiene la información de las novedades registradas, incluyendo cédula, nombres, apellidos, fechas, observaciones, soportes faltantes y seguimiento.

**user_situation_permissions**

Tabla de permisos granulares por usuario y situación.

**audit_logs**

Tabla de trazabilidad del sistema.

### 9.4 Índices relevantes

El esquema incluye índices para campos de consulta frecuente, entre ellos:

- cédula
- nombres
- apellidos
- fecha de solicitud
- situación administrativa especial
- actor de auditoría
- fecha de auditoría

### 9.5 Consideración importante sobre nombres heredados

En el proceso de evolución del sistema se encontró una herencia de nombres de columnas con codificación inconsistente en algunos contextos antiguos. El backend actual incluye lógica de compatibilidad para operar adecuadamente y conservar continuidad sobre bases existentes.

---

## 10. Reglas de negocio relevantes

### 10.1 Validaciones de registro

El backend valida:

- campos obligatorios,
- catálogo de situación permitido,
- consistencia de fechas,
- consistencia de identidad por cédula,
- motivos obligatorios para actualización y eliminación,
- autorización por rol y permiso.

### 10.2 Control de identidad por cédula

Cuando una cédula ya existe con datos personales distintos, el sistema no unifica de forma silenciosa. En operaciones individuales y masivas se aplica validación explícita para evitar inconsistencias sobre nombres y apellidos.

### 10.3 Propagación controlada de identidad

En actualizaciones individuales, si se modifica la identidad asociada a una cédula, el sistema puede propagar ese cambio a los registros hermanos de la misma cédula para mantener coherencia.

### 10.4 Restricción al superadministrador

El superadministrador fue restringido de forma intencional para que no utilice los flujos operativos normales de consulta y gestión de registros. Su rol se orienta a gobierno, control, auditoría y administración de usuarios.

---

## 11. Carga masiva de información desde archivo

### 11.1 Comportamiento funcional real

Es importante dejar esta aclaración de forma expresa:

La funcionalidad de **Carga Masiva de Información desde Archivo** **no reemplaza la base de datos**. El comportamiento implementado es de **importación incremental**, con resolución de conflictos de identidad por cédula.

### 11.2 Flujo implementado

El flujo actual se compone de dos etapas:

1. **Vista previa**
   - Endpoint: `/api/situaciones/import-from-excel/preview`
   - Analiza el archivo.
   - Cuenta filas.
   - Detecta cédulas nuevas.
   - Detecta cédulas existentes.
   - Identifica conflictos de identidad.

2. **Importación**
   - Endpoint: `/api/situaciones/import-from-excel`
   - Exige confirmación explícita.
   - Requiere resolución de conflictos detectados.
   - Inserta los nuevos registros.
   - Actualiza identidades existentes cuando así se determine.
   - Registra auditoría de la operación.

### 11.3 Validaciones aplicadas al archivo Excel

Se validan, entre otros:

- tipo de archivo,
- encabezados exactos de la plantilla,
- cédula numérica,
- obligatoriedad de campos,
- formato de fechas,
- fechas no posteriores a la fecha actual en solicitud,
- consistencia de identidad por cédula dentro del propio archivo,
- pertenencia al catálogo oficial de situaciones.

### 11.4 Resultado esperado de la importación

El sistema devuelve:

- total de filas procesadas,
- registros insertados,
- registros existentes actualizados,
- conflictos resueltos,
- estrategias aplicadas,
- cédulas unificadas,
- resumen textual de auditoría.

---

## 12. Auditoría y trazabilidad

La aplicación registra eventos de auditoría para operaciones críticas del sistema.

Acciones auditadas:

- `INSERT`
- `UPDATE`
- `DELETE`
- `MASS_IMPORT`

Cada evento de auditoría puede almacenar:

- usuario actor,
- acción,
- entidad afectada,
- identificador lógico,
- detalle de la operación,
- fecha y hora de ejecución.

La auditoría está disponible únicamente para el superadministrador.

---

## 13. Descripción de despliegue en servidor

### 13.1 Esquema de despliegue

El despliegue productivo fue preparado para Linux mediante:

`deploy/linux/docker-compose.prod.yml`

Servicios declarados:

- `postgres`
- `backend`
- `frontend`

### 13.2 Variables de entorno

La publicación productiva depende de variables de entorno externas, entre ellas:

- `APP_NAME`
- `ENV`
- `SECRET_KEY`
- `ACCESS_TOKEN_EXPIRE_MINUTES`
- `TRUSTED_HOSTS`
- `POSTGRES_DB`
- `POSTGRES_USER`
- `POSTGRES_PASSWORD`
- `BACKEND_HOST_PORT`
- `FRONTEND_HOST_PORT`
- `CORS_ORIGINS`
- `DEFAULT_SUPERADMIN_USERNAME`
- `DEFAULT_SUPERADMIN_PASSWORD`

### 13.3 Publicación bajo WAF y subruta

El aplicativo quedó alineado para ser publicado bajo:

`https://apps.procuraduria.gov.co/status/`

Puntos clave ajustados:

- frontend servido bajo `/status/`,
- imágenes publicadas bajo `/status/imagenes/`,
- API consumida vía `/status/api/`,
- navegación interna y retorno al login compatibles con subruta,
- backend validando host institucional mediante `TRUSTED_HOSTS`.

### 13.4 Preservación de la base de datos existente

Durante la salida a producción se tomó la decisión explícita de **no recrear ni reinicializar la base de datos**, dado que el entorno ya contaba con información institucional y usuarios operativos.

La actualización se realizó:

- conservando PostgreSQL productivo existente,
- reemplazando código de frontend y backend,
- reconstruyendo contenedores de aplicación,
- manteniendo intacto el volumen de datos.

### 13.5 Práctica operativa recomendada

Para futuras actualizaciones se recomienda repetir el mismo enfoque:

1. realizar respaldo,
2. copiar código,
3. reconstruir frontend y backend,
4. no eliminar volúmenes de PostgreSQL,
5. validar con smoke tests,
6. ejecutar rollback solo si resulta estrictamente necesario.

---

## 14. Validaciones realizadas antes de cierre de entrega

Dentro del proceso de estabilización y publicación se verificó, entre otros aspectos:

- respuesta del healthcheck del backend,
- login de superadministrador,
- carga del frontend bajo `/status/`,
- carga de recursos estáticos,
- resolución de imágenes bajo `/status/imagenes/`,
- acceso a páginas internas del superadministrador,
- consumo de API bajo `/status/api/`,
- funcionamiento de login detrás del dominio institucional,
- compatibilidad con publicación detrás de WAF,
- preservación de la base de datos existente.

---

## 15. Entregables puestos a disposición

Como parte de la entrega técnica se ponen a disposición del Área de Tecnología los siguientes componentes:

1. Código fuente del frontend.
2. Código fuente del backend.
3. Scripts SQL de estructura base y compatibilidad.
4. Archivos de despliegue para Linux con Docker Compose.
5. Recursos estáticos e imágenes del sistema.
6. Documentación general del proyecto.
7. Documento de entrega técnica.
8. Anexo técnico comentado del código.

### Relación de entregables

| Entregable | Ubicación referencial | Observación |
|---|---|---|
| Frontend web | `frontend/` | Cliente estático HTML/CSS/JS publicado bajo `/status/`. |
| Backend API | `backend/app/` | API REST en FastAPI con seguridad, permisos y lógica de negocio. |
| Scripts SQL | `backend/sql/` | Estructura inicial y esquema completo. |
| Despliegue Linux | `deploy/linux/` | Compose, ejemplos de entorno y scripts operativos. |
| Recursos gráficos | `imagenes/` y `frontend/imagenes/` | Logos e imágenes usadas por la interfaz. |
| Documentación base | `README.md`, `backend/README.md` | Instrucciones generales del proyecto. |
| Documento de entrega | `docs/ENTREGA_TECNICA_STATUS.md` | Documento principal de transferencia. |
| Anexo técnico | `docs/ANEXO_TECNICO_CODIGO_COMENTADO.md` | Lectura comentada del código. |

---

## 16. Consideraciones operativas para el Área de Tecnología

### 15.1 Respaldo

Antes de cualquier intervención futura se recomienda:

- exportar backup lógico de la base de datos,
- respaldar el directorio de despliegue,
- preservar el archivo de variables de entorno.

### 15.2 Variables sensibles

Se recomienda que las credenciales y secretos queden administrados fuera del repositorio y bajo controles institucionales.

### 15.3 Monitoreo mínimo

Se sugiere monitorear:

- disponibilidad de `frontend`,
- disponibilidad de `backend`,
- salud del contenedor `postgres`,
- consumo de disco del volumen de datos,
- rotación de logs.

### 15.4 Mantenimiento

El mantenimiento futuro debe revisar con especial atención:

- cambios en dominio o WAF,
- cambios en `TRUSTED_HOSTS`,
- cambios en `CORS_ORIGINS`,
- modificaciones del catálogo,
- compatibilidad de importación de Excel,
- comportamiento de la publicación bajo subruta.

---

## 17. Riesgos y observaciones técnicas

1. El proyecto conserva trazas históricas de codificación antigua en algunos archivos heredados; aunque el comportamiento vigente fue estabilizado, cualquier cambio futuro debe hacerse con cuidado para no reintroducir problemas de codificación.
2. Parte de la documentación antigua del repositorio quedó desactualizada respecto a la carga masiva. El comportamiento vigente es incremental, no de reemplazo total.
3. El frontend depende de configuración coherente entre Nginx y Docker Compose; en particular, el upstream interno debe apuntar al nombre correcto del servicio backend del entorno.
4. La publicación detrás de WAF depende de que el dominio institucional esté incluido en `TRUSTED_HOSTS` y `CORS_ORIGINS`.

---

## 18. Recomendaciones posteriores a la entrega

1. Mantener un procedimiento formal de despliegue con respaldo previo.
2. Documentar las variables efectivas del entorno productivo en un repositorio de configuración controlado por Tecnología.
3. Actualizar la documentación operativa cada vez que cambie el comportamiento funcional de importación, seguridad o publicación.
4. Programar una revisión periódica de seguridad sobre:
   - claves,
   - exposición de puertos,
   - política de CORS,
   - control de hosts confiables.
5. Consolidar una estrategia de pruebas funcionales mínimas antes de cada salida a producción.

---

## 19. Criterios sugeridos de recibo técnico

Se recomienda que el Área de Tecnología considere la entrega recibida una vez valide, como mínimo:

1. Acceso al repositorio y a la documentación técnica asociada.
2. Disponibilidad del frontend bajo la subruta institucional definida.
3. Funcionamiento de autenticación y sesión.
4. Respuesta operativa del backend y del endpoint de salud.
5. Persistencia y preservación de la base de datos existente.
6. Acceso a funcionalidades críticas según rol:
   - usuarios,
   - permisos,
   - consulta,
   - carga masiva,
   - auditoría.
7. Disponibilidad de parámetros de entorno necesarios para operación.

---

## 20. Cierre de entrega

Se hace entrega del aplicativo STATUS en condición operativa, con arquitectura separada frontend/backend/base de datos, despliegue en contenedores, publicación institucional bajo subruta `/status/`, y preservación de la base de datos productiva existente.

Desde la perspectiva de desarrollo, el sistema queda con una base técnica clara, una estructura razonablemente mantenible y un comportamiento funcional alineado con los requerimientos principales del negocio: control de acceso, trazabilidad, consulta, operación y carga masiva controlada.

Mi recomendación al Área de Tecnología es asumir esta entrega no solo como recepción de código, sino como recepción de una solución ya estabilizada en producción que requiere continuidad de configuración, disciplina de despliegue y cuidado sobre la base de datos y el entorno.

---

## 21. Firmas de entrega y recibo

### Entrega

**Nombre:** ________________________________________  
**Cargo / Rol:** Desarrollo de software  
**Dependencia:** ___________________________________  
**Firma:** _________________________________________  
**Fecha:** _________________________________________

### Recibe

**Nombre:** ________________________________________  
**Cargo / Rol:** Área de Tecnología  
**Dependencia:** ___________________________________  
**Firma:** _________________________________________  
**Fecha:** _________________________________________

---

## 22. Anexos

- **Anexo A:** Documento técnico comentado del código fuente.

Ver archivo:

`docs/ANEXO_TECNICO_CODIGO_COMENTADO.md`
