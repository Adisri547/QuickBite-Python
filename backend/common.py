import re
from datetime import datetime, timezone
from hashlib import pbkdf2_hmac
from secrets import compare_digest, token_bytes, token_hex
from typing import Annotated

from fastapi import Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from pymongo.database import Database


def now():
    return datetime.now(timezone.utc)


def stamp():
    return now().isoformat(timespec="microseconds")


def record(**fields):
    return {"_id": token_hex(12), "createdAt": stamp(), **fields}


def reply(data=None):
    return {"ok": True, "data": data}


def found(value, message="This record could not be found."):
    if value is None:
        raise HTTPException(404, message)
    return value


def password_hash(password, salt=None):
    salt = salt or token_bytes(16)
    derived = pbkdf2_hmac("sha256", password.encode(), salt, 600_000)
    return f"{salt.hex()}:{derived.hex()}"


def password_matches(password, stored):
    salt, _ = stored.split(":")
    return compare_digest(password_hash(password, bytes.fromhex(salt)), stored)


def user_view(user):
    return {field: user[field] for field in ("name", "email", "phone", "role")} | {"id": user["_id"]}


def get_db(request: Request):
    return request.app.state.db


DB = Annotated[Database, Depends(get_db)]
ID = Annotated[str, StringConstraints(pattern="^[0-9a-f]{24}$")]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=70)]
Email = Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True, max_length=254,
                                         pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")]
Password = Annotated[str, StringConstraints(strip_whitespace=False, min_length=8, max_length=72)]
Phone = Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^(?:\+91[ -]?)?[6-9]\d{9}$")]
Money = Annotated[int, Field(ge=0, le=10_000_000, strict=True)]
OptionName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=55)]


class Input(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)


class Selection(Input):
    food: ID
    quantity: Annotated[int, Field(ge=1, le=20, strict=True)]
    options: list[OptionName] = Field(default_factory=list, max_length=8)


class Cart(Input):
    lines: list[Selection] = Field(max_length=35)

    def selections(self):
        return [{**line.model_dump(), "options": sorted(set(line.options))} for line in self.lines]


class Quote(Cart):
    coupon: str = Field(default="", max_length=24)


class Address(Input):
    label: str = Field(default="Home", min_length=1, max_length=30)
    name: Name
    phone: Phone
    house: str = Field(min_length=1, max_length=90)
    street: str = Field(min_length=1, max_length=150)
    landmark: str = Field(default="", max_length=120)
    city: str = Field(min_length=1, max_length=80)
    pin: str = Field(pattern=r"^[1-9]\d{5}$")


STAGES = ("placed", "confirmed", "preparing", "ready", "out_for_delivery", "delivered")


def slugify(value):
    return re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")
