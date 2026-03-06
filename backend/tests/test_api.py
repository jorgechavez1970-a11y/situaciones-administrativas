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


def test_login_superadmin_success(client):
    token = login(client, "superadmin", "SuperAdmin123!")
    assert token


def test_replace_requires_explicit_confirmation(client):
    token = login(client, "superadmin", "SuperAdmin123!")
    files = {
        "file": (
            "carga.xlsx",
            create_valid_excel_bytes(),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
    }

    response = client.post(
        "/api/situaciones/replace-from-excel",
        data={"confirm_replace": "false"},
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


def test_replace_from_excel_rejects_future_fecha_solicitud(client):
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
        "/api/situaciones/replace-from-excel",
        data={"confirm_replace": "true"},
        files=files,
        headers=auth_headers(token),
    )

    assert response.status_code == 400
    assert "fecha de solicitud" in str(response.json().get("detail", "")).lower()


def test_replace_from_excel_rejects_duplicate_cedula_with_conflicting_identity(client):
    token = login(client, "superadmin", "SuperAdmin123!")
    files = {
        "file": (
            "carga_conflicto_cedula.xlsx",
            create_excel_with_conflicting_duplicate_cedula(),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
    }

    response = client.post(
        "/api/situaciones/replace-from-excel",
        data={"confirm_replace": "true"},
        files=files,
        headers=auth_headers(token),
    )

    assert response.status_code == 400
    detail = str(response.json().get("detail", "")).lower()
    assert "cédula" in detail or "cedula" in detail
    assert "distintos" in detail


def test_replace_from_excel_accepts_datetime_typed_fecha_solicitud(client):
    token = login(client, "superadmin", "SuperAdmin123!")
    files = {
        "file": (
            "carga_datetime.xlsx",
            create_excel_with_datetime_cell(),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
    }

    response = client.post(
        "/api/situaciones/replace-from-excel",
        data={"confirm_replace": "true"},
        files=files,
        headers=auth_headers(token),
    )

    assert response.status_code == 200
    assert response.json().get("exitoso") is True
    assert response.json().get("registros_actualizados") == 1


def test_replace_from_excel_invalid_tipificacion_includes_row_number(client):
    token = login(client, "superadmin", "SuperAdmin123!")
    files = {
        "file": (
            "carga_tipificacion_invalida.xlsx",
            create_excel_with_invalid_tipificacion(),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
    }

    response = client.post(
        "/api/situaciones/replace-from-excel",
        data={"confirm_replace": "true"},
        files=files,
        headers=auth_headers(token),
    )

    assert response.status_code == 400
    detail = str(response.json().get("detail", ""))
    assert "Fila 3" in detail
    assert "Situación Administrativa Especial inválida" in detail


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
