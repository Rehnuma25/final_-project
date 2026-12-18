
from app.database.postgres import get_db
from app.models.user import User

ADMIN_EMAIL = "user@example.com"

db_generator = get_db()
db = next(db_generator)

try:
    user = (
        db.query(User)
        .filter(User.email == ADMIN_EMAIL)
        .first()
    )

    if user is None:
        print(f"ERROR: Account not found: {ADMIN_EMAIL}")

    else:
        print("Account found:")
        print("User ID:", user.id)
        print("Email:", user.email)
        print("Current role:", user.role)

        confirm = input(
            "Make THIS account admin? Type YES to confirm: "
        )

        if confirm == "YES":
            user.role = "admin"
            db.commit()
            db.refresh(user)

            print("SUCCESS: Role updated.")
            print("New role:", user.role)
        else:
            print("Cancelled. No changes made.")

except Exception:
    db.rollback()
    raise

finally:
    db.close()
    db_generator.close()
