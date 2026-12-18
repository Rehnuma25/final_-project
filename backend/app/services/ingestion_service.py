from pathlib import Path
from hashlib import sha256

from fastapi import UploadFile


ALLOWED_EXTENSIONS = {
    ".pdf",
    ".csv",
    ".xlsx",
    ".xls",
    ".png",
    ".jpg",
    ".jpeg",
    "gif",
}


class IngestionService:

    @staticmethod
    def validate_file(filename: str) -> str:
        extension = Path(filename).suffix.lower()

        if extension not in ALLOWED_EXTENSIONS:
            raise ValueError(
                f"Unsupported file type: {extension}"
            )

        return extension

    @staticmethod
    async def save_file(
        upload_file: UploadFile,
        destination: Path,
    ) -> tuple[int, str]:

        destination.parent.mkdir(
            parents=True,
            exist_ok=True,
        )

        total_size = 0
        file_hash = sha256()

        with destination.open("wb") as buffer:

            while True:
                chunk = await upload_file.read(1024 * 1024)

                if not chunk:
                    break

                buffer.write(chunk)

                total_size += len(chunk)

                file_hash.update(chunk)

        return total_size, file_hash.hexdigest()