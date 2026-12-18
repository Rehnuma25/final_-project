
import getpass

from sqlalchemy.orm import Session

from app.database.postgres import SessionLocal
from app.models.user import User
from app.api.auth import hash_password


def main():
    email = input("Manager email: ").strip().lower()
    new_password = getpass.getpass("Enter new password: ")
    confirm_password = getpass.getpass("Confirm new password: ")

    if len(new_password) < 12:
        print("Password must be at least 12 characters.")
        return

    if new_password != confirm_password:
        print("Passwords do not match.")
        return

    db: Session = SessionLocal()

    try:
        user = (
            db.query(User)
            .filter(
                User.email == email,
                User.role == "manager",
            )
            .first()
        )

        if user is None:
            print("Manager account not found. No changes made.")
            return

        user.password_hash = hash_password(new_password)
        user.is_active = True

        db.commit()

        print("Manager password updated successfully.")

    except Exception:
        db.rollback()
        raise

    finally:
        db.close()


if __name__ == "__main__":
    main()
