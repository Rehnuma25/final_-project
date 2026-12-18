
import bcrypt
from getpass import getpass

EMAIL = "user1@gmail.com"

print(f"Password reset for: {EMAIL}")

password = getpass("Enter your new password: ")
confirm_password = getpass("Confirm your new password: ")

if len(password) < 12:
    raise ValueError("Use a password with at least 12 characters.")

if password != confirm_password:
    raise ValueError("Passwords do not match.")

password_hash = bcrypt.hashpw(
    password.encode("utf-8"),
    bcrypt.gensalt(rounds=12)
)

print("\nGenerated bcrypt hash:")
print(password_hash.decode("utf-8"))
print("\nCopy this hash into your PostgreSQL UPDATE query.")
