"use client";

import {
  ChangeEvent,
  FormEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ||
  "http://127.0.0.1:8000";

type ChatSession = {
  id: number;
  title: string;
  created_at: string;
  updated_at: string;
  investigation_id?: number | null;
};

type Citation = {
  id: number;
  filename: string;
  file_type: string;
  file_url: string;
  step: number;
  source_label: string;
  page?: number | null;
  document_id?: number | null;
  snippet?: string;
};

type ChatAttachment = {
  id: number;
  attachment_id?: number;
  document_id?: number | null;
  filename: string;
  content_type?: string | null;
  file_url?: string | null;
  created_at?: string;
};

type Message = {
  id: number;
  role: "user" | "assistant";
  content: string;
  created_at: string;
  citations?: Citation[];
  report_url?: string | null;
  report_requested?: boolean;
  needs_human_review?: boolean;
  human_review_required?: boolean;
  needs_review?: boolean;
  attachments?: {
    id: number;
    filename: string;
  }[];
};

/* =========================================================
   API HELPERS
========================================================= */

function getUserId(): string {
  if (typeof window === "undefined") {
    return "1";
  }

  /*
   * Authentication should normally store user_id.
   * During local development, fall back to user 1 so
   * the New Chat button is not disabled just because
   * the login page did not save user_id yet.
   */
  return (
    window.localStorage.getItem("user_id") ||
    "1"
  );
}

async function apiFetch(
  endpoint: string,
  options: RequestInit = {}
): Promise<Response> {
  const url = `${API_BASE}${endpoint}`;

  console.log(
    "[CHAT API REQUEST]",
    options.method || "GET",
    url
  );

  try {
    const response = await fetch(
      url,
      {
        ...options,
        cache: "no-store",
      }
    );

    console.log(
      "[CHAT API RESPONSE]",
      response.status,
      url
    );

    return response;
  } catch (error) {
    console.error(
      "[CHAT API NETWORK ERROR]",
      {
        url,
        error,
      }
    );

    throw new Error(
      `Cannot reach backend at ${url}. ` +
      `Check CORS and make sure Uvicorn is running.`
    );
  }
}

async function readResponse(
  response: Response
): Promise<any> {
  const text = await response.text();

  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
function filenameFromDisposition(header: string | null): string | null {
  if (!header) return null;
  const star = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (star) {
    try { return decodeURIComponent(star[1]); } catch { /* ignore */ }
  }
  const plain = /filename="?([^";]+)"?/i.exec(header);
  return plain ? plain[1] : null;
}

function getApiError(
  data: any,
  fallback: string
): string {
  if (
    typeof data === "string" &&
    data.trim()
  ) {
    return data;
  }

  if (
    typeof data?.detail === "string" &&
    data.detail.trim()
  ) {
    return data.detail;
  }

    if (
    typeof data?.detail?.message === "string" &&
    data.detail.message.trim()
  ) {
    return data.detail.message;
  }

  if (Array.isArray(data?.detail)) {
    return data.detail
      .map(
        (item: any) =>
          item?.msg || String(item)
      )
      .join(", ");
  }

  if (
    typeof data?.message === "string" &&
    data.message.trim()
  ) {
    return data.message;
  }

  return fallback;
}

function normalizeSessions(
  data: any
): ChatSession[] {
  const value =
    Array.isArray(data)
      ? data
      : Array.isArray(data?.sessions)
      ? data.sessions
      : [];

  return value.filter(
    (item: any) =>
      item &&
      typeof item.id === "number"
  );
}

function normalizeMessages(
  data: any
): Message[] {
  const value =
    Array.isArray(data)
      ? data
      : Array.isArray(data?.messages)
      ? data.messages
      : [];

  return value.filter(
    (item: any) =>
      item &&
      typeof item.id === "number" &&
      (item.role === "user" ||
        item.role === "assistant")
  );
}

function buildFileUrl(
  fileUrl: string
): string {
  if (
    fileUrl.startsWith("http://") ||
    fileUrl.startsWith("https://")
  ) {
    return fileUrl;
  }

  return `${API_BASE}${
    fileUrl.startsWith("/") ? "" : "/"
  }${fileUrl}`;
}

/* =========================================================
   MAIN PAGE
========================================================= */

export default function ChatWorkspacePage() {
  const [sessions, setSessions] =
    useState<ChatSession[]>([]);

  const [activeSession, setActiveSession] =
    useState<ChatSession | null>(null);

  const [messages, setMessages] =
    useState<Message[]>([]);

  const [citations, setCitations] =
    useState<Citation[]>([]);

  const [input, setInput] =
    useState("");

  const [loading, setLoading] =
    useState(false);

  const [loadingSessions, setLoadingSessions] =
    useState(true);

  const [uploading, setUploading] =
    useState(false);

  // Files selected in the composer but not yet sent.
  // They are uploaded together with the question in ONE request.
  const [pendingFiles, setPendingFiles] =
    useState<File[]>([]);

  const [attachments, setAttachments] =
    useState<ChatAttachment[]>([]);

  const [renamingAttachmentId, setRenamingAttachmentId] =
    useState<number | null>(null);

  const [attachmentRenameValue, setAttachmentRenameValue] =
    useState("");

  const [uploadStatus, setUploadStatus] =
    useState("");

  const [toast, setToast] = useState<{
    type: "success" | "error" | "info";
    message: string;
  } | null>(null);

  const [showAttachMenu, setShowAttachMenu] =
    useState(false);

  const [selectedCitation, setSelectedCitation] =useState<Citation | null>(null);
  const [limitInfo, setLimitInfo] = useState<{message: string;used?: number;limit?: number;} | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");

  const [renamingId, setRenamingId] =useState<number | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [menuId, setMenuId] = useState<number | null>(null);
  const [error, setError] =useState("");
  const fileInputRef =useRef<HTMLInputElement | null>(null);
  const messagesEndRef =useRef<HTMLDivElement | null>(null);

  function showToast(
    type: "success" | "error" | "info",
    message: string
  ) {
    setToast({ type, message });

    window.setTimeout(() => {
      setToast(null);
    }, 4000);
  }

    async function downloadFile(
    fileUrl: string,
    filename: string,
    preferServerName = false
  ) {
    try {
      const token = localStorage.getItem("token");
      const response = await fetch(buildFileUrl(fileUrl), {
        method: "GET",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (!response.ok) {
        const data = await readResponse(response);
        throw new Error(getApiError(data, "File download failed."));
      }

      const serverName = preferServerName
        ? filenameFromDisposition(response.headers.get("Content-Disposition"))
        : null;

      const blob = await response.blob();
      const objectUrl = window.URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = serverName || filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.URL.revokeObjectURL(objectUrl);
    } catch (downloadError) {
      const message =
        downloadError instanceof Error
          ? downloadError.message
          : "File download failed.";
      setError(message);
      showToast("error", message);
    }
  }

  async function downloadReport(message: Message) {
    if (!activeSession) return;

    const reportUrl =
      message.report_url ||
      `/chat/sessions/${activeSession.id}/messages/${message.id}/report`;

    // report_url-এর ?format= ও ?filename= থেকে নাম বানাই (CORS fallback)
    const parsed = new URL(buildFileUrl(reportUrl));
    const fmt = parsed.searchParams.get("format") || "pdf";
    const custom = parsed.searchParams.get("filename");
    const fallbackName = custom
      ? `${custom}.${fmt}`
      : `report-${activeSession.id}-${message.id}.${fmt}`;

    await downloadFile(reportUrl, fallbackName, true);
  }

  function requiresHumanReview(message: Message): boolean {
    return Boolean(
      message.needs_human_review ||
      message.human_review_required ||
      message.needs_review ||
      /human review|required human review|manual review|needs review/i.test(
        message.content || ""
      )
    );
  }

  function hasReport(message: Message): boolean {
    return Boolean(
      message.report_requested ||
      message.report_url ||
      /pdf is ready|download pdf|report is ready/i.test(
        message.content || ""
      )
    );
  }

  /* =========================================================
     INITIAL LOAD
  ========================================================== */

  useEffect(() => {
    loadSessions();
  }, []);

  /* =========================================================
     LOAD CHAT HISTORY
  ========================================================== */

  async function loadSessions() {
    try {
      setLoadingSessions(true);
      setError("");

      const userId = getUserId();
      const token =
        localStorage.getItem("token");

      const response = await apiFetch(
        `/chat/sessions?user_id=${encodeURIComponent(
          userId
        )}`,
        {
          method: "GET",
          headers: {
            ...(token
              ? {
                  Authorization: `Bearer ${token}`,
                }
              : {}),
          },
        }
      );

      const data =
        await readResponse(response);

      if (!response.ok) {
        throw new Error(
          getApiError(
            data,
            "Failed to load chat sessions."
          )
        );
      }

      const chatSessions =
        normalizeSessions(data);

      setSessions(chatSessions);

      if (chatSessions.length > 0) {
        await openSession(
          chatSessions[0]
        );
      } else {
        setActiveSession(null);
        setMessages([]);
        setCitations([]);
        setAttachments([]);
      }
    } catch (err) {
      console.error(
        "loadSessions error:",
        err
      );

      setError(
        err instanceof Error
          ? err.message
          : "Could not connect to backend."
      );
    } finally {
      setLoadingSessions(false);
    }
  }

  /* =========================================================
     LOAD CHAT ATTACHMENTS
  ========================================================== */

  async function loadAttachments(chatId: number) {
    try {
      const token =
        localStorage.getItem("token");

      const response = await apiFetch(
        `/chat/sessions/${chatId}/attachments`,
        {
          method: "GET",
          headers: {
            ...(token
              ? {
                  Authorization: `Bearer ${token}`,
                }
              : {}),
          },
        }
      );

      const data =
        await readResponse(response);

      if (!response.ok) {
        throw new Error(
          getApiError(
            data,
            "Failed to load attachments."
          )
        );
      }

      setAttachments(
        Array.isArray(data?.attachments)
          ? data.attachments
          : []
      );
    } catch (error) {
      console.error(
        "loadAttachments error:",
        error
      );
    }
  }

  /* =========================================================
     RENAME ATTACHMENT
     PATCH /chat/attachments/{attachment_id}
  ========================================================== */

  function startAttachmentRename(
    attachment: ChatAttachment
  ) {
    setRenamingAttachmentId(attachment.id);
    setAttachmentRenameValue(attachment.filename);
  }

  async function saveAttachmentRename(
    attachmentId: number
  ) {
    const filename = attachmentRenameValue.trim();

    if (!filename) {
      return;
    }

    try {
      setError("");

      const token = localStorage.getItem("token");

      const response = await apiFetch(
        `/chat/attachments/${attachmentId}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            ...(token
              ? { Authorization: `Bearer ${token}` }
              : {}),
          },
          body: JSON.stringify({ filename }),
        }
      );

      const data = await readResponse(response);

      if (!response.ok) {
        throw new Error(
          getApiError(data, "Failed to rename file.")
        );
      }

      setAttachments((previous) =>
        previous.map((item) =>
          item.id === attachmentId
            ? {
                ...item,
                filename: data?.filename || filename,
              }
            : item
        )
      );

      setRenamingAttachmentId(null);
      setAttachmentRenameValue("");

      showToast(
        "success",
        `File renamed to ${data?.filename || filename}`
      );
    } catch (error) {
      console.error("saveAttachmentRename error:", error);

      const message =
        error instanceof Error
          ? error.message
          : "Failed to rename file.";

      setError(message);
      showToast("error", `Rename failed — ${message}`);
    }
  }

  /* =========================================================
     DELETE ATTACHMENT FROM CHAT
     DELETE /chat/attachments/{attachment_id}
  ========================================================== */

  async function deleteAttachment(
    attachment: ChatAttachment
  ) {
    const confirmed = window.confirm(
      `Remove "${attachment.filename}" from this chat?`
    );

    if (!confirmed) {
      return;
    }

    try {
      setError("");

      const token = localStorage.getItem("token");

      const response = await apiFetch(
        `/chat/attachments/${attachment.id}`,
        {
          method: "DELETE",
          headers: {
            ...(token
              ? { Authorization: `Bearer ${token}` }
              : {}),
          },
        }
      );

      const data = await readResponse(response);

      if (!response.ok) {
        throw new Error(
          getApiError(data, "Failed to delete file.")
        );
      }

      setAttachments((previous) =>
        previous.filter(
          (item) => item.id !== attachment.id
        )
      );

      showToast(
        "success",
        `✓ ${attachment.filename} removed from this chat`
      );
    } catch (error) {
      console.error("deleteAttachment error:", error);

      const message =
        error instanceof Error
          ? error.message
          : "Failed to delete file.";

      setError(message);
      showToast("error", `Delete failed — ${message}`);
    }
  }

  /* =========================================================
     OPEN CHAT
  ========================================================== */

  async function openSession(
    session: ChatSession
  ) {
    try {
      // Switching chats always starts from a clean local UI state.
      setLoading(false);
      setUploading(false);
      setPendingFiles([]);
      setUploadStatus("");
      setInput("");
      setActiveSession(session);
      shouldAutoScrollRef.current = true;
      setMenuId(null);
      setShowAttachMenu(false);
      setError("");

      const token =
        localStorage.getItem("token");

      /*
       * IMPORTANT:
       * Do not call /citations here.
       * The current backend chat router does not
       * expose that endpoint yet.
       *
       * Citations will be read from message responses
       * when the RAG citation layer is connected.
       */
      const response = await apiFetch(
        `/chat/sessions/${session.id}/messages`,
        {
          method: "GET",
          headers: {
            ...(token
              ? {
                  Authorization: `Bearer ${token}`,
                }
              : {}),
          },
        }
      );

      const data =
        await readResponse(response);

      if (!response.ok) {
        throw new Error(
          getApiError(
            data,
            "Failed to load messages."
          )
        );
      }

      const chatMessages =
        normalizeMessages(data);

      setMessages(chatMessages);

      // The right panel represents the latest assistant response only.
      // Each message keeps its own citations in the message history.
      const latestAssistantMessage = [...chatMessages]
        .reverse()
        .find((message) => message.role === "assistant");

      setCitations(latestAssistantMessage?.citations || []);

      await loadAttachments(session.id);
    } catch (err) {
      console.error(
        "openSession error:",
        err
      );

      setError(
        err instanceof Error
          ? err.message
          : "Failed to open chat."
      );
    }
  }

  /* =========================================================
     CREATE NEW CHAT
  ========================================================== */

  async function createNewChat() {
    try {
      setError("");

      const userId = getUserId();
      const token =
        localStorage.getItem("token");

      const response = await apiFetch(
        "/chat/sessions",
        {
          method: "POST",
          headers: {
            "Content-Type":
              "application/json",
            ...(token
              ? {
                  Authorization: `Bearer ${token}`,
                }
              : {}),
          },
          body: JSON.stringify({
            user_id: Number(userId),
            investigation_id: null,
            title: "New Investigation Chat",
          }),
        }
      );

      const data =await readResponse(response);
            if (response.status === 402) {
        setLimitInfo(
          data?.detail || { message: "Your document limit has expired." }
        );
        return;
      }

      if (!response.ok) {
        throw new Error(
          getApiError(
            data,
            "Failed to create chat."
          )
        );
      }

      const newSession: ChatSession =
        data;

      setSessions((previous) => [
        newSession,
        ...previous.filter(
          (session) =>
            session.id !==
            newSession.id
        ),
      ]);

      setActiveSession(newSession);
      shouldAutoScrollRef.current = true;
      setMessages([]);
      setCitations([]);
      setAttachments([]);
      setPendingFiles([]);
      setInput("");
      setLoading(false);
      setUploading(false);
      setUploadStatus("");
      setMenuId(null);
      setRenamingId(null);
      setShowAttachMenu(false);
    } catch (err) {
      console.error(
        "createNewChat error:",
        err
      );

      setError(
        err instanceof Error
          ? err.message
          : "Could not create chat."
      );
    }
  }

  /* =========================================================
     SEND MESSAGE
  ========================================================== */

  async function handleSend(
    event?: FormEvent
  ) {
    event?.preventDefault();

    if (!activeSession || loading) {
      return;
    }

    const question = input.trim();

    if (!question && pendingFiles.length === 0) {
      return;
    }

    const filesToSend = [...pendingFiles];

    setInput("");
    setPendingFiles([]);
    setLoading(true);
    setUploading(filesToSend.length > 0);
    setUploadStatus(
      filesToSend.length > 0
        ? `Processing ${filesToSend.length} file${filesToSend.length > 1 ? "s" : ""} and your question...`
        : ""
    );
    setError("");

    const temporaryMessage: Message = {
      id: Date.now(),
      role: "user",
      content:
        question ||
        `Uploaded ${filesToSend.length} evidence file${filesToSend.length > 1 ? "s" : ""}.`,
      created_at: new Date().toISOString(),
    };

    setMessages((previous) => [
      ...previous,
      {
        ...temporaryMessage,
        attachments: filesToSend.map((file, index) => ({
          id: Date.now() + index + 1,
          filename: file.name,
        })),
      } as Message,
    ]);

    try {
      const token = localStorage.getItem("token");
      const formData = new FormData();

      formData.append("message", question);

      for (const file of filesToSend) {
        formData.append("files", file);
      }

      const response = await apiFetch(
        `/chat/sessions/${activeSession.id}/messages-with-files`,
        {
          method: "POST",
          headers: {
            ...(token
              ? { Authorization: `Bearer ${token}` }
              : {}),
          },
          body: formData,
        }
      );

      const data = await readResponse(response);
            if (response.status === 402) {
              setLimitInfo(data?.detail || { message: "Your document limit has expired." });
              setMessages((previous) =>
               previous.filter((message) => message.id !== temporaryMessage.id)
              );
              setPendingFiles(filesToSend);   // ফাইলগুলো হারাবে না
              return;                          // finally ব্লক loading বন্ধ করে দেবে
            }

      if (!response.ok) {
        throw new Error(
          getApiError(data, "Failed to process your request.")
        );
      }

      const responseAttachments = Array.isArray(data.attachments)
        ? data.attachments.map((attachment: any, index: number) => ({
            id: Number(attachment.id ?? attachment.attachment_id ?? index + 1),
            filename: String(attachment.filename ?? "Evidence file"),
          }))
        : [];

      const finalUserMessage: Message = {
        ...data.user_message,
        attachments: responseAttachments,
      };

      const assistantMessage: Message = {
        ...data.assistant_message,
        citations: Array.isArray(data.assistant_message?.citations)
          ? data.assistant_message.citations
          : Array.isArray(data.citations)
          ? data.citations
          : [],
        report_url: data.report_url || data.assistant_message?.report_url || null,
        report_requested: Boolean(
          data.report_requested || data.assistant_message?.report_requested
        ),
        needs_human_review: Boolean(
          data.needs_human_review ||
          data.human_review_required ||
          data.needs_review ||
          data.assistant_message?.needs_human_review ||
          data.assistant_message?.human_review_required ||
          data.assistant_message?.needs_review
        ),
      };

      setMessages((previous) => [
        ...previous.filter(
          (message) => message.id !== temporaryMessage.id
        ),
        finalUserMessage,
        assistantMessage,
      ]);

      // Replace the sidebar sources with only the sources for this answer.
      setCitations(assistantMessage.citations || []);

      if (Array.isArray(data.attachments)) {
        setAttachments(data.attachments);
      }

      if (data?.investigation_id) {
        const updatedSession = {
          ...activeSession,
          investigation_id: data.investigation_id,
          title: data.chat_title || activeSession.title,
        };

        setActiveSession(updatedSession);
        setSessions((previous) =>
          previous.map((session) =>
            session.id === activeSession.id
              ? updatedSession
              : session
          )
        );
      }

      if (filesToSend.length > 0) {
        showToast(
          "success",
          `✓ ${filesToSend.length} evidence file${filesToSend.length > 1 ? "s" : ""} processed successfully`
        );
      }

      // Refresh the sidebar title/updated_at without replacing the open chat.
      try {
        const userId = getUserId();
        const sessionsResponse = await apiFetch(
          `/chat/sessions?user_id=${encodeURIComponent(userId)}`,
          {
            method: "GET",
            headers: {
              ...(token
                ? { Authorization: `Bearer ${token}` }
                : {}),
            },
          }
        );

        if (sessionsResponse.ok) {
          const sessionsData = await readResponse(sessionsResponse);
          const updatedSessions = normalizeSessions(sessionsData);
          setSessions(updatedSessions);

          const updatedActive = updatedSessions.find(
            (item) => item.id === activeSession.id
          );

          if (updatedActive) {
            setActiveSession(updatedActive);
          }
        }
      } catch (refreshError) {
        console.warn("Chat history refresh failed:", refreshError);
      }
    } catch (err) {
      console.error("handleSend error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Message failed."
      );

      setMessages((previous) =>
        previous.filter(
          (message) => message.id !== temporaryMessage.id
        )
      );

      // Put files back into the composer so the user does not lose them.
      setPendingFiles(filesToSend);
    } finally {
      setLoading(false);
      setUploading(false);
      setUploadStatus("");
    }
  }

  /* =========================================================
     ATTACH MENU
  ========================================================== */

  function openFilePicker() {
    fileInputRef.current?.click();
    setShowAttachMenu(false);
  }

  const handleFileUpload = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const selectedFiles = Array.from(event.target.files ?? []);
    event.target.value = "";

    if (selectedFiles.length === 0) {
      return;
    }

    if (!activeSession) {
      const message = "Please create or select a chat first.";
      setError(message);
      showToast("error", message);
      return;
    }

    const allowedExtensions = [
      ".pdf",
      ".docx",
      ".txt",
      ".csv",
      ".xls",
      ".xlsx",
      ".jpg",
      ".jpeg",
      ".png",
      ".gif",
    ];

    const invalidFile = selectedFiles.find((file) => {
      const lowerName = file.name.toLowerCase();
      return !allowedExtensions.some((extension) =>
        lowerName.endsWith(extension)
      );
    });

    if (invalidFile) {
      const message =
        "Supported files: PDF, DOCX, TXT, CSV, XLS, XLSX, JPG, JPEG, PNG, GIF.";
      setError(message);
      showToast("error", message);
      return;
    }

    setError("");
    setPendingFiles((previous) => [...previous, ...selectedFiles]);
    setUploadStatus(
      `${selectedFiles.length} file${selectedFiles.length > 1 ? "s" : ""} ready — type your question and press Enter to send everything together.`
    );
    showToast(
      "info",
      `${selectedFiles.length} file${selectedFiles.length > 1 ? "s" : ""} ready to send`
    );
  };

  /* =========================================================
     RENAME CHAT
  ========================================================== */

  function startRename(
    session: ChatSession
  ) {
    setRenamingId(session.id);
    setRenameValue(
      session.title
    );
    setMenuId(null);
  }

  async function saveRename(
    sessionId: number
  ) {
    const title =
      renameValue.trim();

    if (!title) {
      return;
    }

    try {
      setError("");

      const token =
        localStorage.getItem("token");

      const response =
        await apiFetch(
          `/chat/sessions/${sessionId}`,
          {
            method: "PATCH",
            headers: {
              "Content-Type":
                "application/json",
              ...(token
                ? {
                    Authorization: `Bearer ${token}`,
                  }
                : {}),
            },
            body: JSON.stringify({
              title,
            }),
          }
        );

      const data =
        await readResponse(response);

      if (!response.ok) {
        throw new Error(
          getApiError(
            data,
            "Rename failed."
          )
        );
      }

      setSessions((previous) =>
        previous.map(
          (session) =>
            session.id ===
            sessionId
              ? data
              : session
        )
      );

      if (
        activeSession?.id ===
        sessionId
      ) {
        setActiveSession(data);
      }

      setRenamingId(null);
      setRenameValue("");
    } catch (err) {
      console.error(
        "saveRename error:",
        err
      );

      setError(
        err instanceof Error
          ? err.message
          : "Rename failed."
      );
    }
  }

  /* =========================================================
     DELETE CHAT
  ========================================================== */

  async function deleteChat(
    sessionId: number
  ) {
    const confirmed =
      window.confirm(
        "Delete this chat permanently?"
      );

    if (!confirmed) {
      return;
    }

    try {
      setError("");

      const token =
        localStorage.getItem("token");

      const response =
        await apiFetch(
          `/chat/sessions/${sessionId}`,
          {
            method: "DELETE",
            headers: {
              ...(token
                ? {
                    Authorization: `Bearer ${token}`,
                  }
                : {}),
            },
          }
        );

      const data =
        await readResponse(response);

      if (!response.ok) {
        throw new Error(
          getApiError(
            data,
            "Delete failed."
          )
        );
      }

      const remaining =
        sessions.filter(
          (session) =>
            session.id !==
            sessionId
        );

      setSessions(remaining);
      setMenuId(null);

      if (
        activeSession?.id ===
        sessionId
      ) {
        if (remaining.length > 0) {
          await openSession(
            remaining[0]
          );
        } else {
          setActiveSession(null);
          setMessages([]);
          setCitations([]);
          setAttachments([]);
        }
      }
    } catch (err) {
      console.error(
        "deleteChat error:",
        err
      );

      setError(
        err instanceof Error
          ? err.message
          : "Delete failed."
      );
    }
  }

  /* =========================================================
     AUTO SCROLL
  ========================================================== */

  // Keep the chat pinned to the latest message only while
  // the user is already near the bottom. If they scroll up
  // to read older messages, new messages won't pull them down.
  const shouldAutoScrollRef = useRef(true);

  useEffect(() => {
    if (shouldAutoScrollRef.current) {
      messagesEndRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "end",
      });
    }
  }, [messages]);

  /* =========================================================
     CITATION ORDER
  ========================================================== */

  const groupedCitations =
    useMemo(() => {
      return [...citations].sort(
        (a, b) =>
          a.step - b.step
      );
    }, [citations]);

      const selectedKind = selectedCitation
    ? getPreviewKind(selectedCitation)
    : null;

  useEffect(() => {
    if (!selectedCitation) {
      setPreviewUrl(null);
      setPreviewError("");
      return;
    }

    // Excel / CSV / Word are download-only.
    if (getPreviewKind(selectedCitation) === "download") {
      setPreviewUrl(null);
      setPreviewError("");
      setPreviewLoading(false);
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;

    setPreviewLoading(true);
    setPreviewError("");
    setPreviewUrl(null);

    (async () => {
      try {
        const token = localStorage.getItem("token");
        const response = await fetch(
          buildFileUrl(selectedCitation.file_url),
          {
            headers: token
              ? { Authorization: `Bearer ${token}` }
              : {},
          }
        );

        if (!response.ok) {
          const data = await readResponse(response);
          throw new Error(getApiError(data, "Preview failed."));
        }

        const blob = await response.blob();
        if (cancelled) return;

        objectUrl = window.URL.createObjectURL(blob);
        setPreviewUrl(objectUrl);
      } catch (err) {
        if (!cancelled) {
          setPreviewError(
            err instanceof Error ? err.message : "Preview failed."
          );
        }
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (objectUrl) window.URL.revokeObjectURL(objectUrl);
    };
  }, [selectedCitation]);

  /* =========================================================
     RENDER
  ========================================================== */

  return (
    <div className="min-h-screen bg-[#c9fbfb] p-5">

      {/* =====================================================
          TOAST NOTIFICATION
      ====================================================== */}
      {toast && (
        <div className="fixed right-6 top-6 z-[200] w-[360px] max-w-[calc(100vw-2rem)]">
          <div
            className={`rounded-2xl border px-4 py-3 shadow-2xl ${
              toast.type === "success"
                ? "border-green-200 bg-green-50 text-green-700"
                : toast.type === "error"
                ? "border-red-200 bg-red-50 text-red-700"
                : "border-blue-200 bg-blue-50 text-blue-700"
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white font-bold shadow-sm">
                {toast.type === "success"
                  ? "✓"
                  : toast.type === "error"
                  ? "!"
                  : "i"}
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">
                  {toast.type === "success"
                    ? "Upload Complete"
                    : toast.type === "error"
                    ? "Upload Failed"
                    : "Processing File"}
                </p>

                <p className="mt-1 text-xs leading-5">
                  {toast.message}
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  setToast(null)
                }
                className="shrink-0 text-lg opacity-50 hover:opacity-100"
                aria-label="Close notification"
              >
                ×
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOP TITLE */}
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-950">
            Chat Workspace
          </h1>

          <p className="mt-1 text-sm text-slate-600">
            Investigate documents and evidence with intelligent chat.
          </p>
        </div>

        <div className="hidden items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 shadow-sm md:flex">
          <span className="h-2 w-2 rounded-full bg-blue-500" />
          Local AI Workspace
        </div>
      </div>

      {/* ERROR */}
      {error && (
        <div className="mb-4 flex items-center justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
          <span>{error}</span>

          <button
            type="button"
            onClick={loadSessions}
            className="shrink-0 rounded-lg bg-white px-3 py-2 text-xs font-bold text-red-600 shadow-sm hover:bg-red-100"
          >
            Retry
          </button>
        </div>
      )}

      {/* THREE COLUMN WORKSPACE */}
      <div className="grid min-h-[calc(100vh-150px)] grid-cols-1 gap-5 xl:h-[calc(100vh-150px)] xl:min-h-0 xl:grid-cols-[300px_minmax(0,1fr)_350px]">

        {/* ===================================================
            LEFT — CHAT HISTORY
        ==================================================== */}
        <aside className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">

          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-slate-900">
              Chat History
            </h2>

            <button
              type="button"
              onClick={createNewChat}
              title="New Chat"
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-xl font-medium text-white transition hover:bg-blue-700"
            >
              +
            </button>
          </div>

          <p className="mt-1 text-xs text-slate-400">
            Previous investigation conversations
          </p>

          <div className="mt-5 space-y-2">

            {loadingSessions && (
              <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-400">
                Loading chats...
              </div>
            )}

            {!loadingSessions &&
              sessions.length === 0 && (
                <div className="rounded-xl border border-dashed border-slate-200 p-5 text-center">
                  <p className="text-sm font-semibold text-slate-600">
                    No chats yet
                  </p>

                  <p className="mt-1 text-xs text-slate-400">
                    Click + to start a conversation.
                  </p>

                  <button
                    type="button"
                    onClick={createNewChat}
                    className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
                  >
                    + New Chat
                  </button>
                </div>
              )}

            {sessions.map((session) => (
              <div
                key={session.id}
                className={`group relative rounded-xl border transition ${
                  activeSession?.id ===
                  session.id
                    ? "border-blue-200 bg-blue-50"
                    : "border-transparent bg-slate-50 hover:border-slate-200 hover:bg-slate-100"
                }`}
              >

                {renamingId ===
                session.id ? (
                  <div className="p-2">
                    <input
                      autoFocus
                      value={renameValue}
                      onChange={(event) =>
                        setRenameValue(
                          event.target.value
                        )
                      }
                      onKeyDown={(event) => {
                        if (
                          event.key ===
                          "Enter"
                        ) {
                          saveRename(
                            session.id
                          );
                        }

                        if (
                          event.key ===
                          "Escape"
                        ) {
                          setRenamingId(
                            null
                          );
                        }
                      }}
                      className="w-full rounded-lg border border-blue-300 bg-white px-3 py-2 text-sm outline-none"
                    />

                    <div className="mt-2 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setRenamingId(
                            null
                          )
                        }
                        className="rounded-lg px-2 py-1 text-xs text-slate-500"
                      >
                        Cancel
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          saveRename(
                            session.id
                          )
                        }
                        className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-semibold text-white"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        openSession(
                          session
                        )
                      }
                      className="w-full px-4 py-3 pr-12 text-left"
                    >
                      <p className="truncate text-sm font-semibold text-slate-800">
                        {session.title}
                      </p>

                      <p className="mt-1 text-[11px] text-slate-400">
                        {formatDate(
                          session.updated_at
                        )}
                      </p>
                    </button>

                    {/* THREE DOT */}
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();

                        setMenuId(
                          menuId ===
                            session.id
                            ? null
                            : session.id
                        );
                      }}
                      className="absolute right-2 top-3 flex h-7 w-7 items-center justify-center rounded-lg text-lg text-slate-400 opacity-70 hover:bg-white hover:text-slate-700 group-hover:opacity-100"
                    >
                      ⋮
                    </button>

                    {/* CHAT MENU */}
                    {menuId ===
                      session.id && (
                      <div className="absolute right-2 top-11 z-30 w-36 rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
                        <button
                          type="button"
                          onClick={() =>
                            startRename(
                              session
                            )
                          }
                          className="w-full rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-600 hover:bg-slate-50"
                        >
                          Rename
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            deleteChat(
                              session.id
                            )
                          }
                          className="w-full rounded-lg px-3 py-2 text-left text-xs font-semibold text-red-600 hover:bg-red-50"
                        >
                          Delete
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            ))}
          </div>
        </aside>

        {/* ===================================================
            CENTER — CHAT
        ==================================================== */}
        <main className="flex min-h-[650px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:h-full xl:min-h-0">

          {/* HEADER */}
          <div className="border-b border-slate-200 px-5 py-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
                  System Intelligence
                </p>

                <h2 className="mt-1 text-lg font-bold text-slate-900">
                  {activeSession?.title ||
                    "Start a new investigation chat"}
                </h2>
              </div>
            </div>
          </div>

          {/* MESSAGES */}
          <div
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5"
            onScroll={(event) => {
              const element = event.currentTarget;
              const distanceFromBottom =
                element.scrollHeight -
                element.scrollTop -
                element.clientHeight;

              shouldAutoScrollRef.current =
                distanceFromBottom <= 120;
            }}
          >

            {!activeSession && (
              <div className="flex h-full min-h-[450px] items-center justify-center">
                <div className="max-w-md text-center">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-50 text-2xl text-blue-600">
                    ✦
                  </div>

                  <h3 className="mt-5 text-xl font-bold text-slate-900">
                    Start your investigation
                  </h3>

                  <p className="mt-2 text-sm leading-6 text-slate-500">
                    Create a chat and upload documents, images or evidence to begin.
                  </p>

                  <button
                    type="button"
                    onClick={createNewChat}
                    className="mt-5 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    + New Chat
                  </button>
                </div>
              </div>
            )}
                  {limitInfo && (
        <div
          className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => setLimitInfo(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white p-7 text-center shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-2xl">
              ⚠
            </div>

            <h3 className="mt-4 text-xl font-bold text-slate-900">
              Your limit has expired
            </h3>

            <p className="mt-2 text-sm leading-6 text-slate-600">
              {limitInfo.message}
            </p>

            {typeof limitInfo.used === "number" &&
              typeof limitInfo.limit === "number" && (
                <div className="mt-4">
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-amber-500"
                      style={{
                        width: `${Math.min(
                          100,
                          (limitInfo.used / limitInfo.limit) * 100
                        )}%`,
                      }}
                    />
                  </div>
                  <p className="mt-1 text-xs font-semibold text-slate-500">
                    {limitInfo.used} / {limitInfo.limit} documents used
                  </p>
                </div>
              )}

            <button
              type="button"
              onClick={() => {
                window.location.href = "/pricing";
              }}
              className="mt-6 w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-700">
              Upgrade your system
            </button>

            <button
              type="button"
              onClick={() => setLimitInfo(null)}
              className="mt-2 w-full rounded-xl px-4 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-50"
            >
              Maybe later
            </button>
          </div>
        </div>
      )}

            {activeSession &&
              messages.length === 0 && (
                <div className="flex min-h-[430px] items-center justify-center">
                  <div className="max-w-lg text-center">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-xl">
                      ◇
                    </div>

                    <h3 className="mt-4 text-lg font-bold text-slate-800">
                      Ask anything about your evidence
                    </h3>

                    <p className="mt-2 text-sm leading-6 text-slate-500">
                      Type your investigation question below, or use + to attach one or multiple evidence files. Nothing is processed until you press Enter or Send.
                    </p>
                  </div>
                </div>
              )}

            {pendingFiles.length > 0 && (
              <div className="mb-4 rounded-2xl border border-blue-200 bg-blue-50 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wide text-blue-700">
                    Ready to send · {pendingFiles.length} file{pendingFiles.length > 1 ? "s" : ""}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingFiles([]);
                      setUploadStatus("");
                    }}
                    className="text-xs font-semibold text-slate-500 hover:text-red-600"
                  >
                    Clear all
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {pendingFiles.map((file, index) => (
                    <div
                      key={`${file.name}-${file.size}-${index}`}
                      className="flex max-w-full items-center gap-2 rounded-xl border border-blue-100 bg-white px-3 py-2 shadow-sm"
                    >
                      <span className="text-base">
                        {file.type.startsWith("image/") ? "🖼" : "📄"}
                      </span>
                      <span className="max-w-[220px] truncate text-xs font-semibold text-slate-700">
                        {file.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setPendingFiles((previous) =>
                            previous.filter((_, i) => i !== index)
                          );
                        }}
                        className="font-bold text-slate-400 hover:text-red-500"
                        aria-label={`Remove ${file.name}`}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>

                <p className="mt-2 text-[11px] text-blue-600">
                  Files stay here until you press Enter or Send. They will then be stored in the linked investigation and indexed for RAG.
                </p>
              </div>
            )}

            {attachments.length > 0 && (
              <div className="mb-5 space-y-3">
                {attachments.map((file) => (
                  <div
                    key={file.id}
                    className="ml-auto max-w-[92%] rounded-2xl rounded-br-md border border-blue-200 bg-blue-50 p-3 shadow-sm"
                  >
                    {renamingAttachmentId === file.id ? (
                      <div className="flex items-center gap-2">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-lg shadow-sm">
                          📄
                        </span>

                        <input
                          autoFocus
                          value={attachmentRenameValue}
                          onChange={(event) =>
                            setAttachmentRenameValue(
                              event.target.value
                            )
                          }
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              saveAttachmentRename(file.id);
                            }

                            if (event.key === "Escape") {
                              setRenamingAttachmentId(null);
                              setAttachmentRenameValue("");
                            }
                          }}
                          className="min-w-0 flex-1 rounded-lg border border-blue-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 outline-none focus:ring-2 focus:ring-blue-100"
                        />

                        <button
                          type="button"
                          onClick={() =>
                            saveAttachmentRename(file.id)
                          }
                          className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white hover:bg-blue-700"
                        >
                          Save
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setRenamingAttachmentId(null);
                            setAttachmentRenameValue("");
                          }}
                          className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-3">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-xl shadow-sm">
                          📄
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-slate-800">
                            {file.filename}
                          </p>

                          <p className="mt-1 text-xs font-medium text-green-600">
                            ✓ Uploaded successfully
                          </p>

                          {file.document_id && (
                            <p className="mt-1 text-[10px] text-slate-400">
                              Document ID: {file.document_id}
                            </p>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              startAttachmentRename(file)
                            }
                            title="Rename file"
                            className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-sm text-slate-500 shadow-sm transition hover:bg-blue-50 hover:text-blue-600"
                          >
                            ✎
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              deleteAttachment(file)
                            }
                            title="Delete file from chat"
                            className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-sm font-bold text-red-500 shadow-sm transition hover:bg-red-50 hover:text-red-700"
                          >
                            🗑
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-4">

              {messages.map(
                (message) => (
                  <div
                    key={message.id}
                    className={
                      message.role ===
                      "user"
                        ? "flex justify-end"
                        : "flex justify-start"
                    }
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-6 ${
                        message.role ===
                        "user"
                          ? "rounded-br-md bg-blue-600 text-white"
                          : "rounded-bl-md bg-slate-100 text-slate-700"
                      }`}
                    >
                      {message.attachments && message.attachments.length > 0 && (
                        <div className="mb-3 space-y-2">
                          {message.attachments.map((attachment) => (
                            <div
                              key={attachment.id}
                              className="flex items-center gap-2 rounded-xl bg-white/15 px-3 py-2"
                            >
                              <span>📄</span>
                              <span className="truncate text-xs font-semibold">
                                {attachment.filename}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      <p className="whitespace-pre-wrap">
                        {message.content}
                      </p>

                      {message.role === "assistant" && requiresHumanReview(message) && (
                        <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                          ⚠ Human review required — please verify this evidence manually before making a decision.
                        </div>
                      )}

                      {message.role === "assistant" && hasReport(message) && (
                        <button
                          type="button"
                          onClick={() => downloadReport(message)}
                          className="mt-3 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700"
                        >
                          ↓ Download PDF Report
                        </button>
                      )}

                      {message.citations &&
                        message.citations
                          .length >
                          0 && (
                          <div className="mt-3 border-t border-slate-200/70 pt-3">
                            <p className="text-[11px] font-bold uppercase tracking-wide opacity-70">
                              Sources
                            </p>

                            <div className="mt-2 flex flex-wrap gap-2">
                              {message.citations.map(
                                (
                                  citation
                                ) => (
                                  <button
                                    type="button"
                                    key={
                                      citation.id
                                    }
                                    onClick={() =>
                                      setSelectedCitation(
                                        citation
                                      )
                                    }
                                    className="rounded-lg bg-white px-2 py-1 text-[11px] font-semibold text-blue-600 shadow-sm"
                                  >
                                    {
                                      citation.source_label
                                    }
                                  </button>
                                )
                              )}
                            </div>
                          </div>
                        )}
                    </div>
                  </div>
                )
              )}

              {loading && (
                <div className="flex justify-start">
                  <div className="rounded-2xl rounded-bl-md bg-slate-100 px-5 py-4">
                    <div className="flex gap-1">
                      <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400" />

                      <span
                        className="h-2 w-2 animate-bounce rounded-full bg-slate-400"
                        style={{
                          animationDelay:
                            "120ms",
                        }}
                      />

                      <span
                        className="h-2 w-2 animate-bounce rounded-full bg-slate-400"
                        style={{
                          animationDelay:
                            "240ms",
                        }}
                      />
                    </div>
                  </div>
                </div>
              )}

            </div>

            <div
              ref={messagesEndRef}
            />
          </div>

          {/* COMPOSER */}
          <div className="border-t border-slate-200 p-4">

            {/* ATTACH MENU */}
            {showAttachMenu && (
              <div className="mb-3 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
                <button
                  type="button"
                  onClick={openFilePicker}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left hover:bg-slate-50"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                    ▣
                  </span>

                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      Add photos & files
                    </p>

                    <p className="text-xs text-slate-400">
                      PDF, DOCX, TXT, CSV, XLS, XLSX or images
                    </p>
                  </div>
                </button>
              </div>
            )}

            <form
              onSubmit={handleSend}
              className="flex items-end gap-2"
            >
              {/* PLUS */}
              <button
                type="button"
                onClick={() =>
                  setShowAttachMenu(
                    (value) =>
                      !value
                  )
                }
                disabled={
                  !activeSession
                }
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border text-xl font-medium transition ${
                  activeSession
                    ? "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    : "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300"
                }`}
              >
                +
              </button>

              <textarea
                value={input}
                onChange={(event) =>
                  setInput(
                    event.target.value
                  )
                }
                onKeyDown={(event) => {
                  if (
                    event.key ===
                      "Enter" &&
                    !event.shiftKey
                  ) {
                    event.preventDefault();
                    handleSend();
                  }
                }}
                disabled={
                  !activeSession ||
                  loading ||
                  uploading
                }
                rows={1}
                placeholder={
                  activeSession
                    ? pendingFiles.length > 0
                      ? "Ask about these files..."
                      : "Ask a question..."
                    : "Create a chat first..."
                }
                className="max-h-32 min-h-[44px] flex-1 resize-none rounded-xl border border-slate-200 px-4 py-3 text-sm text-slate-700 outline-none transition focus:border-blue-400 disabled:bg-slate-50"
              />

              <button
                type="submit"
                disabled={
                  !activeSession ||
                  (!input.trim() && pendingFiles.length === 0) ||
                  loading ||
                  uploading
                }
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-lg text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                ↑
              </button>
            </form>

            {(uploading || uploadStatus) && (
              <div
                className={`mt-3 rounded-xl border px-3 py-2 text-xs font-semibold ${
                  uploading
                    ? "border-blue-200 bg-blue-50 text-blue-600"
                    : uploadStatus.startsWith("✓")
                    ? "border-green-200 bg-green-50 text-green-700"
                    : "border-slate-200 bg-slate-50 text-slate-600"
                }`}
              >
                <div className="flex items-center gap-2">
                  {uploading && (
                    <span className="h-3 w-3 animate-spin rounded-full border-2 border-blue-200 border-t-blue-600" />
                  )}

                  <span>
                    {uploadStatus ||
                      "Processing file..."}
                  </span>
                </div>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.docx,.txt,.csv,.xlsx,.xls,.jpg,.jpeg,.png,.gif"
              onChange={
                handleFileUpload
              }
              className="hidden"
            />
          </div>
        </main>

        {/* ===================================================
            RIGHT — SOURCE CITATIONS
        ==================================================== */}
        <aside className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">

          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                Source Citations
              </h2>

              <p className="mt-1 text-xs text-slate-400">
                Evidence used in this conversation
              </p>
            </div>

            <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-600">
              {groupedCitations.length}
            </span>
          </div>

          <div className="mt-5 space-y-3">

            {groupedCitations.length ===
              0 && (
                <div className="rounded-xl border border-dashed border-slate-200 p-5 text-center">
                  <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                    ▤
                  </div>

                  <p className="mt-3 text-sm font-semibold text-slate-600">
                    No sources yet
                  </p>

                  <p className="mt-1 text-xs leading-5 text-slate-400">
                    Sources used for your latest answer will appear here.
                  </p>
                </div>
              )}

            {groupedCitations.map(
              (citation, index) => (
                <button
                  type="button"
                  key={citation.id}
                  onClick={() =>
                    setSelectedCitation(
                      citation
                    )
                  }
                  className="group relative flex w-full gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-left transition hover:border-blue-200 hover:bg-blue-50"
                >
                  <div className="flex shrink-0 flex-col items-center">
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                      {citation.step ||
                        index + 1}
                    </div>

                    {index !==
                      groupedCitations.length -
                        1 && (
                      <div className="mt-1 h-8 w-px bg-blue-100" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-slate-800">
                      {
                        citation.source_label
                      }
                    </p>

                    <p className="mt-1 truncate text-xs text-slate-500">
                      {
                        citation.filename
                      }
                    </p>

                    <div className="mt-2 flex items-center gap-2">
                      <span className="rounded-md bg-white px-2 py-1 text-[10px] font-semibold text-slate-500">
                        {
                          citation.file_type
                        }
                      </span>

                      {citation.page && (
                        <span className="text-[10px] text-slate-400">
                          Page{" "}
                          {
                            citation.page
                          }
                        </span>
                      )}
                    </div>
                  </div>

                  <span className="self-center text-slate-300 transition group-hover:text-blue-500">
                    ›
                  </span>
                </button>
              )
            )}
          </div>

          {/* SOURCE FLOW */}
          {groupedCitations.length >
            0 && (
            <div className="mt-6 rounded-xl bg-blue-50 p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-blue-600">
                Source Flow
              </p>

              <div className="mt-3 space-y-2">
                {groupedCitations
                  .slice(0, 4)
                  .map(
                    (
                      citation,
                      index
                    ) => (
                      <div
                        key={
                          citation.id
                        }
                        className="flex items-center gap-2"
                      >
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-[9px] font-bold text-white">
                          {index + 1}
                        </span>

                        <span className="truncate text-xs text-slate-600">
                          {
                            citation.filename
                          }
                        </span>
                      </div>
                    )
                  )}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* =====================================================
          FULL SOURCE PREVIEW
      ====================================================== */}
      {selectedCitation && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 p-4"
          onClick={() =>
            setSelectedCitation(
              null
            )
          }
        >
          <div
            className="flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(event) =>
              event.stopPropagation()
            }
          >
            {/* PREVIEW HEADER */}
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  ▤
                </div>

                <div className="min-w-0">
                  <p className="text-xs font-semibold text-blue-600">
                    Source{" "}
                    {
                      selectedCitation.step
                    }
                  </p>

                  <h2 className="truncate text-sm font-bold text-slate-900">
                    {
                      selectedCitation.filename
                    }
                  </h2>
                </div>
              </div>

              <div className="ml-3 flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  
                  onClick={() =>
                     downloadFile(
                        toDownloadUrl(selectedCitation.file_url),
                     selectedCitation.filename
                     )}
                  className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white hover:bg-blue-700"
                >
                  ↓ Download File
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setSelectedCitation(null)
                  }
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-lg text-slate-500 hover:bg-slate-200"
                >
                  ×
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-slate-100 p-6">
  {selectedKind === "download" ? (
    <div className="mx-auto flex min-h-full max-w-xl flex-col items-center justify-center text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-3xl shadow">
        📊
      </div>

      <h3 className="mt-4 text-lg font-bold text-slate-800">
        This file cannot be previewed
      </h3>

      <p className="mt-2 text-sm leading-6 text-slate-500">
        Excel, CSV and Word files are download-only. Use the
        Download File button to open it on your computer.
      </p>

      {selectedCitation.snippet && (
        <pre className="mt-5 max-h-64 w-full overflow-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-white p-4 text-left text-xs text-slate-600">
          {selectedCitation.snippet}
        </pre>
      )}
    </div>
  ) : previewLoading ? (
    <div className="flex min-h-full items-center justify-center gap-3 text-sm font-semibold text-slate-500">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600" />
      Loading preview...
    </div>
  ) : previewError ? (
    <div className="flex min-h-full items-center justify-center">
      <div className="max-w-md rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-600">
        {previewError}
      </div>
    </div>
  ) : previewUrl && selectedKind === "image" ? (
    <div className="flex min-h-full items-center justify-center">
      <img
        src={previewUrl}
        alt={selectedCitation.filename}
        className="max-h-full max-w-full rounded-lg object-contain shadow-lg"
      />
    </div>
  ) : previewUrl && selectedKind === "pdf" ? (
    <iframe
      src={previewUrl}
      title={selectedCitation.filename}
      className="h-full min-h-[700px] w-full rounded-xl border border-slate-200 bg-white"
    />
  ) : null}
</div>
          </div>
        </div>
      )}
    </div>
  );
}

/* =========================================================
   PREVIEW INFO
========================================================= */

function PreviewInfo({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div>
      <p className="text-xs text-slate-400">
        {label}
      </p>

      <p className="mt-1 break-words text-sm font-semibold text-slate-700">
        {value}
      </p>
    </div>
  );
}

const IMAGE_EXTENSIONS = [
  "png", "jpg", "jpeg", "gif", "webp", "bmp", "svg", "avif",
];

function getPreviewKind(
  citation: Citation
): "image" | "pdf" | "download" {
  const ext = (
    citation.file_type ||
    citation.filename.split(".").pop() ||
    ""
  )
    .toLowerCase()
    .replace(".", "");

  if (IMAGE_EXTENSIONS.includes(ext)) return "image";
  if (ext === "pdf") return "pdf";
  return "download"; // xlsx, xls, csv, docx, txt, tiff ...
}

// file_url points to /preview; downloads must use /download
function toDownloadUrl(fileUrl: string): string {
  return fileUrl.replace("/preview", "/download");
}

/* =========================================================
   DATE FORMAT
========================================================= */

function formatDate(
  date: string
) {
  try {
    return new Date(
      date
    ).toLocaleDateString(
      "en-US",
      {
        month: "short",
        day: "numeric",
        year: "numeric",
      }
    );
  } catch {
    return date;
  }
}
