import json
from hashlib import sha256
from secrets import token_hex
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException
from pydantic import Field
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from .auth import Member
from .catalog import quote_cart
from .common import Address, DB, ID, Input, Money, Quote, STAGES, found, record, reply, stamp

router = APIRouter(prefix="/api/orders", tags=["orders"])
OrderStatus = Literal["placed", "confirmed", "preparing", "ready", "out_for_delivery", "delivered", "cancelled"]


class Checkout(Quote):
    address: Address
    method: Literal["cod", "simulated"]
    expectedTotal: Money
    instructions: str = Field(default="", max_length=250)
    key: str = Field(min_length=8, max_length=120)


class Verification(Input):
    result: Literal["success", "failure", "cancelled"]


class Review(Input):
    food: ID
    rating: Annotated[int, Field(ge=1, le=5, strict=True)]
    comment: str = Field(min_length=3, max_length=600)


def order_view(order):
    return {key: value for key, value in order.items() if key not in {"key", "requestHash", "isSample"}}


def owned_order(db, user, order_id, include_pending=False):
    query = {"_id": order_id, "user": user["_id"]}
    if not include_pending:
        query["paymentStatus"] = {"$ne": "pending"}
    return found(db.orders.find_one(query))


def transition(db, order, target, customer=False):
    current = order["status"]
    if current == target and not customer:
        return order
    cancelling = target == "cancelled" and current in ("placed", "confirmed")
    advancing = current in STAGES[:-1] and target == STAGES[STAGES.index(current) + 1]
    if order["paymentStatus"] == "pending" or not (cancelling or advancing and not customer):
        raise HTTPException(409, "That status change is unavailable for this order.")
    at = stamp()
    fields = {"status": target, "updatedAt": at}
    if cancelling:
        fields["paymentStatus"] = "void"
    if target == "delivered" and order["paymentStatus"] == "cash_due":
        fields.update(paymentStatus="cash_paid", paidAt=at)
    saved = db.orders.find_one_and_update(
        {"_id": order["_id"], "status": current, "paymentStatus": order["paymentStatus"]},
        {"$set": fields, "$push": {"timeline": {"status": target, "at": at}}},
        return_document=ReturnDocument.AFTER,
    )
    if saved is None:
        raise HTTPException(409, "The order changed. Refresh to see its latest status.")
    return saved


@router.get("")
def orders(db: DB, user: Member):
    items = db.orders.find({"user": user["_id"], "paymentStatus": {"$ne": "pending"}}).sort("createdAt", -1).limit(100)
    return reply([order_view(item) for item in items])


@router.post("/checkout", status_code=201)
def checkout(data: Checkout, db: DB, user: Member):
    key = {"user": user["_id"], "key": data.key}
    payload = data.model_dump(exclude={"key", "lines"}) | {"lines": data.selections()}
    fingerprint = sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()
    order = db.orders.find_one(key)
    if order is None:
        quote = quote_cart(db, data)
        if quote["unavailable"] or not quote["lines"]:
            raise HTTPException(422, "Choose available dishes before checking out.")
        if quote["totals"]["total"] != data.expectedTotal:
            raise HTTPException(409, "Your total changed. Review your cart and try again.")
        at = stamp()
        cash = data.method == "cod"
        order = record(**key, requestHash=fingerprint, number=f"QB-{token_hex(6).upper()}", updatedAt=at,
                       status="placed", lines=quote["lines"], totals=quote["totals"], method=data.method,
                       paymentStatus="cash_due" if cash else "pending", address=data.address.model_dump(),
                       instructions=data.instructions, timeline=[{"status": "placed", "at": at}] if cash else [])
        try:
            db.orders.insert_one(order)
        except DuplicateKeyError:
            order = db.orders.find_one(key)
            if order is None:
                raise
    if order.get("requestHash") != fingerprint:
        raise HTTPException(409, "This checkout key is already attached to a different order.")
    return reply({"order": order_view(order), "completed": order["paymentStatus"] != "pending"})


@router.post("/{order_id}/verify")
def verify(order_id: ID, data: Verification, db: DB, user: Member):
    order = owned_order(db, user, order_id, include_pending=True)
    if order["method"] != "simulated":
        raise HTTPException(409, "This payment cannot be verified.")
    if data.result != "success":
        reason = "Simulated payment failed. Retry or choose Cash on Delivery." if data.result == "failure" else "Simulated payment cancelled."
        raise HTTPException(422, reason)
    at = stamp()
    paid = db.orders.find_one_and_update(
        {"_id": order_id, "paymentStatus": "pending"},
        {"$set": {"paymentStatus": "paid", "paidAt": at, "updatedAt": at, "timeline": [{"status": "placed", "at": at}]}},
        return_document=ReturnDocument.AFTER,
    )
    return reply(order_view(paid or owned_order(db, user, order_id)))


@router.get("/{order_id}")
def detail(order_id: ID, db: DB, user: Member):
    order = owned_order(db, user, order_id)
    return reply({"order": order_view(order), "reviews": list(db.reviews.find({"order": order_id, "user": user["_id"]}))})


@router.post("/{order_id}/cancel")
def cancel(order_id: ID, db: DB, user: Member):
    return reply(order_view(transition(db, owned_order(db, user, order_id), "cancelled", customer=True)))


@router.post("/{order_id}/reviews", status_code=201)
def review(order_id: ID, data: Review, db: DB, user: Member):
    order = owned_order(db, user, order_id)
    if order["status"] != "delivered" or not any(line["food"] == data.food for line in order["lines"]):
        raise HTTPException(403, "Reviews are available for dishes in delivered orders.")
    item = record(order=order_id, user=user["_id"], **data.model_dump())
    db.reviews.insert_one(item)
    return reply(item)
