import logging
import os
import re
import smtplib
from typing import Annotated, Literal

from fastapi import APIRouter, BackgroundTasks, HTTPException, Query
from pydantic import Field

from .common import DB, Email, Input, Name, Quote, found, now, record, reply

router = APIRouter(prefix="/api/catalog", tags=["menu"])


class Contact(Input):
    name: Name
    email: Email
    subject: str = Field(min_length=3, max_length=120)
    message: str = Field(min_length=12, max_length=1800)


def populate_foods(db, foods):
    restaurants = {item["_id"]: item for item in db.restaurants.find({"_id": {"$in": [food["restaurant"] for food in foods]}})}
    categories = {item["_id"]: item for item in db.categories.find({"_id": {"$in": [food["category"] for food in foods]}})}
    ratings = {
        item["_id"]: item for item in db.reviews.aggregate([
            {"$match": {"food": {"$in": [food["_id"] for food in foods]}, "isSample": {"$ne": True}}},
            {"$group": {"_id": "$food", "count": {"$sum": 1}, "total": {"$sum": "$rating"}}},
        ])
    }
    result = []
    for food in foods:
        kitchen, category = restaurants.get(food["restaurant"]), categories.get(food["category"])
        if not kitchen or not category:
            continue
        item = food | {"restaurant": kitchen, "category": category}
        if (new_rating := ratings.get(food["_id"])):
            count = food["ratingCount"] + new_rating["count"]
            total = food["rating"] * food["ratingCount"] + new_rating["total"]
            item.update(rating=round(total / count, 2), ratingCount=count)
        result.append(item)
    return result


def display_reviews(db, query, limit, include_food=False):
    reviews = list(db.reviews.find(query).sort("createdAt", -1).limit(limit))
    names = {item["_id"]: item for item in db.users.find({"_id": {"$in": [review["user"] for review in reviews]}}, {"name": 1})}
    dishes = {}
    if include_food:
        dishes = {item["_id"]: item for item in db.foods.find(
            {"_id": {"$in": [review["food"] for review in reviews]}}, {"name": 1, "slug": 1, "deleted": 1})}
    for review in reviews:
        review["user"] = names.get(review["user"])
        if include_food:
            review["food"] = dishes.get(review["food"])
    return reviews


def current_coupons():
    return {"active": True, "$or": [{"expires": None}, {"expires": {"$gt": now()}}]}


def quote_cart(db, data):
    selections = data.selections()
    dishes = {item["_id"]: item for item in db.foods.find({"_id": {"$in": [line["food"] for line in selections]}})}
    kitchens = {item["_id"]: item for item in db.restaurants.find(
        {"active": True, "_id": {"$in": [food["restaurant"] for food in dishes.values()]}})}
    lines, unavailable, used, seen = [], [], {}, set()
    for selection in selections:
        key = (selection["food"], tuple(selection["options"]))
        if key in seen:
            raise HTTPException(400, "Combine identical cart selections before checkout.")
        seen.add(key)
        dish = dishes.get(selection["food"], {})
        kitchen = kitchens.get(dish.get("restaurant"))
        options = {item["name"]: item for item in dish.get("options", [])}
        if not dish.get("available") or dish.get("deleted") or not kitchen or not options.keys() >= set(selection["options"]):
            unavailable.append(selection | {"name": dish.get("name", "Unavailable dish")})
            continue
        used[kitchen["_id"]] = kitchen["eta"]
        lines.append({"food": dish["_id"], "name": dish["name"], "image": dish["image"], "price": dish["price"],
                      "restaurant": kitchen["_id"], "restaurantName": kitchen["name"], "quantity": selection["quantity"],
                      "options": [options[name] for name in selection["options"]]})
    subtotal = sum(line["quantity"] * (line["price"] + sum(item["price"] for item in line["options"])) for line in lines)
    delivery = len(used) * 3500
    code, discount = data.coupon.upper(), 0
    if code:
        coupon = db.coupons.find_one({"code": code, **current_coupons()})
        if not coupon:
            raise HTTPException(422, "That coupon is invalid or expired.")
        if subtotal < coupon["minimum"]:
            raise HTTPException(422, f"This code needs a food subtotal of at least ₹{coupon['minimum'] / 100:,.2f}.")
        value = coupon["value"] if coupon["kind"] == "fixed" else int(subtotal * coupon["value"] / 100 + 0.5)
        discount = min(subtotal, coupon["cap"] or subtotal, value)
    taxes = (subtotal - discount + 10) // 20
    totals = {"subtotal": subtotal, "delivery": delivery, "taxes": taxes, "discount": discount,
              "total": subtotal - discount + taxes + delivery, "eta": max(used.values(), default=0), "coupon": code}
    return {"lines": lines, "unavailable": unavailable, "totals": totals}


@router.get("/config")
def config():
    return reply({"payment": "simulated"})


@router.get("/categories")
def categories(db: DB):
    return reply(list(db.categories.find().sort([("createdAt", 1), ("seedOrder", 1)])))


@router.get("/restaurants")
def restaurants(db: DB):
    return reply(list(db.restaurants.find({"active": True}).sort("rating", -1).limit(100)))


@router.get("/restaurants/{slug}")
def restaurant(slug: str, db: DB):
    return reply(found(db.restaurants.find_one({"slug": slug, "active": True})))


@router.get("/foods")
def foods(
    db: DB, q: Annotated[str, Query(max_length=80)] = "", category: Annotated[str | None, Query(max_length=140)] = None,
    restaurant: Annotated[str | None, Query(max_length=140)] = None, vegetarian: bool | None = None,
    maxPrice: Annotated[float | None, Query(ge=0, le=100_000)] = None,
    minRating: Annotated[float | None, Query(ge=0, le=5)] = None,
    maxEta: Annotated[int | None, Query(ge=0, le=150)] = None,
    sort: Literal["recommended", "price", "price-desc", "rating", "delivery"] = "recommended",
    group: Literal["featured", "bestseller", "offers"] | None = None,
    page: Annotated[int, Query(ge=1, le=1000)] = 1, limit: Annotated[int, Query(ge=1, le=100)] = 48,
):
    kitchen_filter = {"active": True}
    if restaurant:
        kitchen_filter["slug"] = restaurant
    if maxEta is not None:
        kitchen_filter["eta"] = {"$lte": maxEta}
    kitchen_ids = [item["_id"] for item in db.restaurants.find(kitchen_filter, {"_id": 1})]
    query = {"deleted": False, "restaurant": {"$in": kitchen_ids}}
    if category:
        selection = db.categories.find_one({"slug": category}, {"_id": 1})
        query["category"] = selection["_id"] if selection else None
    if vegetarian is not None:
        query["veg"] = vegetarian
    if maxPrice is not None:
        query["price"] = {"$lte": round(maxPrice * 100)}
    if group == "offers":
        query["$expr"] = {"$gt": ["$originalPrice", "$price"]}
    elif group:
        query[group] = True
    if q.strip():
        match = re.compile(re.escape(q.strip()), re.IGNORECASE)
        matching_kitchens = [item["_id"] for item in db.restaurants.find({"name": match}, {"_id": 1})]
        matching_categories = [item["_id"] for item in db.categories.find({"name": match}, {"_id": 1})]
        query["$or"] = [{"name": match}, {"description": match}, {"restaurant": {"$in": matching_kitchens}},
                        {"category": {"$in": matching_categories}}]
    items = populate_foods(db, list(db.foods.find(query)))
    if minRating is not None:
        items = [item for item in items if item["rating"] >= minRating]
    sort_key = {
        "recommended": lambda item: (not item["featured"], item.get("seedOrder", 1000), item["createdAt"]),
        "price": lambda item: item["price"],
        "price-desc": lambda item: -item["price"],
        "rating": lambda item: -item["rating"],
        "delivery": lambda item: item["restaurant"]["eta"],
    }
    items.sort(key=sort_key[sort])
    return reply({"items": items[(page - 1) * limit:page * limit], "count": len(items), "page": page, "limit": limit})


@router.get("/foods/{slug}")
def food(slug: str, db: DB):
    item = found(db.foods.find_one({"slug": slug, "deleted": False}))
    populated = populate_foods(db, [item])
    if not populated or not populated[0]["restaurant"]["active"]:
        raise HTTPException(404, "This kitchen is currently closed.")
    return reply({"food": populated[0], "reviews": display_reviews(db, {"food": item["_id"]}, 30)})


@router.get("/offers")
def offers(db: DB):
    return reply(list(db.coupons.find(current_coupons()).sort("value", -1).limit(12)))


@router.get("/reviews")
def reviews(db: DB):
    return reply(display_reviews(db, {}, 12, include_food=True))


@router.post("/quote")
def quote(data: Quote, db: DB):
    return reply(quote_cart(db, data))


def forward_contact(data):
    from .auth import mail_enabled, send_mail

    inbox = os.environ.get("SUPPORT_INBOX")
    if inbox and mail_enabled():
        try:
            send_mail(inbox, f"QuickBite support: {data.subject}", data.message, reply_to=data.email)
        except (OSError, smtplib.SMTPException):
            logging.getLogger(__name__).warning("Support email forwarding failed")


@router.post("/contact", status_code=201)
def contact(data: Contact, db: DB, tasks: BackgroundTasks):
    item = record(**data.model_dump())
    db.messages.insert_one(item)
    tasks.add_task(forward_contact, data)
    return reply({"id": item["_id"]})
