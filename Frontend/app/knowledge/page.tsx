"use client";

import {
  ChangeEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ||
  "http://127.0.0.1:8000";

type FileItem = {
  id: number;
  attachment_id: number;
  document_id: number;
  chat_id: number;
  filename: string;
  content_type: string | null;
  created_at: string | null;
  size?: number | null;
};

type ChatSession = {
  id: number;
  title?: string;
  user_id?: number;
  investigation_id?: number | null;
  created_at?: string;
  updated_at?: string;
};

function getUserId(): number | null {
  if (typeof window === "undefined") {
    return null;
  }

  const keys = [
    "user_id",
    "userId",
    "id",
  ];

  for (const key of keys) {
    const value =
      window.localStorage.getItem(key);

    if (!value) continue;

    const numberValue = Number(value);

    if (
      Number.isFinite(numberValue) &&
      numberValue > 0
    ) {
      return numberValue;
    }
  }

  try {
    const rawUser =
      window.localStorage.getItem("user");

    if (rawUser) {
      const parsed =
        JSON.parse(rawUser);

      const id = Number(
        parsed?.id ??
          parsed?.user_id
      );

      if (
        Number.isFinite(id) &&
        id > 0
      ) {
        return id;
      }
    }
  } catch {
    // Ignore invalid JSON.
  }

  return null;
}

async function readResponse(
  response: Response
) {
  const contentType =
    response.headers.get(
      "content-type"
    ) || "";

  if (
    contentType.includes(
      "application/json"
    )
  ) {
    return response.json();
  }

  return response.text();
}

function getApiError(
  data: any,
  fallback: string
): string {
  if (!data) {
    return fallback;
  }

  if (typeof data === "string") {
    return data;
  }

  if (
    typeof data.detail === "string"
  ) {
    return data.detail;
  }

  if (
    typeof data.message === "string"
  ) {
    return data.message;
  }

  if (Array.isArray(data.detail)) {
    return data.detail
      .map(
        (item: any) =>
          item?.msg ||
          String(item)
      )
      .join(", ");
  }

  return fallback;
}

function formatDate(
  value:
    | string
    | null
    | undefined
): string {
  if (!value) {
    return "—";
  }

  const date = new Date(value);

  if (
    Number.isNaN(
      date.getTime()
    )
  ) {
    return "—";
  }

  return date.toLocaleString(
    undefined,
    {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }
  );
}

function formatFileSize(
  bytes:
    | number
    | null
    | undefined
): string {
  if (
    !bytes ||
    bytes <= 0
  ) {
    return "—";
  }

  const units = [
    "Bytes",
    "KB",
    "MB",
    "GB",
  ];

  let size = bytes;
  let unitIndex = 0;

  while (
    size >= 1024 &&
    unitIndex <
      units.length - 1
  ) {
    size /= 1024;
    unitIndex++;
  }

  return `${size.toFixed(
    unitIndex === 0 ? 0 : 1
  )} ${units[unitIndex]}`;
}

function getExtension(
  filename: string
): string {
  const parts =
    filename
      .split(".")
      .filter(Boolean);

  if (parts.length < 2) {
    return "FILE";
  }

  return parts[
    parts.length - 1
  ].toUpperCase();
}

function getFileType(
  filename: string,
  contentType?:
    | string
    | null
): string {
  if (contentType) {
    if (
      contentType.includes(
        "pdf"
      )
    ) {
      return "PDF";
    }

    if (
      contentType.includes(
        "spreadsheet"
      ) ||
      contentType.includes(
        "excel"
      )
    ) {
      return "XLSX";
    }

    if (
      contentType.includes(
        "word"
      ) ||
      contentType.includes(
        "document"
      )
    ) {
      return "DOCX";
    }

    if (
      contentType.includes(
        "image"
      )
    ) {
      return "IMAGE";
    }
  }

  return getExtension(
    filename
  );
}

function getFileIcon(
  filename: string
): {
  symbol: string;
  className: string;
} {
  const type =
    getExtension(filename);

  if (type === "PDF") {
    return {
      symbol: "PDF",
      className:
        "bg-red-50 text-red-600 border-red-200",
    };
  }

  if (
    type === "XLSX" ||
    type === "XLS" ||
    type === "CSV"
  ) {
    return {
      symbol:
        type === "CSV"
          ? "CSV"
          : "XLS",
      className:
        "bg-emerald-50 text-emerald-600 border-emerald-200",
    };
  }

  if (
    type === "DOCX" ||
    type === "DOC"
  ) {
    return {
      symbol: "DOC",
      className:
        "bg-blue-50 text-blue-600 border-blue-200",
    };
  }

  if (
    type === "PNG" ||
    type === "JPG" ||
    type === "JPEG" ||
    type === "GIF" ||
    type === "WEBP"
  ) {
    return {
      symbol: "IMG",
      className:
        "bg-purple-50 text-purple-600 border-purple-200",
    };
  }

  if (type === "TXT") {
    return {
      symbol: "TXT",
      className:
        "bg-slate-50 text-slate-600 border-slate-200",
    };
  }

  if (type === "ZIP") {
    return {
      symbol: "ZIP",
      className:
        "bg-amber-50 text-amber-600 border-amber-200",
    };
  }

  return {
    symbol: "FILE",
    className:
      "bg-slate-50 text-slate-600 border-slate-200",
  };
}

function SidebarItem({
  icon,
  label,
  href,
  active = false,
}: {
  icon: string;
  label: string;
  href: string;
  active?: boolean;
}) {
  return (
    <a
      href={href}
      className={`flex h-11 items-center gap-3 rounded-lg px-4 text-sm font-medium transition ${
        active
          ? "bg-blue-50 text-blue-700"
          : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
      }`}
    >
      <span className="flex w-5 justify-center text-base">
        {icon}
      </span>

      <span>{label}</span>
    </a>
  );
}

function LoadingRows() {
  return (
    <>
      {Array.from({
        length: 6,
      }).map((_, index) => (
        <tr
          key={index}
          className="border-b border-slate-100"
        >
          <td className="px-5 py-5">
            <div className="h-4 w-4 animate-pulse rounded bg-slate-200" />
          </td>

          <td className="px-3 py-5">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 animate-pulse rounded-lg bg-slate-200" />

              <div className="space-y-2">
                <div className="h-3 w-52 animate-pulse rounded bg-slate-200" />

                <div className="h-2 w-24 animate-pulse rounded bg-slate-100" />
              </div>
            </div>
          </td>

          <td className="px-3 py-5">
            <div className="h-6 w-14 animate-pulse rounded-full bg-slate-100" />
          </td>

          <td className="px-3 py-5">
            <div className="h-3 w-14 animate-pulse rounded bg-slate-100" />
          </td>

          <td className="px-3 py-5">
            <div className="h-3 w-32 animate-pulse rounded bg-slate-100" />
          </td>

          <td className="px-5 py-5">
            <div className="ml-auto h-8 w-28 animate-pulse rounded bg-slate-100" />
          </td>
        </tr>
      ))}
    </>
  );
}

export default function KnowledgeBasePage() {
  const [files, setFiles] =
    useState<FileItem[]>([]);

  const [search, setSearch] =
    useState("");

  const [loading, setLoading] =
    useState(true);

  const [uploading, setUploading] =
    useState(false);

  const [error, setError] =
    useState("");

  const [success, setSuccess] =
    useState("");

  const [selectedIds, setSelectedIds] =
    useState<number[]>([]);

  const [
    showUploadMenu,
    setShowUploadMenu,
  ] = useState(false);

  const fileInputRef =
    useRef<HTMLInputElement | null>(
      null
    );

  const imageInputRef =
    useRef<HTMLInputElement | null>(
      null
    );

  const [previewFile, setPreviewFile] =
    useState<FileItem | null>(null);

  const [previewUrl, setPreviewUrl] =
    useState("");

  const [previewLoading, setPreviewLoading] =
    useState(false);

  const [previewError, setPreviewError] =
    useState("");

  /*
   * =========================================================
   * LOAD ALL UPLOADED FILES
   * =========================================================
   */

  async function loadFiles() {
    const userId =
      getUserId();

    if (!userId) {
      setLoading(false);

      setError(
        "User session not found. Please log in again."
      );

      return;
    }

    setLoading(true);
    setError("");

    try {
      const sessionsResponse =
        await fetch(
          `${API_BASE}/chat/sessions?user_id=${userId}`,
          {
            method: "GET",
          }
        );

      const sessionsData =
        await readResponse(
          sessionsResponse
        );

      if (
        !sessionsResponse.ok
      ) {
        throw new Error(
          getApiError(
            sessionsData,
            "Failed to load chat sessions."
          )
        );
      }

      const sessions: ChatSession[] =
        Array.isArray(
          sessionsData
        )
          ? sessionsData
          : sessionsData?.sessions ||
            [];

      const allFiles: FileItem[] =
        [];

      /*
       * Every chat can contain
       * ChatAttachment records.
       */
      for (
        const session of sessions
      ) {
        try {
          const response =
            await fetch(
              `${API_BASE}/chat/sessions/${session.id}/attachments`,
              {
                method: "GET",
              }
            );

          const data =
            await readResponse(
              response
            );

          if (!response.ok) {
            continue;
          }

          const attachments =
            Array.isArray(data)
              ? data
              : data?.attachments ||
                [];

          for (
            const attachment of attachments
          ) {
            if (
              !attachment?.document_id ||
              !attachment?.filename
            ) {
              continue;
            }

            allFiles.push({
              id: Number(
                attachment.id ??
                  attachment.attachment_id
              ),

              attachment_id:
                Number(
                  attachment.attachment_id ??
                    attachment.id
                ),

              document_id:
                Number(
                  attachment.document_id
                ),

              chat_id:
                Number(
                  session.id
                ),

              filename:
                attachment.filename,

              content_type:
                attachment.content_type ??
                null,

              created_at:
                attachment.created_at ??
                null,

              size:
                attachment.size ??
                null,
            });
          }
        } catch {
          /*
           * If one chat fails,
           * continue loading other chats.
           */
        }
      }

      /*
       * Remove duplicates.
       */
      const unique =
        new Map<
          string,
          FileItem
        >();

      for (
        const file of allFiles
      ) {
        const key =
          `${file.chat_id}-${file.document_id}`;

        if (
          !unique.has(key)
        ) {
          unique.set(
            key,
            file
          );
        }
      }

      const result =
        Array.from(
          unique.values()
        );

      /*
       * Newest first.
       */
      result.sort(
        (a, b) => {
          const dateA =
            a.created_at
              ? new Date(
                  a.created_at
                ).getTime()
              : 0;

          const dateB =
            b.created_at
              ? new Date(
                  b.created_at
                ).getTime()
              : 0;

          return dateB - dateA;
        }
      );

      setFiles(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to load uploaded files."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadFiles();
  }, []);

  /*
   * =========================================================
   * FILTER
   * =========================================================
   */

  const filteredFiles =
    useMemo(() => {
      const query =
        search
          .trim()
          .toLowerCase();

      if (!query) {
        return files;
      }

      return files.filter(
        (file) =>
          file.filename
            .toLowerCase()
            .includes(query) ||
          getFileType(
            file.filename,
            file.content_type
          )
            .toLowerCase()
            .includes(query)
      );
    }, [
      files,
      search,
    ]);

  /*
   * =========================================================
   * SELECT FILE
   * =========================================================
   */

  function toggleSelect(
    id: number
  ) {
    setSelectedIds(
      (previous) => {
        if (
          previous.includes(id)
        ) {
          return previous.filter(
            (item) =>
              item !== id
          );
        }

        return [
          ...previous,
          id,
        ];
      }
    );
  }

  function toggleSelectAll() {
    if (
      filteredFiles.length >
        0 &&
      selectedIds.length ===
        filteredFiles.length
    ) {
      setSelectedIds([]);
      return;
    }

    setSelectedIds(
      filteredFiles.map(
        (file) => file.id
      )
    );
  }

  /*
   * =========================================================
   * FILE URL
   * =========================================================
   */

  function getFileUrl(
    file: FileItem
  ): string {
    return (
      `${API_BASE}/chat/documents/` +
      `${file.document_id}/preview` +
      `?chat_id=${file.chat_id}`
    );
  }

  /*
   * =========================================================
   * VIEW / PREVIEW
   * =========================================================
   */

  function closePreview() {
    if (previewUrl) {
      window.URL.revokeObjectURL(previewUrl);
    }

    setPreviewUrl("");
    setPreviewFile(null);
    setPreviewError("");
    setPreviewLoading(false);
  }

  async function viewFile(file: FileItem) {
    if (previewUrl) {
      window.URL.revokeObjectURL(previewUrl);
    }

    setPreviewFile(file);
    setPreviewUrl("");
    setPreviewError("");
    setPreviewLoading(true);

    try {
      const response = await fetch(getFileUrl(file));

      if (!response.ok) {
        const data = await readResponse(response);
        throw new Error(
          getApiError(
            data,
            `Preview failed with status ${response.status}.`
          )
        );
      }

      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      setPreviewUrl(blobUrl);
    } catch (err) {
      setPreviewError(
        err instanceof Error
          ? err.message
          : "Unable to preview this file."
      );
    } finally {
      setPreviewLoading(false);
    }
  }

  /*
   * =========================================================
   * DOWNLOAD
   * =========================================================
   */

  async function downloadFile(
    file: FileItem
  ) {
    setError("");
    setSuccess("");

    try {
      const response =
        await fetch(
          getFileUrl(file)
        );

      if (!response.ok) {
        const data =
          await readResponse(
            response
          );

        throw new Error(
          getApiError(
            data,
            `Download failed with status ${response.status}.`
          )
        );
      }

      const blob =
        await response.blob();

      const blobUrl =
        window.URL.createObjectURL(
          blob
        );

      const link =
        document.createElement(
          "a"
        );

      link.href =
        blobUrl;

      link.download =
        file.filename;

      document.body.appendChild(
        link
      );

      link.click();

      link.remove();

      window.URL.revokeObjectURL(
        blobUrl
      );

      setSuccess(
        `${file.filename} downloaded successfully.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to download file."
      );
    }
  }

  /*
   * =========================================================
   * DELETE
   * =========================================================
   */

  async function deleteFile(
    file: FileItem
  ) {
    const confirmed =
      window.confirm(
        `Delete "${file.filename}"?`
      );

    if (!confirmed) {
      return;
    }

    setError("");
    setSuccess("");

    try {
      const response =
        await fetch(
          `${API_BASE}/chat/attachments/${file.attachment_id}`,
          {
            method: "DELETE",
          }
        );

      const data =
        await readResponse(
          response
        );

      if (!response.ok) {
        throw new Error(
          getApiError(
            data,
            "Failed to delete file."
          )
        );
      }

      setFiles(
        (previous) =>
          previous.filter(
            (item) =>
              item.id !==
              file.id
          )
      );

      setSelectedIds(
        (previous) =>
          previous.filter(
            (id) =>
              id !== file.id
          )
      );

      setSuccess(
        `${file.filename} deleted successfully.`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to delete file."
      );
    }
  }

  /*
   * =========================================================
   * FILE PICKER
   * =========================================================
   */

  function openFilePicker() {
    setShowUploadMenu(false);

    fileInputRef.current?.click();
  }

  function openImagePicker() {
    setShowUploadMenu(false);

    imageInputRef.current?.click();
  }

  /*
   * =========================================================
   * UPLOAD
   * =========================================================
   */

  async function uploadFiles(
    selectedFiles: File[]
  ) {
    if (
      !selectedFiles.length
    ) {
      return;
    }

    const userId =
      getUserId();

    if (!userId) {
      setError(
        "User session not found. Please log in again."
      );

      return;
    }

    setUploading(true);
    setError("");
    setSuccess("");

    try {
      /*
       * Find an existing chat.
       */
      const sessionsResponse =
        await fetch(
          `${API_BASE}/chat/sessions?user_id=${userId}`
        );

      const sessionsData =
        await readResponse(
          sessionsResponse
        );

      let sessionId:
        | number
        | null = null;

      if (
        sessionsResponse.ok
      ) {
        const sessions =
          Array.isArray(
            sessionsData
          )
            ? sessionsData
            : sessionsData?.sessions ||
              [];

        if (
          sessions.length >
          0
        ) {
          sessionId =
            Number(
              sessions[0].id
            );
        }
      }

      /*
       * If no chat exists,
       * create one.
       */
      if (!sessionId) {
        const createResponse =
          await fetch(
            `${API_BASE}/chat/sessions`,
            {
              method: "POST",

              headers: {
                "Content-Type":
                  "application/json",
              },

              body: JSON.stringify({
                user_id:
                  userId,

                investigation_id:
                  null,

                title:
                  "Knowledge Base Upload",
              }),
            }
          );

        const createData =
          await readResponse(
            createResponse
          );

        if (
          !createResponse.ok
        ) {
          throw new Error(
            getApiError(
              createData,
              "Failed to create chat session."
            )
          );
        }

        sessionId =
          Number(
            createData?.id ??
              createData?.session?.id
          );
      }

      if (!sessionId) {
        throw new Error(
          "Could not create an upload session."
        );
      }

      /*
       * Upload every selected file
       * through existing backend.
       */
      for (
        const selectedFile of selectedFiles
      ) {
        const formData =
          new FormData();

        formData.append(
          "file",
          selectedFile
        );

        const response =
          await fetch(
            `${API_BASE}/chat/sessions/${sessionId}/attachments`,
            {
              method: "POST",
              body: formData,
            }
          );

        const data =
          await readResponse(
            response
          );

        if (
          !response.ok
        ) {
          throw new Error(
            getApiError(
              data,
              `Upload failed for ${selectedFile.name}.`
            )
          );
        }
      }

      setSuccess(
        `${selectedFiles.length} file${
          selectedFiles.length >
          1
            ? "s"
            : ""
        } uploaded successfully.`
      );

      await loadFiles();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to upload files."
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleFileChange(
    event: ChangeEvent<HTMLInputElement>
  ) {
    const selectedFiles =
      Array.from(
        event.target.files ||
          []
      );

    /*
     * Reset input so the same
     * file can be selected again.
     */
    event.target.value = "";

    await uploadFiles(
      selectedFiles
    );
  }

  /*
   * =========================================================
   * COUNTS
   * =========================================================
   */

  const pdfCount =
    files.filter(
      (file) =>
        getExtension(
          file.filename
        ) === "PDF"
    ).length;

  const imageCount =
    files.filter(
      (file) =>
        [
          "PNG",
          "JPG",
          "JPEG",
          "GIF",
          "WEBP",
        ].includes(
          getExtension(
            file.filename
          )
        )
    ).length;

  return (
    <>
        {/* ================================================= */}
        {/* MAIN KNOWLEDGE BASE                               */}
        {/* ================================================= */}

        <main className="min-w-0 flex-1 p-5 lg:p-8">

          <div className="mx-auto max-w-[1400px]">

            {/* PAGE TITLE */}

            <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">

              <div>

                <h2 className="text-3xl font-bold tracking-tight">
                  Knowledge Base
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  All your uploaded evidence files are stored here.
                </p>

              </div>

              {/* UPLOAD */}

              <div className="relative">

                <button
                  type="button"
                  onClick={() =>
                    setShowUploadMenu(
                      (value) =>
                        !value
                    )
                  }
                  disabled={uploading}
                  className="inline-flex h-11 items-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >

                  <span className="text-lg">
                    +
                  </span>

                  {uploading
                    ? "Uploading..."
                    : "Upload Files"}

                </button>

                {showUploadMenu && (
                  <div className="absolute right-0 top-14 z-50 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white p-2 shadow-xl">

                    <button
                      type="button"
                      onClick={
                        openFilePicker
                      }
                      className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm hover:bg-blue-50"
                    >
                      <span>
                        📄
                      </span>

                      <span>
                        Documents
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={
                        openImagePicker
                      }
                      className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm hover:bg-blue-50"
                    >
                      <span>
                        🖼️
                      </span>

                      <span>
                        Images
                      </span>
                    </button>

                  </div>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  hidden
                  multiple
                  accept=".pdf,.doc,.docx,.txt,.csv,.xls,.xlsx,.zip"
                  onChange={
                    handleFileChange
                  }
                />

                <input
                  ref={imageInputRef}
                  type="file"
                  hidden
                  multiple
                  accept="image/*"
                  onChange={
                    handleFileChange
                  }
                />

              </div>

            </div>

            {/* MOBILE SEARCH */}

            <div className="mb-5 md:hidden">

              <div className="relative">

                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                  🔍
                </span>

                <input
                  value={search}
                  onChange={(event) =>
                    setSearch(
                      event.target.value
                    )
                  }
                  placeholder="Search your uploaded files..."
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-4 text-sm outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-100"
                />

              </div>

            </div>

            {/* ERROR */}

            {error && (
              <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            {/* SUCCESS */}

            {success && (
              <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
                ✓ {success}
              </div>
            )}

            {/* ================================================= */}
            {/* STAT CARDS                                         */}
            {/* ================================================= */}

            <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

                <p className="text-xs font-medium text-slate-500">
                  Uploaded Files
                </p>

                <div className="mt-2 flex items-center justify-between">

                  <p className="text-2xl font-bold">
                    {files.length}
                  </p>

                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    ▣
                  </div>

                </div>

              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

                <p className="text-xs font-medium text-slate-500">
                  PDF Files
                </p>

                <div className="mt-2 flex items-center justify-between">

                  <p className="text-2xl font-bold">
                    {pdfCount}
                  </p>

                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-sm font-bold text-red-600">
                    PDF
                  </div>

                </div>

              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

                <p className="text-xs font-medium text-slate-500">
                  Images
                </p>

                <div className="mt-2 flex items-center justify-between">

                  <p className="text-2xl font-bold">
                    {imageCount}
                  </p>

                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-purple-50 text-sm font-bold text-purple-600">
                    IMG
                  </div>

                </div>

              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">

                <p className="text-xs font-medium text-slate-500">
                  Search Results
                </p>

                <div className="mt-2 flex items-center justify-between">

                  <p className="text-2xl font-bold">
                    {
                      filteredFiles.length
                    }
                  </p>

                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    ⌕
                  </div>

                </div>

              </div>

            </div>

            {/* ================================================= */}
            {/* FILE TABLE                                        */}
            {/* ================================================= */}

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">

              {/* TABLE TOP */}

              <div className="border-b border-slate-200 px-5 py-4">

                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">

                  <div>

                    <h3 className="text-xl font-bold">
                      Uploaded Files (
                      {files.length}
                      )
                    </h3>

                    <p className="mt-1 text-xs text-slate-500">
                      Click a file to open it. Use the download icon to save it.
                    </p>

                  </div>

                  <div className="relative w-full md:w-[310px]">

                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
                      🔍
                    </span>

                    <input
                      value={search}
                      onChange={(event) =>
                        setSearch(
                          event.target.value
                        )
                      }
                      placeholder="Search files by name..."
                      className="h-10 w-full rounded-lg border border-slate-200 pl-10 pr-3 text-sm outline-none focus:border-blue-400 focus:ring-4 focus:ring-blue-100"
                    />

                  </div>

                </div>

              </div>

              {/* TABLE */}

              <div className="overflow-x-auto">

                <table className="w-full min-w-[850px] border-collapse">

                  <thead>

                    <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">

                      <th className="w-14 px-5 py-4">

                        <input
                          type="checkbox"
                          checked={
                            filteredFiles.length >
                              0 &&
                            selectedIds.length ===
                              filteredFiles.length
                          }
                          onChange={
                            toggleSelectAll
                          }
                          className="h-4 w-4 accent-blue-600"
                        />

                      </th>

                      <th className="px-3 py-4">
                        Name
                      </th>

                      <th className="px-3 py-4">
                        Type
                      </th>

                      <th className="px-3 py-4">
                        Size
                      </th>

                      <th className="px-3 py-4">
                        Uploaded On
                      </th>

                      <th className="px-5 py-4 text-right">
                        Actions
                      </th>

                    </tr>

                  </thead>

                  <tbody>

                    {loading ? (
                      <LoadingRows />
                    ) : filteredFiles.length ===
                      0 ? (

                      <tr>

                        <td
                          colSpan={6}
                          className="px-5 py-20 text-center"
                        >

                          <div className="mx-auto max-w-sm">

                            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-2xl">
                              📁
                            </div>

                            <h4 className="font-semibold">
                              No files found
                            </h4>

                            <p className="mt-1 text-sm text-slate-500">
                              Upload your evidence files to see them here.
                            </p>

                          </div>

                        </td>

                      </tr>

                    ) : (

                      filteredFiles.map(
                        (file) => {
                          const icon =
                            getFileIcon(
                              file.filename
                            );

                          return (
                            <tr
                              key={`${file.chat_id}-${file.document_id}-${file.id}`}
                              className="group border-b border-slate-100 transition hover:bg-blue-50/40"
                            >

                              {/* CHECKBOX */}

                              <td className="px-5 py-4">

                                <input
                                  type="checkbox"
                                  checked={selectedIds.includes(
                                    file.id
                                  )}
                                  onChange={() =>
                                    toggleSelect(
                                      file.id
                                    )
                                  }
                                  className="h-4 w-4 accent-blue-600"
                                />

                              </td>

                              {/* NAME */}

                              <td className="px-3 py-4">

                                <button
                                  type="button"
                                  onClick={() =>
                                    openFile(
                                      file
                                    )
                                  }
                                  className="flex max-w-[430px] items-center gap-3 text-left"
                                >

                                  <div
                                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border text-[9px] font-bold ${icon.className}`}
                                  >
                                    {
                                      icon.symbol
                                    }
                                  </div>

                                  <div className="min-w-0">

                                    <p className="truncate text-sm font-semibold text-slate-800 group-hover:text-blue-700">
                                      {
                                        file.filename
                                      }
                                    </p>

                                    <p className="mt-0.5 text-xs text-slate-400">
                                      Document ID:{" "}
                                      {
                                        file.document_id
                                      }
                                    </p>

                                  </div>

                                </button>

                              </td>

                              {/* TYPE */}

                              <td className="px-3 py-4">

                                <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-semibold text-slate-600">
                                  {getFileType(
                                    file.filename,
                                    file.content_type
                                  )}
                                </span>

                              </td>

                              {/* SIZE */}

                              <td className="px-3 py-4 text-sm text-slate-600">
                                {formatFileSize(
                                  file.size
                                )}
                              </td>

                              {/* DATE */}

                              <td className="px-3 py-4 text-sm text-slate-600">
                                {formatDate(
                                  file.created_at
                                )}
                              </td>

                              {/* ACTIONS */}

                              <td className="px-5 py-4">

                                <div className="flex items-center justify-end gap-1">

                                  <button
                                    type="button"
                                    onClick={() =>
                                      viewFile(
                                        file
                                      )
                                    }
                                    title="Open file"
                                    className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-blue-100 hover:text-blue-700"
                                  >
                                    👁
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      downloadFile(
                                        file
                                      )
                                    }
                                    title="Download file"
                                    className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-emerald-100 hover:text-emerald-700"
                                  >
                                    ↓
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      deleteFile(
                                        file
                                      )
                                    }
                                    title="Delete file"
                                    className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-red-100 hover:text-red-600"
                                  >
                                    🗑
                                  </button>

                                </div>

                              </td>

                            </tr>
                          );
                        }
                      )

                    )}

                  </tbody>

                </table>

              </div>

              {/* FOOTER */}

              {!loading &&
                filteredFiles.length >
                  0 && (
                  <div className="flex flex-col gap-2 border-t border-slate-200 bg-slate-50 px-5 py-4 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">

                    <span>
                      Showing{" "}
                      {
                        filteredFiles.length
                      }{" "}
                      of{" "}
                      {files.length}{" "}
                      files
                    </span>

                    {selectedIds.length >
                      0 && (
                      <span className="font-semibold text-blue-600">
                        {
                          selectedIds.length
                        }{" "}
                        selected
                      </span>
                    )}

                  </div>
                )}

            </div>

          </div>

        </main>

        {/* FILE PREVIEW MODAL */}
        {previewFile && (
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
            onClick={closePreview}
          >
            <div
              className="flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-4">
                <div className="min-w-0">
                  <h3 className="truncate text-base font-bold text-slate-900">
                    {previewFile.filename}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {getFileType(
                      previewFile.filename,
                      previewFile.content_type
                    )} · Document ID: {previewFile.document_id}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closePreview}
                  className="ml-4 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                  title="Close preview"
                >
                  ×
                </button>
              </div>

              <div className="min-h-0 flex-1 overflow-auto bg-slate-100 p-4">
                {previewLoading && (
                  <div className="flex h-full items-center justify-center">
                    <div className="rounded-xl bg-white px-5 py-4 text-sm font-medium text-slate-600 shadow-sm">
                      Loading preview...
                    </div>
                  </div>
                )}

                {!previewLoading && previewError && (
                  <div className="flex h-full items-center justify-center">
                    <div className="max-w-md rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
                      {previewError}
                    </div>
                  </div>
                )}

                {!previewLoading && !previewError && previewUrl && (
                  <>
                    {(() => {
                      const type = getExtension(previewFile.filename);
                      const contentType =
                        previewFile.content_type || "";

                      const isImage =
                        ["PNG", "JPG", "JPEG", "GIF", "WEBP"].includes(type) ||
                        contentType.startsWith("image/");

                      const isPdf =
                        type === "PDF" ||
                        contentType.includes("pdf");

                      const isText =
                        type === "TXT" ||
                        type === "CSV" ||
                        contentType.startsWith("text/");

                      if (isImage) {
                        return (
                          <div className="flex min-h-full items-center justify-center">
                            <img
                              src={previewUrl}
                              alt={previewFile.filename}
                              className="max-h-[80vh] max-w-full rounded-xl bg-white object-contain shadow-lg"
                            />
                          </div>
                        );
                      }

                      if (isPdf || isText) {
                        return (
                          <iframe
                            src={previewUrl}
                            title={`Preview of ${previewFile.filename}`}
                            className="h-full min-h-[75vh] w-full rounded-xl border border-slate-200 bg-white shadow-sm"
                          />
                        );
                      }

                      return (
                        <div className="flex h-full items-center justify-center">
                          <div className="max-w-lg rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
                            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-2xl">
                              📄
                            </div>
                            <h4 className="font-semibold text-slate-900">
                              Preview is not supported for this format
                            </h4>
                            <p className="mt-2 text-sm text-slate-500">
                              The file is stored correctly. Browser preview for this Word/Excel format needs a document renderer on the backend.
                            </p>
                          </div>
                        </div>
                      );
                    })()}
                  </>
                )}
              </div>
            </div>
          </div>
        )}

      </>
  );
}