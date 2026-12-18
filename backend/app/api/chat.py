import logging
import json
import re
from pathlib import Path
from typing import Optional

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    UploadFile,
)
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool
from sqlalchemy import text
from app.database.postgres import get_db
from app.api.auth import get_current_user
from app.api.investigations import upload_documents

from app.models.chat import Chat
from app.models.chat_message import ChatMessage
from app.models.chat_attachment import ChatAttachment
from app.models.investigation import Investigation
from app.models.document import Document
import traceback
from app.services.plan_service import enforce_document_limit

try:
    from app.models.human_review_notification import HumanReviewNotification
except ImportError:
    HumanReviewNotification = None

from app.services.chat_service import ChatService
from app.services.report_service import ReportService
from app.services.daily_performance_service import record_activity
import mimetypes
from urllib.parse import quote
logger = logging.getLogger(__name__)

router = APIRouter(
    prefix="/chat",
    tags=["Chat"],
)

# ============================================================
# SCHEMAS
# ============================================================

class CreateChatRequest(BaseModel):
    # Retained for frontend compatibility.
    # The authenticated user's ID is always used instead.
    user_id: Optional[int] = None

    investigation_id: Optional[int] = None
    title: str = "New Investigation Chat"

class RenameChatRequest(BaseModel):
    title: str

class RenameAttachmentRequest(BaseModel):
    filename: str

class SendMessageRequest(BaseModel):
    message: str

# ============================================================
# COMMON HELPERS
# ============================================================

SUPPORTED_TYPES = {
    ".pdf",
    ".docx",
    ".txt",
    ".csv",
    ".xlsx",
    ".xls",
    ".jpg",
    ".jpeg",
    ".png",
    ".gif",
    ".zip",
}
IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg", ".avif"}


def preview_kind(filename: Optional[str]) -> str:
    """image / pdf / text can be shown inline; everything else is download-only."""
    ext = Path(filename or "").suffix.lower()
    if ext in IMAGE_EXTS:
        return "image"
    if ext == ".pdf":
        return "pdf"
    if ext == ".txt":
        return "text"
    return "download"   # xlsx, xls, csv, docx, zip, tiff ...


def content_disposition(kind: str, filename: str) -> str:
    ascii_name = filename.encode("ascii", "ignore").decode().replace('"', "") or "document"
    return f'{kind}; filename="{ascii_name}"; filename*=UTF-8\'\'{quote(filename)}'


def resolve_media_type(document: Document, path: Path) -> str:
    guessed, _ = mimetypes.guess_type(path.name)
    return guessed or document.mime_type or "application/octet-stream"


def get_chat_document(db: Session, chat: Chat, document_id: int) -> tuple[Document, Path]:
    """A document is allowed if it is attached to this chat OR belongs to the chat's investigation."""
    document = db.query(Document).filter(Document.id == document_id).first()
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found.")

    attached = (
        db.query(ChatAttachment.id)
        .filter(
            ChatAttachment.chat_id == chat.id,
            ChatAttachment.document_id == document_id,
        )
        .first()
    )
    same_investigation = (
        chat.investigation_id is not None
        and document.investigation_id == chat.investigation_id
    )
    if not attached and not same_investigation:
        raise HTTPException(status_code=404, detail="Document is not available in this chat.")

    if not document.storage_path:
        raise HTTPException(status_code=404, detail="Stored document not found.")

    path = Path(document.storage_path)
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Stored document file is missing.")

    return document, path
def get_owned_chat(
    db: Session,
    chat_id: int,
    current_user,
) -> Chat:
    """
    Return a chat only when it belongs to the authenticated user.
    """

    chat = (
        db.query(Chat)
        .filter(
            Chat.id == chat_id,
            Chat.user_id == current_user.id,
        )
        .first()
    )

    if chat is None:
        raise HTTPException(
            status_code=404,
            detail="Chat not found.",
        )

    return chat

def get_or_create_investigation(
    db: Session,
    chat: Chat,
) -> Investigation:
    """
    Get the investigation linked to a chat.
    Create one when the chat has no investigation.
    """

    if chat.investigation_id is None:
        investigation = Investigation(
            title=chat.title or "Chat Investigation",
            status="created",
            created_by=chat.user_id,
        )

        db.add(investigation)
        db.flush()

        chat.investigation_id = investigation.id

        db.commit()
        db.refresh(investigation)
        db.refresh(chat)

        return investigation

    investigation = (
        db.query(Investigation)
        .filter(
            Investigation.id == chat.investigation_id,
            Investigation.created_by == chat.user_id,
        )
        .first()
    )

    if investigation is None:
        raise HTTPException(
            status_code=404,
            detail="Linked investigation not found.",
        )

    return investigation

def validate_filename(filename: Optional[str]) -> str:
    if not filename:
        raise HTTPException(
            status_code=400,
            detail="Filename is required.",
        )

    safe_name = Path(filename).name

    if not safe_name or safe_name in {".", ".."}:
        raise HTTPException(
            status_code=400,
            detail="Invalid filename.",
        )

    extension = Path(safe_name).suffix.lower()

    if extension not in SUPPORTED_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type: {extension}",
        )

    return safe_name

def extract_document_ids(upload_result: dict) -> list[int]:
    """Extract document IDs from normal and ZIP upload responses."""
    document_ids: list[int] = []
    for item in upload_result.get("documents", []) or []:
        if not isinstance(item, dict):
            continue
        raw_id = item.get("document_id") or item.get("id")
        if raw_id:
            document_ids.append(int(raw_id))
        for extracted in item.get("files", []) or []:
            if not isinstance(extracted, dict):
                continue
            raw_id = extracted.get("document_id") or extracted.get("id")
            if raw_id:
                document_ids.append(int(raw_id))
    return list(dict.fromkeys(document_ids))

def create_chat_attachments(
    db: Session,
    chat_id: int,
    upload_result: dict,
    content_type: Optional[str] = None,
) -> list[dict]:
    """Create chat attachment rows for every successfully stored document."""
    chat = db.query(Chat).filter(Chat.id == chat_id).first()
    if chat is None:
        raise HTTPException(status_code=404, detail="Chat not found.")
    created: list[dict] = []
    for item in upload_result.get("documents", []) or []:
        if not isinstance(item, dict):
            continue
        document_items = []
        if item.get("document_id") or item.get("id"):
            document_items.append(item)
        elif item.get("type") == "zip":
            document_items.extend(item.get("files", []) or [])
        for document_item in document_items:
            if not isinstance(document_item, dict):
                continue
            raw_id = document_item.get("document_id") or document_item.get("id")
            if not raw_id:
                continue
            document_id = int(raw_id)
            document = (
                db.query(Document)
                .filter(
                    Document.id == document_id,
                    Document.investigation_id == chat.investigation_id,
                )
                .first()
            )
            if document is None:
                logger.warning(
                    "Upload response document was not found in chat investigation. chat_id=%s document_id=%s",
                    chat_id, document_id,
                )
                continue
            existing = (
                db.query(ChatAttachment)
                .filter(
                    ChatAttachment.chat_id == chat_id,
                    ChatAttachment.document_id == document_id,
                )
                .first()
            )
            if existing:
                continue
            filename = (
                document_item.get("filename")
                or document.filename
                or "Evidence file"
            )
            attachment = ChatAttachment(
                chat_id=chat_id,
                document_id=document_id,
                filename=filename,
                content_type=content_type or document.mime_type,
            )
            db.add(attachment)
            db.flush()
            created.append({
                "id": attachment.id,
                "attachment_id": attachment.id,
                "document_id": document_id,
                "filename": filename,
                "content_type": attachment.content_type,
            })
    return created

def serialize_attachment(attachment: ChatAttachment) -> dict:
    return {
        "id": attachment.id,
        "attachment_id": attachment.id,
        "document_id": attachment.document_id,
        "filename": attachment.filename,
        "content_type": attachment.content_type,
        "created_at": attachment.created_at,
    }

# ============================================================
# CREATE CHAT
# POST /chat/sessions
# ============================================================

@router.post("/sessions")
def create_chat(
    payload: CreateChatRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    title = (payload.title or "").strip()
    enforce_document_limit(db, current_user, incoming=0)   # ← বাইরে আনুন

    if not title:
        title = "New Investigation Chat"
        

    investigation_id = payload.investigation_id

    if investigation_id is not None:
        investigation = (
            db.query(Investigation)
            .filter(
                Investigation.id == investigation_id,
                Investigation.created_by == current_user.id,
            )
            .first()
        )

        if investigation is None:
            raise HTTPException(
                status_code=404,
                detail="Investigation not found.",
            )

    chat = Chat(
        user_id=current_user.id,
        investigation_id=investigation_id,
        title=title[:255],
    )

    db.add(chat)
    db.commit()
    db.refresh(chat)

    return {
        "id": chat.id,
        "title": chat.title,
        "user_id": chat.user_id,
        "investigation_id": chat.investigation_id,
        "created_at": chat.created_at,
        "updated_at": chat.updated_at,
    }

# ============================================================
# LIST CHAT SESSIONS
# GET /chat/sessions
# ============================================================

@router.get("/sessions")
def list_chat_sessions(
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    chats = (
        db.query(Chat)
        .filter(Chat.user_id == current_user.id)
        .order_by(Chat.updated_at.desc())
        .all()
    )

    return {
        "sessions": [
            {
                "id": chat.id,
                "title": chat.title,
                "user_id": chat.user_id,
                "investigation_id": chat.investigation_id,
                "created_at": chat.created_at,
                "updated_at": chat.updated_at,
            }
            for chat in chats
        ]
    }

# ============================================================
# RENAME CHAT
# PATCH /chat/sessions/{chat_id}
# ============================================================

@router.patch("/sessions/{chat_id}")
def rename_chat(
    chat_id: int,
    payload: RenameChatRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    chat = get_owned_chat(db, chat_id, current_user)

    title = (payload.title or "").strip()

    if not title:
        raise HTTPException(
            status_code=400,
            detail="Chat title cannot be empty.",
        )

    chat.title = title[:255]

    db.commit()
    db.refresh(chat)

    return {
        "id": chat.id,
        "title": chat.title,
        "updated_at": chat.updated_at,
    }

# ============================================================
# DELETE CHAT
# DELETE /chat/sessions/{chat_id}
# ============================================================

@router.delete("/sessions/{chat_id}")
def delete_chat(
    chat_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    chat = get_owned_chat(db, chat_id, current_user)

    db.query(ChatAttachment).filter(
        ChatAttachment.chat_id == chat_id
    ).delete(synchronize_session=False)

    db.query(ChatMessage).filter(
        ChatMessage.chat_id == chat_id
    ).delete(synchronize_session=False)

    db.delete(chat)
    db.commit()

    return {
        "success": True,
        "message": "Chat deleted successfully.",
        "chat_id": chat_id,
    }

# ============================================================
# GET CHAT HISTORY
# GET /chat/sessions/{chat_id}/messages
# ============================================================

@router.get("/sessions/{chat_id}/messages")
def get_chat_messages(
    chat_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    get_owned_chat(db, chat_id, current_user)

    messages = (
        db.query(ChatMessage)
        .filter(ChatMessage.chat_id == chat_id)
        .order_by(ChatMessage.created_at.asc())
        .all()
    )

    serialized_messages = []

    for message in messages:
        serialized_messages.append({
            "id": message.id,
            "role": message.role,
            "content": message.content,
            "created_at": message.created_at,
            "citations": ChatService.get_saved_citations(
                db=db,
                message_id=message.id,
            ),
        })

    return {
        "chat_id": chat_id,
        "messages": serialized_messages,
    }

# ============================================================
# GET CHAT ATTACHMENTS
# GET /chat/sessions/{chat_id}/attachments
# ============================================================

@router.get("/sessions/{chat_id}/attachments")
def get_chat_attachments(
    chat_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    get_owned_chat(db, chat_id, current_user)

    attachments = (
        db.query(ChatAttachment)
        .filter(ChatAttachment.chat_id == chat_id)
        .order_by(ChatAttachment.created_at.asc())
        .all()
    )

    return {
        "chat_id": chat_id,
        "attachments": [
            serialize_attachment(item)
            for item in attachments
        ],
    }

# ============================================================
# DOCUMENT PREVIEW
# GET /chat/documents/{document_id}/preview?chat_id=1
# ============================================================
@router.get("/documents/{document_id}/preview")
def preview_chat_document(
    document_id: int,
    chat_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    chat = get_owned_chat(db, chat_id, current_user)
    document, path = get_chat_document(db, chat, document_id)

    filename = Path(document.filename or f"document-{document_id}").name
    kind = preview_kind(filename)

    if kind == "download":
        raise HTTPException(
            status_code=415,
            detail="This file type cannot be previewed. Please download it.",
        )

    return FileResponse(
        path=str(path),
        media_type=resolve_media_type(document, path),
        headers={
            "Content-Disposition": content_disposition("inline", filename),
            "Cache-Control": "private, no-store",
        },
    )


@router.get("/documents/{document_id}/download")
def download_chat_document(
    document_id: int,
    chat_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    chat = get_owned_chat(db, chat_id, current_user)
    document, path = get_chat_document(db, chat, document_id)

    filename = Path(document.filename or f"document-{document_id}").name

    return FileResponse(
        path=str(path),
        media_type=resolve_media_type(document, path),
        headers={
            "Content-Disposition": content_disposition("attachment", filename),
            "Cache-Control": "private, no-store",
        },
    )


@router.get("/sessions/{chat_id}/messages/{message_id}/sources/{document_id}")
def get_message_source(
    chat_id: int,
    message_id: int,
    document_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """Exact citation snippet for one source, plus how the frontend should show it."""
    get_owned_chat(db, chat_id, current_user)

    message = (
        db.query(ChatMessage)
        .filter(
            ChatMessage.id == message_id,
            ChatMessage.chat_id == chat_id,
            ChatMessage.role == "assistant",
        )
        .first()
    )
    if message is None:
        raise HTTPException(status_code=404, detail="Assistant message not found.")

    citation = next(
        (
            item for item in ChatService.get_saved_citations(db, message_id)
            if int(item.get("document_id") or -1) == int(document_id)
        ),
        None,
    )
    if citation is None:
        raise HTTPException(status_code=404, detail="This document was not cited for this answer.")

    citation["preview_kind"] = preview_kind(citation.get("filename"))
    citation["preview_url"] = f"/chat/documents/{document_id}/preview?chat_id={chat_id}"
    citation["download_url"] = f"/chat/documents/{document_id}/download?chat_id={chat_id}"

    return {"chat_id": chat_id, "message_id": message_id, "source": citation}

# ============================================================
# HUMAN REVIEW NOTIFICATIONS
# ============================================================

@router.get("/sessions/{chat_id}/human-review")
def get_chat_human_review_notifications(
    chat_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    get_owned_chat(db, chat_id, current_user)
    if HumanReviewNotification is None:
        return {"chat_id": chat_id, "notifications": [], "warning": "Human review model is unavailable."}
    rows = (
        db.query(HumanReviewNotification)
        .filter(HumanReviewNotification.chat_id == chat_id)
        .order_by(HumanReviewNotification.created_at.desc())
        .all()
    )
    return {
        "chat_id": chat_id,
        "notifications": [
            {
                "id": row.id,
                "title": row.title,
                "description": row.description,
                "reason_code": row.reason_code,
                "priority": row.priority,
                "status": row.status,
                "details": row.details or {},
                "created_at": row.created_at,
            }
            for row in rows
        ],
    }

# ============================================================
# INDEX NEW DOCUMENTS
# ============================================================

async def index_new_documents(
    db: Session,
    chat: Chat,
    document_ids: list[int],
) -> dict:
    """
    Index newly uploaded documents when extraction is ready.
    Indexing failure is non-fatal here: ChatService retries/records review
    during query processing, so upload and chat do not fail unnecessarily.
    """
    if not document_ids:
        return {"indexed_chunks": 0, "warning": None}
    try:
        count = await run_in_threadpool(
            ChatService.index_documents,
            db=db,
            document_ids=document_ids,
            investigation_id=chat.investigation_id,
        )
        return {"indexed_chunks": int(count or 0), "warning": None}
    except Exception as exc:
        db.rollback()
        logger.exception(
            "Immediate RAG indexing failed; chat processing will continue. chat_id=%s",
            chat.id,
        )
        return {"indexed_chunks": 0, "warning": str(exc)}

# ============================================================
# MULTI-FILE CHAT MESSAGE + RAG
# POST /chat/sessions/{chat_id}/messages-with-files
# ============================================================

@router.post("/sessions/{chat_id}/messages-with-files")
async def send_message_with_files(
    chat_id: int,
    message: str = Form(""),
    files: list[UploadFile] = File(default=[]),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    chat = get_owned_chat(db, chat_id, current_user)

    if not message.strip() and not files:
        raise HTTPException(
            status_code=400,
            detail="Add a question, a file, or both.",
        )

    try:
        investigation = get_or_create_investigation(db, chat)

        # Validate every file before processing the batch.
        for upload in files:validate_filename(upload.filename)
        if files:
            enforce_document_limit(db, current_user, incoming=len(files))

        upload_result = {"documents": [], "uploaded_count": 0}

        if files:
            upload_result = await upload_documents(
                investigation_id=investigation.id,
                files=files,
                db=db,
                current_user=current_user,
            )

        documents = upload_result.get("documents", []) or []

        created_attachments = create_chat_attachments(
            db=db,
            chat_id=chat.id,
            upload_result=upload_result,
        )

        if files and chat.title in {
            "",
            "New Investigation Chat",
        }:
            first_name = Path(
                files[0].filename or "Evidence"
            ).stem

            suffix = (
                f" + {len(files) - 1} files"
                if len(files) > 1
                else ""
            )

            chat.title = (first_name[:65] + suffix)[:80]

        db.commit()
        db.refresh(chat)

        new_document_ids = extract_document_ids(upload_result)
        record_document_points( db=db,user_id=current_user.id,document_ids=new_document_ids,)

        indexing_result = await index_new_documents(
            db=db,
            chat=chat,
            document_ids=new_document_ids,
        )

        result = await run_in_threadpool(
            ChatService.process_message,
            db=db,
            chat_id=chat.id,
            message=message.strip(),
            document_ids=new_document_ids or None,
        )
        if message.strip():
            record_chat_points(db=db,user_id=current_user.id,)

        result["chat_title"] = chat.title
        result["investigation_id"] = chat.investigation_id
        result["documents"] = documents
        result["indexing"] = indexing_result
        result["available_report_formats"] = ["pdf", "docx", "xlsx", "csv", "png"]
        if HumanReviewNotification is not None:
            review_rows = (
                db.query(HumanReviewNotification)
                .filter(HumanReviewNotification.chat_id == chat.id)
                .order_by(HumanReviewNotification.created_at.desc())
                .all()
            )
            result["human_review_notifications"] = [
                {
                    "id": row.id, "title": row.title, "description": row.description,
                    "reason_code": row.reason_code, "priority": row.priority,
                    "status": row.status, "details": row.details or {},
                    "created_at": row.created_at,
                }
                for row in review_rows
            ]
        else:
            result["human_review_notifications"] = []


        # Return all attachments, including files from earlier batches.
        all_attachments = (
            db.query(ChatAttachment)
            .filter(ChatAttachment.chat_id == chat.id)
            .order_by(ChatAttachment.created_at.asc())
            .all()
        )

        result["attachments"] = [
            serialize_attachment(item)
            for item in all_attachments
        ]

        return result

    except HTTPException:
        db.rollback()
        raise

    except ValueError as exc:
        db.rollback()

        raise HTTPException(
            status_code=400,
            detail=str(exc),
        )

    except Exception:
        db.rollback()
        logger.exception(
            "Chat request processing failed. chat_id=%s user_id=%s",
            chat_id,
            current_user.id,
        )
        raise HTTPException(
            status_code=500,
            detail="Failed to process chat message. Check backend logs.",
        )

       
    except Exception as e:
            traceback.print_exc()         
            raise HTTPException(status_code=500, detail=f"{type(e).__name__}: {e}")

    finally:
        for upload in files:
            try:
                await upload.close()
            except Exception:
                pass

# ============================================================
# SEND TEXT-ONLY MESSAGE
# POST /chat/sessions/{chat_id}/messages
# ============================================================

@router.post("/sessions/{chat_id}/messages")
def send_message(
    chat_id: int,
    payload: SendMessageRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    get_owned_chat(db, chat_id, current_user)

    message = (payload.message or "").strip()

    if not message:
        raise HTTPException(
            status_code=400,
            detail="Message cannot be empty.",
        )

    try:
        result= ChatService.process_message(db=db,chat_id=chat_id,message=message,)
        record_chat_points(db=db, user_id=current_user.id,)
        return result

    except ValueError as exc:
        raise HTTPException(
            status_code=400,
            detail=str(exc),
        )

    except Exception:
        db.rollback()
        logger.exception(
            "Chat message processing failed. chat_id=%s user_id=%s",
            chat_id,
            current_user.id,
        )
        raise HTTPException(
            status_code=500,
            detail="Failed to process chat message. Check backend logs.",
        )

# ============================================================
# UPLOAD ONE CHAT ATTACHMENT
# POST /chat/sessions/{chat_id}/attachments
# ============================================================

@router.post("/sessions/{chat_id}/attachments")
async def upload_chat_attachment(
    chat_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    chat = get_owned_chat(db, chat_id, current_user)

    try:
        original_name = validate_filename(file.filename)
        enforce_document_limit(db, current_user, incoming=1)

        investigation = get_or_create_investigation(db, chat)

        upload_result = await upload_documents(
            investigation_id=investigation.id,
            files=[file],
            db=db,
            current_user=current_user,
        )

        created_attachments = create_chat_attachments(
            db=db,
            chat_id=chat.id,
            upload_result=upload_result,
            content_type=file.content_type,
        )

        if chat.title in {"", "New Investigation Chat"}:
            chat.title = Path(original_name).stem[:80] or "Document Chat"

        db.commit()
        db.refresh(chat)

        new_document_ids = extract_document_ids(upload_result)
        record_document_points(db=db,user_id=current_user.id,document_ids=new_document_ids,)
        indexing_result = await index_new_documents(db=db, chat=chat,document_ids=new_document_ids,)

        return {
            "success": True,
            "chat_id": chat.id,
            "chat_title": chat.title,
            "investigation_id": investigation.id,
            "original_filename": original_name,
            "content_type": file.content_type,
            "uploaded_count": upload_result.get("uploaded_count", 0),
            "documents": upload_result.get("documents", []),
            "attachments": created_attachments,
            "indexing": indexing_result,
        }

    except HTTPException:
        db.rollback()
        raise

    except ValueError as exc:
        db.rollback()

        raise HTTPException(
            status_code=400,
            detail=str(exc),
        )

    except Exception:
        db.rollback()
        logger.exception(
            "Chat attachment processing failed. chat_id=%s user_id=%s",
            chat_id,
            current_user.id,
        )

        raise HTTPException(
            status_code=500,
            detail="Failed to process chat attachment. Check backend logs.",
        )

    finally:
        await file.close()

# ============================================================
# RENAME CHAT ATTACHMENT
# PATCH /chat/attachments/{attachment_id}
# ============================================================

@router.patch("/attachments/{attachment_id}")
def rename_chat_attachment(
    attachment_id: int,
    payload: RenameAttachmentRequest,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    attachment = (
        db.query(ChatAttachment)
        .join(Chat, Chat.id == ChatAttachment.chat_id)
        .filter(
            ChatAttachment.id == attachment_id,
            Chat.user_id == current_user.id,
        )
        .first()
    )

    if attachment is None:
        raise HTTPException(
            status_code=404,
            detail="Attachment not found.",
        )

    filename = Path(
        (payload.filename or "").strip()
    ).name

    if not filename:
        raise HTTPException(
            status_code=400,
            detail="Filename cannot be empty.",
        )

    if len(filename) > 255:
        raise HTTPException(
            status_code=400,
            detail="Filename is too long.",
        )

    attachment.filename = filename

    db.commit()
    db.refresh(attachment)

    return {
        "success": True,
        "attachment_id": attachment.id,
        "chat_id": attachment.chat_id,
        "document_id": attachment.document_id,
        "filename": attachment.filename,
        "content_type": attachment.content_type,
    }

# ============================================================
# DELETE CHAT ATTACHMENT
# DELETE /chat/attachments/{attachment_id}
# ============================================================

@router.delete("/attachments/{attachment_id}")
def delete_chat_attachment(
    attachment_id: int,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    attachment = (
        db.query(ChatAttachment)
        .join(Chat, Chat.id == ChatAttachment.chat_id)
        .filter(
            ChatAttachment.id == attachment_id,
            Chat.user_id == current_user.id,
        )
        .first()
    )

    if attachment is None:
        raise HTTPException(
            status_code=404,
            detail="Attachment not found.",
        )

    chat_id = attachment.chat_id
    document_id = attachment.document_id
    filename = attachment.filename

    # Remove the attachment from this chat only.
    # The original investigation document remains stored.
    db.delete(attachment)
    db.commit()

    return {
        "success": True,
        "message": "Attachment removed from chat.",
        "attachment_id": attachment_id,
        "chat_id": chat_id,
        "document_id": document_id,
        "filename": filename,
    }

def record_document_points(db: Session, user_id: int, document_ids: list[int]):
    unique_ids = list(dict.fromkeys(document_ids))

    for _ in unique_ids:
        record_activity(
            db=db,
            user_id=user_id,
            activity_type="document",
        )

def next_report_number(db: Session, chat_id: int) -> int:
    """1 for the first download of a chat, 2 for the second, and so on."""
    db.execute(text("""
        CREATE TABLE IF NOT EXISTS chat_report_downloads (
            id SERIAL PRIMARY KEY,
            chat_id INTEGER NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
    """))
    db.execute(
        text("INSERT INTO chat_report_downloads (chat_id) VALUES (:c)"),
        {"c": chat_id},
    )
    number = db.execute(
        text("SELECT COUNT(*) FROM chat_report_downloads WHERE chat_id = :c"),
        {"c": chat_id},
    ).scalar()
    db.commit()
    return int(number or 1)
def record_chat_points(db: Session, user_id: int):
    record_activity(
        db=db,
        user_id=user_id,
        activity_type="chat",
    )

# ============================================================
# DOWNLOAD AI CHAT REPORT
# GET /chat/sessions/{chat_id}/messages/{message_id}/report
# ============================================================

@router.get(
    "/sessions/{chat_id}/messages/{message_id}/report"
)
def download_chat_report(
    chat_id: int,
    message_id: int,
    format: str = "pdf",
    chart_data: Optional[str] = None,
    filename: Optional[str] = None,
    table: bool = False, 
    columns: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user=Depends(get_current_user),
):
    """
    Export the selected assistant answer and its source citations.
    Supported: PDF, DOCX, XLSX, CSV, PNG.
    Example: /chat/sessions/53/messages/120/report?format=docx
    """
    chat = get_owned_chat(db, chat_id, current_user)
    file_format = (format or "pdf").lower().strip().lstrip(".")
    supported_formats = {"pdf", "docx", "xlsx", "csv", "png"}
    if file_format not in supported_formats:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported format. Choose one of: {', '.join(sorted(supported_formats))}.",
        )
    message = (
        db.query(ChatMessage)
        .filter(
            ChatMessage.id == message_id,
            ChatMessage.chat_id == chat_id,
            ChatMessage.role == "assistant",
        )
        .first()
    )
    if message is None:
        raise HTTPException(
            status_code=404,
            detail="Assistant message not found.",
        )
    previous_user_message = (
        db.query(ChatMessage)
        .filter(
            ChatMessage.chat_id == chat_id,
            ChatMessage.id < message_id,
            ChatMessage.role == "user",
        )
        .order_by(ChatMessage.id.desc())
        .first()
    )
    raw_question = str(previous_user_message.content or "").strip() if previous_user_message else ""
    report_question = ChatService.strip_report_words(raw_question) or raw_question
    report_answer = ReportService.clean_answer(message.content)
    citations = ChatService.get_saved_citations(db=db, message_id=message.id)
    citations = ReportService.select_relevant_citations(
        citations, report_question, report_answer
    )
    cited_document_ids = list(dict.fromkeys(
        int(item["document_id"])
        for item in citations
        if item.get("document_id") is not None
    ))
    cited_documents = (
        db.query(Document)
        .filter(
            Document.id.in_(cited_document_ids),
            Document.investigation_id == chat.investigation_id,
        )
        .all()
        if cited_document_ids else []
    )
    source_images = [
        str(Path(doc.storage_path))
        for doc in cited_documents
        if doc.storage_path
        and Path(doc.storage_path).is_file()
        and Path(doc.filename or "").suffix.lower() in {".png", ".jpg", ".jpeg", ".gif"}
    ]
    analysis = {
        "chat_id": chat.id,
        "investigation_id": chat.investigation_id,
        "message_id": message.id,
        "evidence": citations,
    }
    parsed_chart_data = None
    if chart_data:
        try:
            parsed_chart_data = json.loads(chart_data)
            if not isinstance(parsed_chart_data, dict):
                raise ValueError("chart_data must be a JSON object.")
        except (json.JSONDecodeError, ValueError) as exc:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid chart_data: {exc}",
            )
            
    report_table = None
    parsed_columns: list[str] = []
    if columns:
        try:
            data = json.loads(columns)
            if isinstance(data, list):
                parsed_columns = [str(x).strip() for x in data if str(x).strip()]
        except json.JSONDecodeError:
            parsed_columns = []

    if parsed_columns:
        report_table = ReportService.build_table_from_columns(parsed_columns, cited_documents)
    elif table:
        report_table = ReportService.build_table(raw_question, report_answer, cited_documents)        
    if file_format == "png" and not parsed_chart_data and not source_images:
        raise HTTPException(
            status_code=400,
            detail="PNG export requires source-derived chart_data or an image cited by this answer. No unrelated image will be generated.",
        )
    if not report_answer:
        raise HTTPException(status_code=400, detail="The selected answer has no content to export.")
    if not citations:
        raise HTTPException(
            status_code=400,
            detail="This answer has no saved source citations, so a source-grounded report cannot be generated.",
        )
    try:
            buffer, generated_name, media_type = ReportService.generate_file(
            file_format=file_format,
            question=report_question or f"Document-based answer — {chat.title or 'Chat'}",
            answer=report_answer,
            analysis=analysis,
            citations=citations,
            images=source_images,
            chart_data=parsed_chart_data,
            table=report_table,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception:
        logger.exception(
            "Chat report generation failed. chat_id=%s message_id=%s format=%s",
            chat_id, message_id, file_format,
        )
        raise HTTPException(
            status_code=500,
            detail="Report generation failed. Check backend logs and required format dependencies.",
        )
    buffer.seek(0)
    custom = re.sub(r'[\\/:*?"<>|]+', "", filename or "").strip(" .")
    custom = custom[:80]
    if custom:
        download_name = f"{custom}.{file_format}"
    else:
        download_name = f"file{next_report_number(db, chat_id)}.{file_format}"

    ascii_name = download_name.encode("ascii", "ignore").decode().replace('"', "") or f"report.{file_format}"

    return StreamingResponse(
        buffer,
        media_type=media_type,
        headers={
            "Content-Disposition": (
                f'attachment; filename="{ascii_name}"; '
                f"filename*=UTF-8''{quote(download_name)}"
            ),
            "Cache-Control": "no-store",
        },
    )
