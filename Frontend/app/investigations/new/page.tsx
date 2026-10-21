
"use client";

import { ChangeEvent, FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");

type CreatedInvestigation = {
  id: number;
  title: string;
};

export default function NewInvestigationPage() {
  const router = useRouter();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    setFiles(Array.from(event.target.files || []));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!title.trim()) {
      setError("Please enter an investigation title.");
      return;
    }

    setSaving(true);

    try {
      const token = localStorage.getItem("token");

      const createResponse = await fetch(`${API_BASE}/investigations`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          title: title.trim(),
        }),
      });

      if (!createResponse.ok) {
        const body = await createResponse.text();
        throw new Error(
          `Could not create investigation (${createResponse.status}): ${body}`
        );
      }

      const created =
        (await createResponse.json()) as CreatedInvestigation;

      if (!created.id) {
        throw new Error("The backend did not return an investigation ID.");
      }

      // Upload selected documents through the existing backend pipeline.
      if (files.length > 0) {
        const formData = new FormData();

        files.forEach((file) => {
          formData.append("files", file);
        });

        const uploadResponse = await fetch(
          `${API_BASE}/investigations/${created.id}/documents`,
          {
            method: "POST",
            headers: token
              ? { Authorization: `Bearer ${token}` }
              : undefined,
            body: formData,
          }
        );

        if (!uploadResponse.ok) {
          const body = await uploadResponse.text();
          throw new Error(
            `Investigation ${created.id} was created, but document upload failed (${uploadResponse.status}): ${body}`
          );
        }
      }

      // These values are not currently persisted by the backend model.
      // They are intentionally not presented as saved database fields.
      void description;
      void notes;

      router.push(`/investigations/${created.id}`);
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-5 py-8 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <button
          type="button"
          onClick={() => router.push("/investigations")}
          className="mb-5 text-sm font-medium text-slate-500 hover:text-blue-600"
        >
          ← Back to Investigations
        </button>

        <h1 className="text-3xl font-bold text-slate-900">
          New Investigation
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Create a case and upload its supporting documents.
        </p>

        <form
          onSubmit={handleSubmit}
          className="mt-7 space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:p-8"
        >
          <section>
            <h2 className="text-lg font-semibold text-slate-900">
              Investigation Information
            </h2>

            <label
              htmlFor="title"
              className="mb-2 mt-5 block text-sm font-semibold text-slate-700"
            >
              Investigation Title *
            </label>
            <input
              id="title"
              required
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="e.g. Unusual Wire Transfer Activity"
              className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />

            <p className="mt-2 text-xs text-slate-500">
              The database generates the numeric ID automatically.
            </p>

            <label
              htmlFor="description"
              className="mb-2 mt-5 block text-sm font-semibold text-slate-700"
            >
              Description
            </label>
            <textarea
              id="description"
              rows={3}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Describe the investigation..."
              className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </section>

          <section className="border-t border-slate-100 pt-6">
            <h2 className="text-lg font-semibold text-slate-900">
              Investigation Documents
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Supported formats include PDF, DOCX, XLSX, CSV,jpeg, jpg, TXT and images.
            </p>

            <label
              htmlFor="documents"
              className="mt-5 flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-8 text-center hover:border-blue-400"
            >
              <span className="text-3xl text-blue-600">＋</span>
              <span className="mt-2 text-sm font-semibold text-slate-700">
                Select files to upload
              </span>
              <span className="mt-1 text-xs text-slate-500">
                You can select multiple files.
              </span>
              <input
                id="documents"
                type="file"
                multiple
                accept=".pdf,.docx,.txt,.csv,.xlsx,.xls,.jpg,.jpeg,.png,.gif,.zip"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            {files.length > 0 && (
              <div className="mt-4 space-y-2">
                {files.map((file, index) => (
                  <div
                    key={`${file.name}-${index}`}
                    className="flex items-center justify-between gap-4 rounded-lg bg-slate-50 px-4 py-3 text-sm"
                  >
                    <span className="break-all text-slate-700">
                      {file.name}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setFiles((current) =>
                          current.filter((_, i) => i !== index)
                        )
                      }
                      className="shrink-0 text-red-600 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="border-t border-slate-100 pt-6">
            <label
              htmlFor="notes"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              Additional Notes
            </label>
            <textarea
              id="notes"
              rows={3}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Additional investigation notes..."
              className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
            <p className="mt-2 text-xs text-amber-700">
              Description and notes are not persisted until the backend model
              and database schema support them.
            </p>
          </section>

          {error && (
            <div className="whitespace-pre-wrap rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-6 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={saving}
              onClick={() => router.push("/investigations")}
              className="rounded-xl border border-slate-200 px-6 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-blue-600 px-7 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Creating and uploading..." : "Create Investigation"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
