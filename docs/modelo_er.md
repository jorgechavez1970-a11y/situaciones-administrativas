# Modelo Entidad-Relación

```mermaid
erDiagram
    roles {
        int id PK
        string name UK
    }

    users {
        int id PK
        string username UK
        string password_hash
        int role_id FK
        boolean is_active
        timestamptz created_at
    }

    situaciones_catalogo {
        int id PK
        string nombre UK
    }

    situaciones_administrativas {
        int id PK
        string cedula
        string primer_apellido
        string segundo_apellido
        string nombres
        date fecha_solicitud
        date fecha_terminacion
        string situacion_administrativa_especial FK
        text observaciones
        text soportes_faltantes
        text seguimiento
    }

    user_situation_permissions {
        int id PK
        int user_id FK
        int situacion_id FK
        boolean can_view
        boolean can_create
        boolean can_update
        boolean can_delete
    }

    audit_logs {
        int id PK
        int actor_user_id FK
        string action
        string entity
        string entity_id
        text detail
        timestamptz created_at
    }

    roles ||--o{ users : "asigna"
    users ||--o{ user_situation_permissions : "tiene"
    situaciones_catalogo ||--o{ user_situation_permissions : "autoriza"
    situaciones_catalogo ||--o{ situaciones_administrativas : "clasifica"
    users ||--o{ audit_logs : "registra"
```
