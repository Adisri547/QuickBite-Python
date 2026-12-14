from fastapi import APIRouter, HTTPException
from pymongo import ReturnDocument

from .auth import Member
from .catalog import populate_foods
from .common import Address, Cart, DB, ID, Input, found, record, reply, stamp

router = APIRouter(prefix="/api/account", tags=["customer"])


class Saved(Input):
    saved: bool


@router.get("/cart")
def get_cart(db: DB, user: Member):
    cart = db.carts.find_one({"_id": user["_id"]})
    return reply(cart["lines"] if cart else [])


@router.put("/cart")
def set_cart(data: Cart, db: DB, user: Member):
    lines = data.selections()
    db.carts.update_one({"_id": user["_id"]}, {"$set": {"lines": lines}}, upsert=True)
    return reply(lines)


@router.get("/wishlist")
def wishlist(db: DB, user: Member):
    foods = db.foods.find({"_id": {"$in": user.get("wishlist", [])}, "deleted": False})
    return reply(populate_foods(db, list(foods)))


@router.put("/wishlist/{food_id}")
def set_wishlist(food_id: ID, data: Saved, db: DB, user: Member):
    if data.saved:
        found(db.foods.find_one({"_id": food_id, "deleted": False}), "This dish is unavailable.")
    db.users.update_one({"_id": user["_id"]}, {"$addToSet" if data.saved else "$pull": {"wishlist": food_id}})
    return reply({"saved": data.saved})


@router.get("/addresses")
def addresses(db: DB, user: Member):
    return reply(list(db.addresses.find({"user": user["_id"]}).sort("createdAt", -1).limit(20)))


@router.post("/addresses", status_code=201)
def add_address(data: Address, db: DB, user: Member):
    address = record(user=user["_id"], **data.model_dump())
    # A unique slot enforces the limit even when two requests add addresses together.
    from pymongo.errors import DuplicateKeyError

    used = {item["slot"] for item in db.addresses.find({"user": user["_id"]}, {"slot": 1})}
    for slot in range(20):
        if slot in used:
            continue
        try:
            db.addresses.insert_one(address | {"slot": slot})
            return reply(address)
        except DuplicateKeyError:
            continue
    raise HTTPException(409, "You can save up to 20 addresses.")


@router.patch("/addresses/{address_id}")
def edit_address(address_id: ID, data: Address, db: DB, user: Member):
    address = db.addresses.find_one_and_update({"_id": address_id, "user": user["_id"]},
                                               {"$set": data.model_dump()}, return_document=ReturnDocument.AFTER)
    return reply(found(address))


@router.delete("/addresses/{address_id}")
def remove_address(address_id: ID, db: DB, user: Member):
    found(db.addresses.find_one_and_delete({"_id": address_id, "user": user["_id"]}))
    return reply()


@router.get("/notifications")
def notifications(db: DB, user: Member):
    read_at = user.get("notificationsReadAt", "")
    orders = db.orders.find({"user": user["_id"], "isSample": {"$ne": True}, "timeline.0": {"$exists": True}}).sort("updatedAt", -1).limit(100)
    items = [
        {"_id": f"{order['_id']}-{event['status']}", "order": order["_id"], "createdAt": event["at"],
         "read": event["at"] <= read_at,
         "message": f"Order {order['number']} is {event['status'].replace('_', ' ')}."}
        for order in orders for event in order["timeline"]
    ]
    return reply(sorted(items, key=lambda item: item["createdAt"], reverse=True)[:100])


@router.patch("/notifications/read")
def mark_read(db: DB, user: Member):
    db.users.update_one({"_id": user["_id"]}, {"$max": {"notificationsReadAt": stamp()}})
    return reply()
