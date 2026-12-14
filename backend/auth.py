import hashlib
import os
import smtplib
import ssl
from datetime import timedelta
from email.message import EmailMessage
from secrets import token_hex, token_urlsafe
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import Field

from .common import DB, Email, Input, Name, Password, Phone, now, password_hash, password_matches, record, reply, user_view

router = APIRouter(prefix="/api/auth", tags=["account"])
COOKIE = "quickbite_python"
SESSION_AGE = int(timedelta(days=7).total_seconds())
FALLBACK_HASH = password_hash(token_urlsafe(24))


class Credentials(Input):
    email: Email
    password: Password


class Signup(Credentials):
    name: Name


class Profile(Input):
    name: Name
    phone: Phone | Literal[""] = ""


class ChangePassword(Input):
    current: Password
    password: Password


class Forgot(Input):
    email: Email


class Reset(Input):
    token: str = Field(pattern="^[0-9a-f]{64}$")
    password: Password


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def session_user(request: Request, db: DB):
    token = request.cookies.get(COOKIE)
    if not token or len(token) != 43:
        return None
    session = db.sessions.find_one({"_id": digest(token), "expires": {"$gt": now()}})
    if session is None:
        return None
    user = db.users.find_one({"_id": session["user"], "active": True})
    if user is not None and user.get("sessionVersion", "") == session["version"]:
        return user
    return None


def signed_in(user: Annotated[dict | None, Depends(session_user)]):
    if user is None:
        raise HTTPException(401, "Sign in to continue.")
    return user


Member = Annotated[dict, Depends(signed_in)]


def administrator(user: Member):
    if user["role"] != "admin":
        raise HTTPException(403, "Administrator access is required.")
    return user


Admin = Annotated[dict, Depends(administrator)]


def start_session(db, request, response, user):
    old = request.cookies.get(COOKIE)
    if old:
        db.sessions.delete_one({"_id": digest(old)})
    token = token_urlsafe(32)
    db.sessions.insert_one({"_id": digest(token), "user": user["_id"], "version": user.get("sessionVersion", ""),
                            "expires": now() + timedelta(seconds=SESSION_AGE)})
    response.set_cookie(COOKIE, token, max_age=SESSION_AGE, httponly=True, samesite="lax",
                        secure=os.environ.get("QUICKBITE_SECURE_COOKIE") == "true")


@router.post("/signup", status_code=201)
def signup(data: Signup, db: DB, request: Request, response: Response):
    user = record(name=data.name, email=data.email, phone="", role="customer", active=True,
                  wishlist=[], password=password_hash(data.password))
    db.users.insert_one(user)
    start_session(db, request, response, user)
    return reply(user_view(user))


@router.post("/login")
def login(data: Credentials, db: DB, request: Request, response: Response):
    user = db.users.find_one({"email": data.email, "active": True})
    if not password_matches(data.password, user["password"] if user else FALLBACK_HASH) or user is None:
        raise HTTPException(401, "Email or password was incorrect.")
    start_session(db, request, response, user)
    return reply(user_view(user))


@router.post("/logout")
def logout(db: DB, request: Request, response: Response):
    token = request.cookies.get(COOKIE)
    if token:
        db.sessions.delete_one({"_id": digest(token)})
    response.delete_cookie(COOKIE)
    return reply()


@router.get("/session")
def session(user: Annotated[dict | None, Depends(session_user)]):
    return reply(user_view(user) if user else None)


@router.get("/me")
def get_profile(user: Member):
    return reply(user_view(user))


@router.patch("/me")
def update_profile(data: Profile, db: DB, user: Member):
    fields = data.model_dump()
    db.users.update_one({"_id": user["_id"]}, {"$set": fields})
    return reply(user_view(user | fields))


@router.post("/change-password")
def change_password(data: ChangePassword, db: DB, user: Member, request: Request, response: Response):
    if not password_matches(data.current, user["password"]):
        raise HTTPException(400, "The current password is incorrect.")
    fields = {"password": password_hash(data.password), "sessionVersion": token_hex(16)}
    result = db.users.update_one({"_id": user["_id"], "password": user["password"], "active": True},
                                 {"$set": fields, "$unset": {"resetHash": "", "resetExpires": ""}})
    if not result.modified_count:
        raise HTTPException(409, "Your account changed. Sign in and try again.")
    start_session(db, request, response, user | fields)
    return reply()


def mail_enabled():
    return bool(os.environ.get("SMTP_HOST") and os.environ.get("SMTP_FROM"))


def send_mail(to, subject, body, reply_to=None):
    message = EmailMessage()
    message["From"] = os.environ["SMTP_FROM"]
    message["To"] = to
    message["Subject"] = subject
    if reply_to:
        message["Reply-To"] = reply_to
    message.set_content(body)
    host = os.environ["SMTP_HOST"]
    port = int(os.environ.get("SMTP_PORT", "587"))
    context = ssl.create_default_context()
    client = smtplib.SMTP_SSL(host, port, timeout=8, context=context) if port == 465 else smtplib.SMTP(host, port, timeout=8)
    with client:
        if port != 465:
            client.starttls(context=context)
        if os.environ.get("SMTP_USER"):
            client.login(os.environ["SMTP_USER"], os.environ.get("SMTP_PASS", ""))
        client.send_message(message)


@router.post("/forgot-password")
def forgot_password(data: Forgot, db: DB):
    if not mail_enabled():
        raise HTTPException(503, "Password reset email is unavailable. Ask the local administrator to configure SMTP.")
    url = os.environ.get("QUICKBITE_PUBLIC_URL", "http://127.0.0.1:8000").rstrip("/")
    token = token_hex(32)
    result = db.users.update_one({"email": data.email, "active": True},
                                 {"$set": {"resetHash": digest(token), "resetExpires": now() + timedelta(minutes=30)}})
    if result.matched_count:
        try:
            send_mail(data.email, "Reset your QuickBite password", f"{url}/reset-password?token={token}")
        except (OSError, smtplib.SMTPException):
            raise HTTPException(503, "Email could not be sent. Try again later.") from None
    return reply({"message": "If this address is registered, a password reset link will arrive by email."})


@router.post("/reset-password")
def reset_password(data: Reset, db: DB):
    result = db.users.update_one(
        {"active": True, "resetHash": digest(data.token), "resetExpires": {"$gt": now()}},
        {"$set": {"password": password_hash(data.password), "sessionVersion": token_hex(16)},
         "$unset": {"resetHash": "", "resetExpires": ""}},
    )
    if not result.modified_count:
        raise HTTPException(400, "This password reset link is invalid or expired.")
    return reply()
