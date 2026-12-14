import json
import os
from pathlib import Path

from .common import STAGES, password_hash, record, stamp


def seed(db):
    db.users.create_index("email", unique=True)
    db.sessions.create_index("expires", expireAfterSeconds=0)
    db.sessions.create_index("user")
    db.addresses.create_index([("user", 1), ("slot", 1)], unique=True)
    db.orders.create_index([("user", 1), ("key", 1)], unique=True)
    db.orders.create_index("number", unique=True)
    db.reviews.create_index([("order", 1), ("food", 1)], unique=True)
    db.reviews.create_index("food")
    for name, field in (("categories", "slug"), ("restaurants", "slug"), ("foods", "slug"), ("coupons", "code")):
        db[name].create_index(field, unique=True)

    if db.settings.find_one({"_id": "seed-v1"}):
        return

    menu = json.loads(Path(__file__).with_name("menu.json").read_text(encoding="utf-8"))
    for name in ("categories", "restaurants", "coupons"):
        key = "code" if name == "coupons" else "slug"
        for index, item in enumerate(menu[name]):
            insert(db[name], {key: item[key]}, record(seedOrder=index, **item))
    restaurants = {item["slug"]: item for item in db.restaurants.find()}
    categories = {item["slug"]: item for item in db.categories.find()}
    for index, item in enumerate(menu["foods"]):
        fields = {**item, "restaurant": restaurants[item["restaurant"]]["_id"],
                  "category": categories[item["category"]]["_id"], "deleted": False}
        insert(db.foods, {"slug": item["slug"]}, record(seedOrder=index, **fields))

    if os.environ.get("QUICKBITE_DEMO_ACCOUNTS", "true").lower() == "true":
        seed_demo(db)
    db.settings.update_one({"_id": "seed-v1"}, {"$setOnInsert": {"completed": stamp()}}, upsert=True)


def insert(collection, key, item):
    collection.update_one(key, {"$setOnInsert": item}, upsert=True)


def seed_demo(db):
    for role, name in (("customer", "Aditi Mehra"), ("admin", "QuickBite Admin")):
        email = f"{role}@quickbite.test"
        insert(db.users, {"email": email}, record(name=name, email=email, phone="", role=role, active=True,
                                                 wishlist=[], password=password_hash("QuickBite2026!")))
    user = db.users.find_one({"email": "customer@quickbite.test"})
    review_samples = {
        "classic-margherita": "The crust still had that lovely chew when it got here. The basil made the whole kitchen smell amazing.",
        "hyderabadi-chicken-biryani": "The biryani was hot and fragrant, and the raita was a nice touch. I’d order it again.",
        "warm-fudge-brownie": "The brownie was still warm. Perfect after dinner.",
    }
    for index, (slug, comment) in enumerate(review_samples.items()):
        food = db.foods.find_one({"slug": slug})
        kitchen = db.restaurants.find_one({"_id": food["restaurant"]})
        price = food["price"]
        tax = (price + 10) // 20
        time = stamp()
        key = {"user": user["_id"], "key": f"demo-review-{index}"}
        order = record(**key, number=f"QB-DEMO-{index}", status="delivered", method="cod", paymentStatus="cash_paid",
                       paidAt=time, timeline=[{"status": status, "at": time} for status in STAGES],
                       lines=[{"food": food["_id"], "restaurant": kitchen["_id"], "restaurantName": kitchen["name"],
                               "name": food["name"], "image": food["image"], "quantity": 1, "price": price, "options": []}],
                       totals={"subtotal": price, "delivery": 3500, "taxes": tax, "discount": 0,
                               "total": price + 3500 + tax, "eta": kitchen["eta"], "coupon": ""},
                       address={"label": "Home", "name": user["name"], "phone": "9876543210", "house": "12",
                                "street": "100 Feet Road", "city": "Bengaluru", "pin": "560038", "landmark": ""},
                       instructions="", isSample=True)
        insert(db.orders, key, order)
        order_id = db.orders.find_one(key)["_id"]
        review_key = {"order": order_id, "food": food["_id"]}
        insert(db.reviews, review_key, record(**review_key, user=user["_id"], rating=5, comment=comment, isSample=True))
