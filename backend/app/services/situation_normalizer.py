import unicodedata

from app.services.constants import SITUACIONES_PERMITIDAS


def normalize_text(value: str) -> str:
    base = " ".join(value.strip().split())
    without_accents = "".join(
        c for c in unicodedata.normalize("NFD", base) if unicodedata.category(c) != "Mn"
    )
    return without_accents.casefold()


CANONICAL_BY_NORMALIZED = {
    normalize_text(item): item for item in SITUACIONES_PERMITIDAS
}


def canonicalize_situacion(value: str) -> str:
    normalized = normalize_text(value)
    canonical = CANONICAL_BY_NORMALIZED.get(normalized)
    if not canonical:
        raise ValueError("Situación Administrativa Especial inválida")
    return canonical
