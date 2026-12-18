
from getpass import getpass

from app.database.postgres import get_db
from app.models.user import User

CURRENT_EMAIL = "user@example.com"

new_email = input("Enter new admin email: ").strip().lower()

if not new_email or "@" not in new_email:
    print("ERROR: Enter a valid email address.")
    raise SystemExit(1)

db_generator = get_db()
db = next(db_generator)

try:
    user = (
        db.query(User)
        .filter(User.email == CURRENT_EMAIL)
        .first()
    )

    if user is None:
        print("ERROR: Admin account not found.")
        raise SystemExit(1)

    if user.role != "admin":
        print("ERROR: This account is not an admin.")
        raise SystemExit(1)

    existing = (
        db.query(User)
        .filter(User.email == new_email)
        .first()
    )

    if existing and existing.id != user.id:
        print("ERROR: This email is already in use.")
        raise SystemExit(1)

    print("Account found:", user.id)
    print("Current email:", user.email)
    print("New email:", new_email)

    confirm = input("Type YES to confirm: ")

    if confirm == "YES":
        user.email = new_email
        db.commit()
        print("SUCCESS: Admin email updated.")
    else:
        print("Cancelled. No changes made.")

except Exception:
    db.rollback()
    raise

finally:
    db.close()
    db_generator.close()
