from datetime import date, datetime
from zoneinfo import ZoneInfo


BOGOTA_TIMEZONE = ZoneInfo("America/Bogota")


def business_today() -> date:
    return datetime.now(BOGOTA_TIMEZONE).date()
