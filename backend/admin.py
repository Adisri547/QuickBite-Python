from collections import defaultdict
from datetime import date, datetime, time, timedelta, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, File, HTTPException, Request, UploadFile
from pydantic import Field, StringConstraints, model_validator
from pymongo import ReturnDocument

from .auth import Admin
from .catalog import display_reviews
from .common import DB, ID, Input, Money, OptionName, found, now, record, reply
from .orders import OrderStatus, order_view, transition

router = APIRouter(prefix="/api/admin", tags=["admin"])
Kind = Literal["foods", "restaurants", "categories", "coupons"]
INDIA = timezone(timedelta(hours=5, minutes=30))


class Category(Input):
    name: str = Field(min_length=1, max_length=120)
    slug: str = Field(max_length=120, pattern="^[a-z0-9]+(?:-[a-z0-9]+)*$")
    image: str = Field(max_length=500, pattern=r"^/(food|uploads)/[a-zA-Z0-9_-][a-zA-Z0-9_.-]*\.(jpg|jpeg|png|webp)$")


class Restaurant(Category):
    description: str = Field(min_length=1, max_length=450)
    area: str = Field(min_length=1, max_length=120)
    rating: float = Field(ge=0, le=5)
    eta: int = Field(ge=5, le=150, strict=True)
    active: bool


class Option(Input):
    name: OptionName
    price: Money


class Food(Category):
    description: str = Field(min_length=1, max_length=500)
    restaurant: ID
    category: ID
    price: Money
    originalPrice: Money
    veg: bool
    available: bool
    featured: bool
    bestseller: bool
    options: list[Option] = Field(max_length=8)

    @model_validator(mode="after")
    def valid_menu_item(self):
        if self.originalPrice < self.price or self.price < 100:
            raise ValueError("Enter a valid sale price and a regular price at least as high.")
        if len({option.name for option in self.options}) != len(self.options):
            raise ValueError("Option names must be unique.")
        return self


class Coupon(Input):
    code: Annotated[str, StringConstraints(to_upper=True, pattern="^[A-Za-z0-9-]{3,24}$")]
    kind: Literal["percent", "fixed"]
    value: Money
    minimum: Money
    cap: Money
    active: bool
    expires: date | None

    @model_validator(mode="after")
    def valid_discount(self):
        if self.value == 0 or self.kind == "percent" and self.value > 100:
            raise ValueError("Enter a positive discount. A percentage cannot exceed 100.")
        return self


class Status(Input):
    status: OrderStatus


class Activation(Input):
    active: bool


SCHEMAS = {"foods": Food, "restaurants": Restaurant, "categories": Category, "coupons": Coupon}


def fields(db, kind, data):
    item = SCHEMAS[kind].model_validate(data).model_dump()
    if kind == "foods":
        if not db.restaurants.find_one({"_id": item["restaurant"]}) or not db.categories.find_one({"_id": item["category"]}):
            raise HTTPException(422, "Choose an existing restaurant and category.")
    if kind == "coupons" and item["expires"]:
        item["expires"] = datetime.combine(item["expires"], time(23, 59, 59), INDIA)
    return item


def admin_order_list(db, limit):
    orders = list(db.orders.find({"paymentStatus": {"$ne": "pending"}}).sort("createdAt", -1).limit(limit))
    users = {user["_id"]: user for user in db.users.find({"_id": {"$in": [order["user"] for order in orders]}},
                                                       {"name": 1, "email": 1})}
    return [order_view(order) | {"user": users.get(order["user"])} for order in orders]


@router.get("/analytics")
def analytics(db: DB, admin: Admin):
    start = now().date() - timedelta(days=13)
    totals = defaultdict(int)
    revenue = 0
    for order in db.orders.find({"paymentStatus": {"$in": ["paid", "cash_paid"]}, "status": {"$ne": "cancelled"}},
                                {"totals.total": 1, "paidAt": 1}):
        amount = order["totals"]["total"]
        revenue += amount
        totals[order["paidAt"][:10]] += amount
    days = [(start + timedelta(days=index)).isoformat() for index in range(14)]
    return reply({"orders": db.orders.count_documents({"paymentStatus": {"$ne": "pending"}}),
                  "customers": db.users.count_documents({"role": "customer"}),
                  "restaurants": db.restaurants.count_documents({}), "revenue": revenue,
                  "recent": admin_order_list(db, 8), "series": [{"day": day, "total": totals[day]} for day in days]})


@router.get("/orders")
def orders(db: DB, admin: Admin):
    return reply(admin_order_list(db, 250))


@router.patch("/orders/{order_id}")
def update_order(order_id: ID, data: Status, db: DB, admin: Admin):
    return reply(order_view(transition(db, found(db.orders.find_one({"_id": order_id})), data.status)))


@router.get("/users")
def users(db: DB, admin: Admin):
    projection = {field: 1 for field in ("name", "email", "phone", "role", "active", "createdAt")}
    return reply(list(db.users.find({}, projection).sort("createdAt", -1).limit(250)))


@router.patch("/users/{user_id}")
def activate(user_id: ID, data: Activation, db: DB, admin: Admin):
    from secrets import token_hex

    found(db.users.find_one_and_update({"_id": user_id, "role": "customer"},
                                      {"$set": {"active": data.active, "sessionVersion": token_hex(16)}}))
    return reply({"id": user_id, "active": data.active})


@router.get("/reviews")
def reviews(db: DB, admin: Admin):
    return reply(display_reviews(db, {}, 250, include_food=True))


@router.get("/messages")
def messages(db: DB, admin: Admin):
    return reply(list(db.messages.find().sort("createdAt", -1).limit(250)))


@router.post("/upload", status_code=201)
def upload(request: Request, admin: Admin, image: Annotated[UploadFile, File()]):
    from secrets import token_hex

    limit = 5 * 1024 * 1024
    data = image.file.read(limit + 1)
    if data.startswith(b"\xff\xd8\xff"):
        extension = "jpg"
    elif data.startswith(b"\x89PNG\r\n\x1a\n"):
        extension = "png"
    elif data.startswith(b"RIFF") and data[8:12] == b"WEBP":
        extension = "webp"
    else:
        extension = None
    if not extension or len(data) > limit:
        raise HTTPException(400, "Choose a JPEG, PNG or WebP image under 5 MB.")
    name = f"{token_hex(16)}.{extension}"
    with (request.app.state.uploads / name).open("xb") as output:
        output.write(data)
    return reply({"image": f"/uploads/{name}"})


@router.get("/{kind}")
def list_items(kind: Kind, db: DB, admin: Admin):
    return reply(list(db[kind].find({"deleted": False} if kind == "foods" else {}).sort("createdAt", -1).limit(1000)))


@router.post("/{kind}", status_code=201)
def create_item(kind: Kind, data: dict, db: DB, admin: Admin):
    item = record(**fields(db, kind, data))
    if kind == "foods":
        item.update(rating=0, ratingCount=0, deleted=False)
    db[kind].insert_one(item)
    return reply(item)


@router.patch("/{kind}/{item_id}")
def update_item(kind: Kind, item_id: ID, data: dict, db: DB, admin: Admin):
    query = {"_id": item_id}
    if kind == "foods":
        query["deleted"] = False
    result = db[kind].find_one_and_update(query, {"$set": fields(db, kind, data)},
                                          return_document=ReturnDocument.AFTER)
    return reply(found(result))


@router.delete("/{kind}/{item_id}")
def delete_item(kind: Kind, item_id: ID, db: DB, admin: Admin):
    reference = {"categories": "category", "restaurants": "restaurant"}.get(kind)
    if reference and db.foods.find_one({reference: item_id, "deleted": False}):
        raise HTTPException(409, "Reassign or delete dishes using this record first.")
    if kind == "foods":
        found(db.foods.find_one_and_update({"_id": item_id, "deleted": False},
                                          {"$set": {"deleted": True, "available": False, "slug": f"removed-{item_id}"}}))
    else:
        found(db[kind].find_one_and_delete({"_id": item_id}))
    return reply()
