from pathlib import Path
from zipfile import ZipFile, BadZipFile

from fastapi import UploadFile


class ArchiveService:
    """
    Secure ZIP archive handling service.

    Responsibilities:
    - Validate ZIP files
    - Prevent path traversal
    - Extract files safely
    - Return extracted file paths
    """

    MAX_FILES = 10_000
    MAX_UNCOMPRESSED_SIZE = 5 * 1024 * 1024 * 1024  # 5 GB

    @staticmethod
    def is_zip(filename: str) -> bool:
        """
        Check whether a file is a ZIP archive.
        """

        return (
            Path(filename)
            .suffix
            .lower()
            == ".zip"
        )

    @staticmethod
    def _safe_path(
        extraction_directory: Path,
        member_name: str,
    ) -> Path:
        """
        Prevent ZIP path traversal attacks.
        """

        destination = (
            extraction_directory
            / member_name
        ).resolve()

        base = extraction_directory.resolve()

        try:
            destination.relative_to(base)
        except ValueError as exc:
            raise ValueError(
                "Unsafe ZIP archive path detected."
            ) from exc

        return destination

    @classmethod
    def extract_zip(
        cls,
        zip_path: str,
        output_directory: str,
    ) -> list[str]:
        """
        Securely extract a ZIP archive.

        Returns:
            List of extracted file paths.
        """

        zip_file_path = Path(zip_path)
        extraction_directory = Path(
            output_directory
        )

        extraction_directory.mkdir(
            parents=True,
            exist_ok=True,
        )

        extracted_files: list[str] = []

        try:
            with ZipFile(
                zip_file_path,
                "r",
            ) as archive:

                members = archive.infolist()

                if len(members) > cls.MAX_FILES:
                    raise ValueError(
                        "ZIP archive contains too many files."
                    )

                total_size = 0

                for member in members:

                    # Ignore directories
                    if member.is_dir():
                        continue

                    total_size += member.file_size

                    if (
                        total_size
                        > cls.MAX_UNCOMPRESSED_SIZE
                    ):
                        raise ValueError(
                            "ZIP archive is too large after extraction."
                        )

                    destination = cls._safe_path(
                        extraction_directory,
                        member.filename,
                    )

                    destination.parent.mkdir(
                        parents=True,
                        exist_ok=True,
                    )

                    with archive.open(
                        member,
                        "r",
                    ) as source:

                        with open(
                            destination,
                            "wb",
                        ) as target:

                            target.write(
                                source.read()
                            )

                    extracted_files.append(
                        str(destination)
                    )

        except BadZipFile as exc:

            raise ValueError(
                "Invalid or corrupted ZIP archive."
            ) from exc

        return extracted_files