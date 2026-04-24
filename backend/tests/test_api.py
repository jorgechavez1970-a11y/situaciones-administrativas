from io import BytesIO
from datetime import date, timedelta
from uuid import uuid4

from openpyxl import Workbook


def login(client, username: str, password: str) -> str:
    response = client.post(
        "/api/auth/login",
        json={"username": username, "password": password},
    )
    assert response.status_code == 200
    return response.json()["access_token"]


def auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def create_admin_token(client) -> str:
    super_token = login(client, "superadmin", "SuperAdmin123!")
    username = f"admin_{uuid4().hex[:8]}@example.com"
    create_response = client.post(
        "/api/users",
        json={"username": username, "role": "administrador"},
        headers=auth_headers(super_token),
    )
    assert create_response.status_code == 200
    return login(client, username, "AD_PENDING_ChangeByDirectory_2026!")


def create_valid_excel_bytes() -> bytes:
    workbook = Workbook()
    worksheet = workbook.active
    worksheet.append(
        [
            "Cédula",
            "Primer Apellido",
            "Segundo Apellido",
            "Nombres",
            "Fecha de Solicitud",
            "Situación Administrativa Especial",
            "Observaciones",
            "Soportes Faltantes",
            "Seguimiento",
        ]
    )
    worksheet.append(
        [
            "1234567890",
            "Pérez",
            "Gómez",
            "Ana",
            "2026-01-10",
            "Salud",
            "Obs",
            "Ninguno",
            "Pendiente",
        ]
    )
    output = BytesIO()
    workbook.save(output)
    return output.getvalue()


def create_excel_with_date(fecha_solicitud: str) -> bytes:
    workbook = Workbook()
    worksheet = workbook.active
    worksheet.append(
        [
            "Cédula",
            "Primer Apellido",
            "Segundo Apellido",
            "Nombres",
            "Fecha de Solicitud",
            "Situación Administrativa Especial",
            "Observaciones",
            "Soportes Faltantes",
            "Seguimiento",
        ]
    )
    worksheet.append(
        [
            "1234567890",
            "Pérez",
            "Gómez",
            "Ana",
            fecha_solicitud,
            "Salud",
            "Obs",
            "Ninguno",
            "Pendiente",
        ]
    )
    output = BytesIO()
    workbook.save(output)
    return output.getvalue()


def create_excel_with_conflicting_duplicate_cedula() -> bytes:
    workbook = Workbook()
    worksheet = workbook.active
    worksheet.append(
        [
            "Cédula",
            "Primer Apellido",
            "Segundo Apellido",
            "Nombres",
            "Fecha de Solicitud",
            "Situación Administrativa Especial",
            "Observaciones",
            "Soportes Faltantes",
            "Seguimiento",
        ]
    )
    worksheet.append(
        [
            "4455667788",
            "García",
            "Luna",
            "María",
            "2026-02-10",
            "Salud",
            "Obs 1",
            "Ninguno",
            "Pendiente",
        ]
    )
    worksheet.append(
        [
            "4455667788",
            "Gómez",
            "Rojas",
            "Luis",
            "2026-02-11",
            "Acoso",
            "Obs 2",
            "Documento",
            "En revisión",
        ]
    )
    output = BytesIO()
    workbook.save(output)
    return output.getvalue()


def create_excel_with_datetime_cell() -> bytes:
    workbook = Workbook()
    worksheet = workbook.active
    worksheet.append(
        [
            "Cédula",
            "Primer Apellido",
            "Segundo Apellido",
            "Nombres",
            "Fecha de Solicitud",
            "Situación Administrativa Especial",
            "Observaciones",
            "Soportes Faltantes",
            "Seguimiento",
        ]
    )
    worksheet.append(
        [
            "8899001122",
            "Torres",
            "Salinas",
            "Natalia Andrea",
            date(2025, 7, 21),
            "Salud",
            "Obs",
            "Ninguno",
            "Pendiente",
        ]
    )
    output = BytesIO()
    workbook.save(output)
    return output.getvalue()


def create_excel_with_invalid_tipificacion() -> bytes:
    workbook = Workbook()
    worksheet = workbook.active
    worksheet.append(
        [
            "Cédula",
            "Primer Apellido",
            "Segundo Apellido",
            "Nombres",
            "Fecha de Solicitud",
            "Situación Administrativa Especial",
            "Observaciones",
            "Soportes Faltantes",
            "Seguimiento",
        ]
    )
    worksheet.append(
        [
            "123450001",
            "Pérez",
            "Gómez",
            "Ana",
            "2026-02-10",
            "Salud",
            "Obs",
            "Ninguno",
            "Pendiente",
        ]
    )
    worksheet.append(
        [
            "123450002",
            "López",
            "Ruiz",
            "Carlos",
            "2026-02-11",
            "Calud",
            "Obs",
            "Ninguno",
            "Pendiente",
        ]
    )
    output = BytesIO()
    workbook.save(output)
    return output.getvalue()


def create_excel_for_existing_conflict(cedula: str) -> bytes:
    workbook = Workbook()
    worksheet = workbook.active
    worksheet.append(
        [
            "Cédula",
            "Primer Apellido",
            "Segundo Apellido",
            "Nombres",
            "Fecha de Solicitud",
            "Situación Administrativa Especial",
            "Observaciones",
            "Soportes Faltantes",
            "Seguimiento",
        ]
    )
    worksheet.append(
        [
            cedula,
            "Gomez",
            "Rojas",
            "Luis",
            "2026-03-01",
            "Acoso",
            "Obs importada",
            "Documento",
            "En revisión",
        ]
    )
    output = BytesIO()
    workbook.save(output)
    return output.getvalue()


def test_login_superadmin_success(client):
    token = login(client, "superadmin", "SuperAdmin123!")
    assert token


def test_catalog_includes_new_situaciones(client):
    token = login(client, "superadmin", "SuperAdmin123!")

    response = client.get("/api/catalog/situaciones", headers=auth_headers(token))

    assert response.status_code == 200
    names = {item["nombre"] for item in response.json()}
    assert "Retiro Forzoso" in names
    assert "Incapacidad" in names


def test_import_requires_explicit_confirmation(client):
    token = login(client, "superadmin", "SuperAdmin123!")
    files = {
        "file": (
            "carga.xlsx",
            create_valid_excel_bytes(),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
    }

    response = client.post(
        "/api/situaciones/import-from-excel",
        data={"confirm_import": "false"},
        files=files,
        headers=auth_headers(token),
    )

    assert response.status_code == 400
    assert "Confirmación obligatoria" in response.json()["detail"]


def test_user_cannot_create_without_create_permission(client):
    super_token = login(client, "superadmin", "SuperAdmin123!")
    admin_token = create_admin_token(client)

    username = f"usuario_{uuid4().hex[:8]}"

    create_user_response = client.post(
        "/api/users",
        json={"username": username, "role": "usuario"},
        headers=auth_headers(super_token),
    )
    assert create_user_response.status_code == 200
    user_id = create_user_response.json()["id"]

    catalog_response = client.get("/api/catalog/situaciones", headers=auth_headers(super_token))
    assert catalog_response.status_code == 200
    salud = next(item for item in catalog_response.json() if item["nombre"] == "Salud")

    assign_permissions_response = client.put(
        f"/api/permissions/users/{user_id}",
        json={
            "permissions": [
                {
                    "situacion_id": salud["id"],
                    "can_view": True,
                    "can_create": False,
                    "can_update": False,
                    "can_delete": False,
                }
            ]
        },
        headers=auth_headers(admin_token),
    )
    assert assign_permissions_response.status_code == 200

    user_token = login(client, username, "AD_PENDING_ChangeByDirectory_2026!")

    create_record_response = client.post(
        "/api/situaciones",
        json={
            "cedula": "999000111",
            "primer_apellido": "López",
            "segundo_apellido": "Ruiz",
            "nombres": "Carlos",
            "fecha_solicitud": "2026-02-01",
            "situacion_administrativa_especial": "Salud",
            "observaciones": "Observación obligatoria",
            "soportes_faltantes": "Ninguno",
            "seguimiento": "En trámite",
        },
        headers=auth_headers(user_token),
    )

    assert create_record_response.status_code == 403


def test_same_cedula_can_have_multiple_situaciones(client):
    admin_token = create_admin_token(client)

    first_payload = {
        "cedula": "777888999",
        "primer_apellido": "López",
        "segundo_apellido": "Ruiz",
        "nombres": "Carlos",
        "fecha_solicitud": "2026-02-01",
        "situacion_administrativa_especial": "Salud",
        "observaciones": "Observación 1",
        "soportes_faltantes": "Ninguno",
        "seguimiento": "En trámite",
    }
    second_payload = {
        "cedula": "777888999",
        "primer_apellido": "López",
        "segundo_apellido": "Ruiz",
        "nombres": "Carlos",
        "fecha_solicitud": "2026-02-02",
        "situacion_administrativa_especial": "Acoso",
        "observaciones": "Observación 2",
        "soportes_faltantes": "Documento adicional",
        "seguimiento": "Pendiente",
    }

    first_response = client.post(
        "/api/situaciones",
        json=first_payload,
        headers=auth_headers(admin_token),
    )
    second_response = client.post(
        "/api/situaciones",
        json=second_payload,
        headers=auth_headers(admin_token),
    )

    assert first_response.status_code == 200
    assert second_response.status_code == 200
    assert first_response.json()["id"] != second_response.json()["id"]

    query_response = client.get(
        "/api/situaciones/by-cedula/777888999",
        headers=auth_headers(admin_token),
    )
    assert query_response.status_code == 200

    rows = query_response.json()
    assert len(rows) == 2
    assert {row["situacion_administrativa_especial"] for row in rows} == {"Salud", "Acoso"}


def test_list_situaciones_supports_date_ranges(client):
    super_token = login(client, "superadmin", "SuperAdmin123!")
    admin_username = f"admin_date_range_{uuid4().hex[:8]}@example.com"
    admin_password = "AdminDateRange123!"

    create_admin_response = client.post(
        "/api/users",
        json={
            "username": admin_username,
            "role": "administrador",
            "password": admin_password,
        },
        headers=auth_headers(super_token),
    )
    assert create_admin_response.status_code == 200
    admin_token = login(client, admin_username, admin_password)

    payloads = [
        {
            "cedula": "700100001",
            "primer_apellido": "Lopez",
            "segundo_apellido": "Ruiz",
            "nombres": "Ana",
            "fecha_solicitud": "2026-02-01",
            "fecha_terminacion": "2026-02-10",
            "situacion_administrativa_especial": "Salud",
            "observaciones": "Obs 1",
            "soportes_faltantes": "Ninguno",
            "seguimiento": "Pendiente",
        },
        {
            "cedula": "700100002",
            "primer_apellido": "Lopez",
            "segundo_apellido": "Ruiz",
            "nombres": "Bruno",
            "fecha_solicitud": "2026-02-15",
            "fecha_terminacion": "2026-02-20",
            "situacion_administrativa_especial": "Acoso",
            "observaciones": "Obs 2",
            "soportes_faltantes": "Documento",
            "seguimiento": "En revision",
        },
        {
            "cedula": "700100003",
            "primer_apellido": "Lopez",
            "segundo_apellido": "Ruiz",
            "nombres": "Carla",
            "fecha_solicitud": "2026-03-01",
            "fecha_terminacion": "2026-03-10",
            "situacion_administrativa_especial": "Salud",
            "observaciones": "Obs 3",
            "soportes_faltantes": "Ninguno",
            "seguimiento": "Pendiente",
        },
    ]

    for payload in payloads:
        create_response = client.post(
            "/api/situaciones",
            json=payload,
            headers=auth_headers(admin_token),
        )
        assert create_response.status_code == 200

    solicitud_range_response = client.get(
        "/api/situaciones?fecha_solicitud_desde=2026-02-10&fecha_solicitud_hasta=2026-02-28",
        headers=auth_headers(admin_token),
    )
    assert solicitud_range_response.status_code == 200
    solicitud_rows = solicitud_range_response.json()
    assert {row["cedula"] for row in solicitud_rows} == {"700100002"}

    terminacion_range_response = client.get(
        "/api/situaciones?fecha_terminacion_desde=2026-02-01&fecha_terminacion_hasta=2026-02-28",
        headers=auth_headers(admin_token),
    )
    assert terminacion_range_response.status_code == 200
    terminacion_rows = terminacion_range_response.json()
    assert {row["cedula"] for row in terminacion_rows} == {"700100001", "700100002"}


def test_list_situaciones_rejects_incomplete_or_invalid_date_ranges(client):
    super_token = login(client, "superadmin", "SuperAdmin123!")
    admin_username = f"admin_invalid_range_{uuid4().hex[:8]}@example.com"
    admin_password = "AdminInvalidRange123!"
    create_admin_response = client.post(
        "/api/users",
        json={
            "username": admin_username,
            "role": "administrador",
            "password": admin_password,
        },
        headers=auth_headers(super_token),
    )
    assert create_admin_response.status_code == 200
    admin_token = login(client, admin_username, admin_password)

    incomplete_solicitud_response = client.get(
        "/api/situaciones?fecha_solicitud_desde=2026-02-10",
        headers=auth_headers(admin_token),
    )
    assert incomplete_solicitud_response.status_code == 400

    inverted_solicitud_response = client.get(
        "/api/situaciones?fecha_solicitud_desde=2026-03-10&fecha_solicitud_hasta=2026-02-10",
        headers=auth_headers(admin_token),
    )
    assert inverted_solicitud_response.status_code == 400

    incomplete_terminacion_response = client.get(
        "/api/situaciones?fecha_terminacion_hasta=2026-02-10",
        headers=auth_headers(admin_token),
    )
    assert incomplete_terminacion_response.status_code == 400

    inverted_terminacion_response = client.get(
        "/api/situaciones?fecha_terminacion_desde=2026-03-10&fecha_terminacion_hasta=2026-02-10",
        headers=auth_headers(admin_token),
    )
    assert inverted_terminacion_response.status_code == 400


def test_update_identity_fields_propagates_to_all_records_with_same_cedula(client):
    admin_token = create_admin_token(client)

    first_response = client.post(
        "/api/situaciones",
        json={
            "cedula": "741852963",
            "primer_apellido": "Lopez",
            "segundo_apellido": "Ruiz",
            "nombres": "Carlos",
            "fecha_solicitud": "2026-02-01",
            "situacion_administrativa_especial": "Salud",
            "observaciones": "Observacion 1",
            "soportes_faltantes": "Ninguno",
            "seguimiento": "Pendiente",
        },
        headers=auth_headers(admin_token),
    )
    second_response = client.post(
        "/api/situaciones",
        json={
            "cedula": "741852963",
            "primer_apellido": "Lopez",
            "segundo_apellido": "Ruiz",
            "nombres": "Carlos",
            "fecha_solicitud": "2026-02-02",
            "situacion_administrativa_especial": "Acoso",
            "observaciones": "Observacion 2",
            "soportes_faltantes": "Documento adicional",
            "seguimiento": "En revision",
        },
        headers=auth_headers(admin_token),
    )

    assert first_response.status_code == 200
    assert second_response.status_code == 200
    first_created = first_response.json()

    update_response = client.put(
        f"/api/situaciones/{first_created['id']}",
        json={
            "primer_apellido": "Gomez",
            "segundo_apellido": "Ruiz",
            "nombres": "Carlos Andres",
            "fecha_solicitud": "2026-02-01",
            "situacion_administrativa_especial": "Salud",
            "observaciones": "Observacion 1 actualizada",
            "soportes_faltantes": "Ninguno",
            "seguimiento": "Pendiente",
            "motivo": "Actualizacion de identidad",
        },
        headers=auth_headers(admin_token),
    )

    assert update_response.status_code == 200

    query_response = client.get(
        "/api/situaciones/by-cedula/741852963",
        headers=auth_headers(admin_token),
    )
    assert query_response.status_code == 200
    rows = query_response.json()
    assert len(rows) == 2
    assert {row["primer_apellido"] for row in rows} == {"Gomez"}
    assert {row["nombres"] for row in rows} == {"Carlos Andres"}


def test_create_allows_empty_segundo_apellido(client):
    admin_token = create_admin_token(client)

    response = client.post(
        "/api/situaciones",
        json={
            "cedula": "888111222",
            "primer_apellido": "López",
            "nombres": "Carla",
            "fecha_solicitud": "2026-02-10",
            "situacion_administrativa_especial": "Salud",
            "observaciones": "Observación",
            "soportes_faltantes": "Ninguno",
            "seguimiento": "Pendiente",
        },
        headers=auth_headers(admin_token),
    )

    assert response.status_code == 200
    created = response.json()
    assert created["primer_apellido"] == "López"
    assert created["segundo_apellido"] is None


def test_update_and_delete_situacion_store_reason_in_audit_log(client):
    super_token = login(client, "superadmin", "SuperAdmin123!")
    admin_username = f"admin_reason_{uuid4().hex[:8]}@example.com"
    admin_password = "AdminReason123!"

    create_admin_response = client.post(
        "/api/users",
        json={
            "username": admin_username,
            "role": "administrador",
            "password": admin_password,
        },
        headers=auth_headers(super_token),
    )
    assert create_admin_response.status_code == 200

    admin_token = login(client, admin_username, admin_password)

    create_response = client.post(
        "/api/situaciones",
        json={
            "cedula": "700112233",
            "primer_apellido": "Perez",
            "segundo_apellido": "Lopez",
            "nombres": "Ana Maria",
            "fecha_solicitud": "2026-02-05",
            "situacion_administrativa_especial": "Salud",
            "observaciones": "Registro inicial",
            "soportes_faltantes": "Ninguno",
            "seguimiento": "Pendiente",
        },
        headers=auth_headers(admin_token),
    )
    assert create_response.status_code == 200
    created = create_response.json()

    update_reason = "Correccion de observaciones"
    update_response = client.put(
        f"/api/situaciones/{created['id']}",
        json={
            "primer_apellido": "Perez",
            "segundo_apellido": "Lopez",
            "nombres": "Ana Maria",
            "fecha_solicitud": "2026-02-05",
            "situacion_administrativa_especial": "Salud",
            "observaciones": "Registro ajustado",
            "soportes_faltantes": "Ninguno",
            "seguimiento": "En revision",
            "motivo": update_reason,
        },
        headers=auth_headers(admin_token),
    )
    assert update_response.status_code == 200

    delete_reason = "Depuracion de prueba"
    delete_response = client.request(
        "DELETE",
        f"/api/situaciones/{created['id']}",
        json={"motivo": delete_reason},
        headers=auth_headers(admin_token),
    )
    assert delete_response.status_code == 200

    audit_response = client.get("/api/audit/logs", headers=auth_headers(super_token))
    assert audit_response.status_code == 200
    audit_rows = audit_response.json()

    assert any(
        row["action"] == "UPDATE"
        and row["entity"] == "situaciones_administrativas"
        and row["entity_id"] == str(created["id"])
        and update_reason in row["detail"]
        for row in audit_rows
    )
    assert any(
        row["action"] == "DELETE"
        and row["entity"] == "situaciones_administrativas"
        and row["entity_id"] == str(created["id"])
        and delete_reason in row["detail"]
        for row in audit_rows
    )


def test_create_conflict_requires_unification_authorization(client):
    admin_token = create_admin_token(client)

    base_payload = {
        "cedula": "6611223344",
        "primer_apellido": "García",
        "segundo_apellido": "Luna",
        "nombres": "María",
        "fecha_solicitud": "2026-02-03",
        "situacion_administrativa_especial": "Salud",
        "observaciones": "Observación inicial",
        "soportes_faltantes": "Ninguno",
        "seguimiento": "Pendiente",
    }

    create_initial = client.post(
        "/api/situaciones",
        json=base_payload,
        headers=auth_headers(admin_token),
    )
    assert create_initial.status_code == 200

    conflicting_payload = {
        "cedula": "6611223344",
        "primer_apellido": "Gomez",
        "segundo_apellido": "Rojas",
        "nombres": "Luis",
        "fecha_solicitud": "2026-02-04",
        "situacion_administrativa_especial": "Acoso",
        "observaciones": "Observación diferente",
        "soportes_faltantes": "Documento",
        "seguimiento": "En revisión",
    }

    conflict_response = client.post(
        "/api/situaciones",
        json=conflicting_payload,
        headers=auth_headers(admin_token),
    )
    assert conflict_response.status_code == 409
    conflict_detail = conflict_response.json()["detail"]
    assert conflict_detail["code"] == "cedula_personal_data_conflict"
    assert conflict_detail["existing"]["primer_apellido"] == "García"
    assert conflict_detail["existing"]["segundo_apellido"] == "Luna"
    assert conflict_detail["existing"]["nombres"] == "María"

    authorized_payload = {
        **conflicting_payload,
        "confirmar_unificacion_datos_personales": True,
    }
    create_with_unification = client.post(
        "/api/situaciones",
        json=authorized_payload,
        headers=auth_headers(admin_token),
    )
    assert create_with_unification.status_code == 200
    created = create_with_unification.json()
    assert created["primer_apellido"] == "García"
    assert created["segundo_apellido"] == "Luna"
    assert created["nombres"] == "María"


def test_create_conflict_can_use_requested_personal_data(client):
    admin_token = create_admin_token(client)

    base_payload = {
        "cedula": "9911223344",
        "primer_apellido": "Garcia",
        "segundo_apellido": "Luna",
        "nombres": "Maria",
        "fecha_solicitud": "2026-02-03",
        "situacion_administrativa_especial": "Salud",
        "observaciones": "Observacion inicial",
        "soportes_faltantes": "Ninguno",
        "seguimiento": "Pendiente",
    }

    create_initial = client.post(
        "/api/situaciones",
        json=base_payload,
        headers=auth_headers(admin_token),
    )
    assert create_initial.status_code == 200

    requested_payload = {
        "cedula": "9911223344",
        "primer_apellido": "Gomez",
        "segundo_apellido": "Rojas",
        "nombres": "Luis",
        "fecha_solicitud": "2026-02-04",
        "situacion_administrativa_especial": "Acoso",
        "observaciones": "Observacion diferente",
        "soportes_faltantes": "Documento",
        "seguimiento": "En revision",
        "confirmar_unificacion_datos_personales": True,
        "estrategia_unificacion_datos_personales": "requested",
    }

    create_with_requested = client.post(
        "/api/situaciones",
        json=requested_payload,
        headers=auth_headers(admin_token),
    )
    assert create_with_requested.status_code == 200

    rows_response = client.get(
        "/api/situaciones/by-cedula/9911223344",
        headers=auth_headers(admin_token),
    )
    assert rows_response.status_code == 200
    rows = rows_response.json()
    assert len(rows) == 2
    assert {row["primer_apellido"] for row in rows} == {"Gomez"}
    assert {row["segundo_apellido"] for row in rows} == {"Rojas"}
    assert {row["nombres"] for row in rows} == {"Luis"}


def test_create_conflict_detects_case_only_differences(client):
    admin_token = create_admin_token(client)

    create_initial = client.post(
        "/api/situaciones",
        json={
            "cedula": "79523107",
            "primer_apellido": "Chavez",
            "segundo_apellido": "Camargo",
            "nombres": "jorge hernando",
            "fecha_solicitud": "2026-03-24",
            "situacion_administrativa_especial": "Salud",
            "observaciones": "Observacion inicial",
            "soportes_faltantes": "Ninguno",
            "seguimiento": "Seguimiento",
        },
        headers=auth_headers(admin_token),
    )
    assert create_initial.status_code == 200

    conflict_response = client.post(
        "/api/situaciones",
        json={
            "cedula": "79523107",
            "primer_apellido": "Chavez",
            "segundo_apellido": "Camargo",
            "nombres": "Jorge Hernando",
            "fecha_solicitud": "2026-03-25",
            "situacion_administrativa_especial": "Acoso",
            "observaciones": "Observacion nueva",
            "soportes_faltantes": "Ninguno",
            "seguimiento": "Pendiente",
        },
        headers=auth_headers(admin_token),
    )

    assert conflict_response.status_code == 409
    assert conflict_response.json()["detail"]["code"] == "cedula_personal_data_conflict"


def test_create_rejects_future_fecha_solicitud(client):
    admin_token = create_admin_token(client)
    future_date = (date.today() + timedelta(days=1)).isoformat()

    response = client.post(
        "/api/situaciones",
        json={
            "cedula": "5511223344",
            "primer_apellido": "Pérez",
            "segundo_apellido": "López",
            "nombres": "Andrea",
            "fecha_solicitud": future_date,
            "situacion_administrativa_especial": "Salud",
            "observaciones": "Obs",
            "soportes_faltantes": "Ninguno",
            "seguimiento": "Pendiente",
        },
        headers=auth_headers(admin_token),
    )

    assert response.status_code == 422
    detail = response.json().get("detail", [])
    assert any("fecha de solicitud" in str(item).lower() for item in detail)


def test_import_from_excel_rejects_future_fecha_solicitud(client):
    token = login(client, "superadmin", "SuperAdmin123!")
    future_date = (date.today() + timedelta(days=2)).isoformat()
    files = {
        "file": (
            "carga_futura.xlsx",
            create_excel_with_date(future_date),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
    }

    response = client.post(
        "/api/situaciones/import-from-excel",
        data={"confirm_import": "true"},
        files=files,
        headers=auth_headers(token),
    )

    assert response.status_code == 400
    assert "fecha de solicitud" in str(response.json().get("detail", "")).lower()


def test_import_from_excel_rejects_duplicate_cedula_with_conflicting_identity(client):
    token = login(client, "superadmin", "SuperAdmin123!")
    files = {
        "file": (
            "carga_conflicto_cedula.xlsx",
            create_excel_with_conflicting_duplicate_cedula(),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
    }

    response = client.post(
        "/api/situaciones/import-from-excel",
        data={"confirm_import": "true"},
        files=files,
        headers=auth_headers(token),
    )

    assert response.status_code == 400
    detail = str(response.json().get("detail", "")).lower()
    assert "cédula" in detail or "cedula" in detail
    assert "distintos" in detail


def test_import_from_excel_accepts_datetime_typed_fecha_solicitud(client):
    token = login(client, "superadmin", "SuperAdmin123!")
    files = {
        "file": (
            "carga_datetime.xlsx",
            create_excel_with_datetime_cell(),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
    }

    response = client.post(
        "/api/situaciones/import-from-excel",
        data={"confirm_import": "true"},
        files=files,
        headers=auth_headers(token),
    )

    assert response.status_code == 200
    assert response.json().get("exitoso") is True
    assert response.json().get("registros_insertados") == 1


def test_import_from_excel_invalid_tipificacion_includes_row_number(client):
    token = login(client, "superadmin", "SuperAdmin123!")
    files = {
        "file": (
            "carga_tipificacion_invalida.xlsx",
            create_excel_with_invalid_tipificacion(),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
    }

    response = client.post(
        "/api/situaciones/import-from-excel",
        data={"confirm_import": "true"},
        files=files,
        headers=auth_headers(token),
    )

    assert response.status_code == 400
    detail = str(response.json().get("detail", ""))
    assert "Fila 3" in detail
    assert "Situación Administrativa Especial inválida" in detail


def test_preview_import_from_excel_detects_identity_conflicts_against_database(client):
    admin_token = create_admin_token(client)
    super_token = login(client, "superadmin", "SuperAdmin123!")
    cedula = "7711223344"

    create_initial = client.post(
        "/api/situaciones",
        json={
            "cedula": cedula,
            "primer_apellido": "García",
            "segundo_apellido": "Luna",
            "nombres": "María",
            "fecha_solicitud": "2026-02-03",
            "situacion_administrativa_especial": "Salud",
            "observaciones": "Observación inicial",
            "soportes_faltantes": "Ninguno",
            "seguimiento": "Pendiente",
        },
        headers=auth_headers(admin_token),
    )
    assert create_initial.status_code == 200

    preview_response = client.post(
        "/api/situaciones/import-from-excel/preview",
        files={
            "file": (
                "carga_conflicto_bd.xlsx",
                    create_excel_for_existing_conflict(cedula),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
        headers=auth_headers(super_token),
    )

    assert preview_response.status_code == 200
    body = preview_response.json()
    assert body["total_conflictos"] == 1
    assert body["conflictos"][0]["cedula"] == cedula
    assert body["conflictos"][0]["existing_identity"]["primer_apellido"] == "García"
    assert body["conflictos"][0]["uploaded_identity"]["primer_apellido"] == "Gomez"


def test_import_from_excel_requires_conflict_resolutions(client):
    admin_token = create_admin_token(client)
    super_token = login(client, "superadmin", "SuperAdmin123!")
    cedula = "7722334455"

    create_initial = client.post(
        "/api/situaciones",
        json={
            "cedula": cedula,
            "primer_apellido": "García",
            "segundo_apellido": "Luna",
            "nombres": "María",
            "fecha_solicitud": "2026-02-03",
            "situacion_administrativa_especial": "Salud",
            "observaciones": "Observación inicial",
            "soportes_faltantes": "Ninguno",
            "seguimiento": "Pendiente",
        },
        headers=auth_headers(admin_token),
    )
    assert create_initial.status_code == 200

    response = client.post(
        "/api/situaciones/import-from-excel",
        data={"confirm_import": "true", "resolutions_json": "[]"},
        files={
            "file": (
                "carga_conflicto_bd.xlsx",
                    create_excel_for_existing_conflict(cedula),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
        headers=auth_headers(super_token),
    )

    assert response.status_code == 409
    detail = response.json()["detail"]
    assert detail["code"] == "bulk_import_identity_conflicts"
    assert detail["missing_cedulas"] == [cedula]


def test_import_from_excel_updates_all_existing_rows_for_same_cedula_and_logs_audit(client):
    admin_token = create_admin_token(client)
    super_token = login(client, "superadmin", "SuperAdmin123!")
    cedula = "7733445566"

    first_response = client.post(
        "/api/situaciones",
        json={
            "cedula": cedula,
            "primer_apellido": "García",
            "segundo_apellido": "Luna",
            "nombres": "María",
            "fecha_solicitud": "2026-02-03",
            "situacion_administrativa_especial": "Salud",
            "observaciones": "Observación 1",
            "soportes_faltantes": "Ninguno",
            "seguimiento": "Pendiente",
        },
        headers=auth_headers(admin_token),
    )
    second_response = client.post(
        "/api/situaciones",
        json={
            "cedula": cedula,
            "primer_apellido": "García",
            "segundo_apellido": "Luna",
            "nombres": "María",
            "fecha_solicitud": "2026-02-04",
            "situacion_administrativa_especial": "Acoso",
            "observaciones": "Observación 2",
            "soportes_faltantes": "Documento",
            "seguimiento": "Revisión",
        },
        headers=auth_headers(admin_token),
    )
    assert first_response.status_code == 200
    assert second_response.status_code == 200

    resolutions_json = (
        '[{"cedula":"7733445566","strategy":"manual","primer_apellido":"Manual","segundo_apellido":"Definitivo","nombres":"Nombre Unificado"}]'
    )
    import_response = client.post(
        "/api/situaciones/import-from-excel",
        data={"confirm_import": "true", "resolutions_json": resolutions_json},
        files={
            "file": (
                "carga_conflicto_bd.xlsx",
                    create_excel_for_existing_conflict(cedula),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
        headers=auth_headers(super_token),
    )

    assert import_response.status_code == 200
    result = import_response.json()
    assert result["registros_insertados"] == 1
    assert result["registros_existentes_actualizados"] == 2
    assert result["conflictos_resueltos"] == 1
    assert result["estrategias_aplicadas"]["manual"] == 1
    assert result["cedulas_unificadas"] == [cedula]

    rows_response = client.get(
        f"/api/situaciones/by-cedula/{cedula}",
        headers=auth_headers(admin_token),
    )
    assert rows_response.status_code == 200
    rows = rows_response.json()
    assert len(rows) == 3
    assert {row["primer_apellido"] for row in rows} == {"Manual"}
    assert {row["segundo_apellido"] for row in rows} == {"Definitivo"}
    assert {row["nombres"] for row in rows} == {"Nombre Unificado"}

    audit_response = client.get("/api/audit/logs", headers=auth_headers(super_token))
    assert audit_response.status_code == 200
    assert any(
        item["action"] == "MASS_IMPORT" and cedula in item["detail"]
        for item in audit_response.json()
    )


def test_import_from_excel_with_database_strategy_keeps_existing_identity(client):
    admin_token = create_admin_token(client)
    super_token = login(client, "superadmin", "SuperAdmin123!")
    cedula = "7744556677"

    create_initial = client.post(
        "/api/situaciones",
        json={
            "cedula": cedula,
            "primer_apellido": "García",
            "segundo_apellido": "Luna",
            "nombres": "María",
            "fecha_solicitud": "2026-02-03",
            "situacion_administrativa_especial": "Salud",
            "observaciones": "Observación inicial",
            "soportes_faltantes": "Ninguno",
            "seguimiento": "Pendiente",
        },
        headers=auth_headers(admin_token),
    )
    assert create_initial.status_code == 200

    resolutions_json = '[{"cedula":"7744556677","strategy":"database"}]'
    import_response = client.post(
        "/api/situaciones/import-from-excel",
        data={"confirm_import": "true", "resolutions_json": resolutions_json},
        files={
            "file": (
                "carga_conflicto_bd.xlsx",
                create_excel_for_existing_conflict(cedula),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
        headers=auth_headers(super_token),
    )

    assert import_response.status_code == 200
    result = import_response.json()
    assert result["registros_insertados"] == 1
    assert result["registros_existentes_actualizados"] == 0
    assert result["estrategias_aplicadas"]["database"] == 1

    rows_response = client.get(f"/api/situaciones/by-cedula/{cedula}", headers=auth_headers(admin_token))
    assert rows_response.status_code == 200
    rows = rows_response.json()
    assert len(rows) == 2
    assert {row["primer_apellido"] for row in rows} == {"García"}
    assert {row["segundo_apellido"] for row in rows} == {"Luna"}
    assert {row["nombres"] for row in rows} == {"María"}


def test_import_from_excel_with_uploaded_strategy_updates_existing_identity(client):
    admin_token = create_admin_token(client)
    super_token = login(client, "superadmin", "SuperAdmin123!")
    cedula = "7755667788"

    create_initial = client.post(
        "/api/situaciones",
        json={
            "cedula": cedula,
            "primer_apellido": "García",
            "segundo_apellido": "Luna",
            "nombres": "María",
            "fecha_solicitud": "2026-02-03",
            "situacion_administrativa_especial": "Salud",
            "observaciones": "Observación inicial",
            "soportes_faltantes": "Ninguno",
            "seguimiento": "Pendiente",
        },
        headers=auth_headers(admin_token),
    )
    assert create_initial.status_code == 200

    resolutions_json = '[{"cedula":"7755667788","strategy":"uploaded"}]'
    import_response = client.post(
        "/api/situaciones/import-from-excel",
        data={"confirm_import": "true", "resolutions_json": resolutions_json},
        files={
            "file": (
                "carga_conflicto_bd.xlsx",
                create_excel_for_existing_conflict(cedula),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
        headers=auth_headers(super_token),
    )

    assert import_response.status_code == 200
    result = import_response.json()
    assert result["registros_insertados"] == 1
    assert result["registros_existentes_actualizados"] == 1
    assert result["estrategias_aplicadas"]["uploaded"] == 1

    rows_response = client.get(f"/api/situaciones/by-cedula/{cedula}", headers=auth_headers(admin_token))
    assert rows_response.status_code == 200
    rows = rows_response.json()
    assert len(rows) == 2
    assert {row["primer_apellido"] for row in rows} == {"Gomez"}
    assert {row["segundo_apellido"] for row in rows} == {"Rojas"}
    assert {row["nombres"] for row in rows} == {"Luis"}


def test_import_from_excel_manual_strategy_requires_required_fields(client):
    admin_token = create_admin_token(client)
    super_token = login(client, "superadmin", "SuperAdmin123!")
    cedula = "7766778899"

    create_initial = client.post(
        "/api/situaciones",
        json={
            "cedula": cedula,
            "primer_apellido": "García",
            "segundo_apellido": "Luna",
            "nombres": "María",
            "fecha_solicitud": "2026-02-03",
            "situacion_administrativa_especial": "Salud",
            "observaciones": "Observación inicial",
            "soportes_faltantes": "Ninguno",
            "seguimiento": "Pendiente",
        },
        headers=auth_headers(admin_token),
    )
    assert create_initial.status_code == 200

    resolutions_json = '[{"cedula":"7766778899","strategy":"manual","primer_apellido":"","nombres":""}]'
    import_response = client.post(
        "/api/situaciones/import-from-excel",
        data={"confirm_import": "true", "resolutions_json": resolutions_json},
        files={
            "file": (
                "carga_conflicto_bd.xlsx",
                create_excel_for_existing_conflict(cedula),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
        headers=auth_headers(super_token),
    )

    assert import_response.status_code == 400
    detail = str(import_response.json().get("detail", "")).lower()
    assert "manual" in detail


def test_superadmin_can_change_password_with_previous_password(client):
    super_token = login(client, "superadmin", "SuperAdmin123!")
    create_user_response = client.post(
        "/api/users",
        json={"username": f"superchg_{uuid4().hex[:8]}", "role": "superadministrador"},
        headers=auth_headers(super_token),
    )
    assert create_user_response.status_code == 403

    token = super_token

    response = client.patch(
        "/api/users/me/password",
        json={
            "current_password": "SuperAdmin123!",
            "new_password": "SuperAdmin456!",
            "confirm_new_password": "SuperAdmin456!",
        },
        headers=auth_headers(token),
    )

    assert response.status_code == 200
    assert response.json().get("message") == "Contraseña actualizada"

    new_token = login(client, "superadmin", "SuperAdmin456!")
    assert new_token

    restore_response = client.patch(
        "/api/users/me/password",
        json={
            "current_password": "SuperAdmin456!",
            "new_password": "SuperAdmin123!",
            "confirm_new_password": "SuperAdmin123!",
        },
        headers=auth_headers(new_token),
    )
    assert restore_response.status_code == 200


def test_superadmin_cannot_change_password_without_correct_previous_password(client):
    super_token = login(client, "superadmin", "SuperAdmin123!")
    response = client.patch(
        "/api/users/me/password",
        json={
            "current_password": "Incorrecta123!",
            "new_password": "SuperAdmin789!",
            "confirm_new_password": "SuperAdmin789!",
        },
        headers=auth_headers(super_token),
    )

    assert response.status_code == 400
    assert response.json().get("detail") == "La contraseña anterior es incorrecta"


def test_superadmin_cannot_change_password_when_new_passwords_do_not_match(client):
    super_token = login(client, "superadmin", "SuperAdmin123!")
    response = client.patch(
        "/api/users/me/password",
        json={
            "current_password": "SuperAdmin123!",
            "new_password": "SuperAdmin789!",
            "confirm_new_password": "SuperAdmin780!",
        },
        headers=auth_headers(super_token),
    )

    assert response.status_code == 400
    assert response.json().get("detail") == "La nueva contraseña y su confirmación deben coincidir"


def test_superadmin_cannot_change_password_with_weak_new_password(client):
    super_token = login(client, "superadmin", "SuperAdmin123!")
    response = client.patch(
        "/api/users/me/password",
        json={
            "current_password": "SuperAdmin123!",
            "new_password": "superadmin789",
            "confirm_new_password": "superadmin789",
        },
        headers=auth_headers(super_token),
    )

    assert response.status_code == 400
    assert response.json().get("detail") == "La nueva contraseña debe incluir mayúscula, minúscula, número y símbolo"


def test_superadmin_cannot_change_password_with_new_password_spaces_at_edges(client):
    super_token = login(client, "superadmin", "SuperAdmin123!")
    response = client.patch(
        "/api/users/me/password",
        json={
            "current_password": "SuperAdmin123!",
            "new_password": " SuperAdmin789!",
            "confirm_new_password": " SuperAdmin789!",
        },
        headers=auth_headers(super_token),
    )

    assert response.status_code == 400
    assert response.json().get("detail") == "La nueva contraseña no puede iniciar ni terminar con espacios"
