
"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import {
  UserRound,
  ShieldCheck,
  Mail,
  BriefcaseBusiness,
  Save,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Pencil,
  Settings2,
} from "lucide-react";

type Profile = {
  fullName: string;
  email: string;
  role: "Manager" | "Admin";
};

const DEFAULT_PROFILE: Profile = {
  fullName: "",
  email: "",
  role: "Manager",
};

const STORAGE_KEY = "ai-security-settings-profile";

function SettingsCard({
  title,
  description,
  icon,
  children,
}: {
  title: string;
  description: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-6 flex items-start gap-3">
        <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
          {icon}
        </div>
        <div>
          <h2 className="text-lg font-bold text-slate-900">{title}</h2>
          <p className="mt-1 text-sm text-slate-500">{description}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

export default function SettingsPage() {
  const [profile, setProfile] = useState<Profile>(DEFAULT_PROFILE);
  const [savedProfile, setSavedProfile] = useState<Profile>(DEFAULT_PROFILE);
  const [editingName, setEditingName] = useState(false);
  const [editingEmail, setEditingEmail] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error">("success");

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);

      if (stored) {
        const parsed = JSON.parse(stored);

        const restored: Profile = {
          fullName: String(parsed.fullName ?? ""),
          email: String(parsed.email ?? ""),
          role: parsed.role === "Admin" ? "Admin" : "Manager",
        };

        setProfile(restored);
        setSavedProfile(restored);
      }
    } catch {
      setMessage("Could not read the saved browser profile.");
      setMessageType("error");
    } finally {
      setLoaded(true);
    }
  }, []);

  function updateProfile<K extends keyof Profile>(
    key: K,
    value: Profile[K]
  ) {
    setProfile((current) => ({ ...current, [key]: value }));
    setMessage("");
  }

  function saveSettings() {
    const fullName = profile.fullName.trim();
    const email = profile.email.trim();

    if (!fullName) {
      setMessage("Please enter your full name.");
      setMessageType("error");
      setEditingName(true);
      return;
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setMessage("Please enter a valid email address.");
      setMessageType("error");
      setEditingEmail(true);
      return;
    }

    const cleaned: Profile = {
      fullName,
      email,
      role: profile.role,
    };

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
      setProfile(cleaned);
      setSavedProfile(cleaned);
      setEditingName(false);
      setEditingEmail(false);
      setMessage("Settings saved in this browser.");
      setMessageType("success");
    } catch {
      setMessage("Could not save settings in this browser.");
      setMessageType("error");
    }
  }

  function resetChanges() {
    setProfile(savedProfile);
    setEditingName(false);
    setEditingEmail(false);
    setMessage("");
  }

  if (!loaded) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50">
        <p className="text-sm text-slate-500">Loading settings...</p>
      </main>
    );
  }

  const initials = profile.fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");

  return (
    <main className="min-h-screen w-full overflow-x-hidden bg-gradient-to-br from-sky-50 via-cyan-50 to-blue-100 p-4 text-slate-900 sm:p-7">
      <div className="mx-auto w-full max-w-5xl">
        {/* Page heading */}
        <header className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-blue-700">
              <Settings2 size={17} />
              Account configuration
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
              Settings
            </h1>
            <p className="mt-2 text-sm text-slate-600 sm:text-base">
              Manage your profile and account preferences.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start rounded-xl border border-white bg-white/80 px-4 py-3 shadow-sm">
            <ShieldCheck className="text-emerald-600" size={21} />
            <div>
              <p className="text-sm font-bold">Profile settings</p>
              <p className="text-xs text-slate-500">Personal information</p>
            </div>
          </div>
        </header>

        {/* Profile overview */}
        <section className="mb-6 overflow-hidden rounded-2xl border border-white bg-white shadow-sm">
          <div className="h-2 bg-gradient-to-r from-blue-600 via-cyan-500 to-emerald-400" />

          <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-7">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-blue-100 text-2xl font-extrabold text-blue-700 ring-4 ring-blue-50">
              {initials || <UserRound size={30} />}
            </div>

            <div className="min-w-0 flex-1">
              <h2 className="break-words text-xl font-extrabold">
                {profile.fullName || "Your full name"}
              </h2>
              <p className="mt-1 break-all text-sm text-slate-500">
                {profile.email || "Add your email address"}
              </p>
              <span className="mt-3 inline-flex rounded-full bg-blue-50 px-3 py-1 text-xs font-bold text-blue-700">
                {profile.role}
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setEditingName(true);
                document.getElementById("full-name")?.focus();
              }}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50"
            >
              <Pencil size={15} />
              Edit profile
            </button>
          </div>
        </section>

        <div className="grid grid-cols-1 gap-6">
          {/* Profile information */}
          <SettingsCard
            title="Personal Information"
            description="Click a field to edit your information."
            icon={<UserRound size={22} />}
          >
            <div className="space-y-5">
              {/* Full name */}
              <div>
                <label
                  htmlFor="full-name"
                  className="mb-2 block text-sm font-semibold text-slate-700"
                >
                  Full Name
                </label>

                <div className="flex min-w-0 items-center gap-2">
                  <div className="relative min-w-0 flex-1">
                    <UserRound
                      size={18}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      id="full-name"
                      type="text"
                      autoComplete="name"
                      maxLength={120}
                      placeholder="Enter your full name"
                      readOnly={!editingName}
                      value={profile.fullName}
                      onClick={() => setEditingName(true)}
                      onChange={(event) =>
                        updateProfile("fullName", event.target.value)
                      }
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          setEditingName(false);
                        }
                      }}
                      className={`w-full rounded-xl border py-3 pl-10 pr-3 text-sm outline-none transition ${
                        editingName
                          ? "border-blue-400 bg-white ring-4 ring-blue-50"
                          : "cursor-text border-slate-200 bg-slate-50 hover:border-blue-300"
                      }`}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setEditingName((value) => !value);
                      setMessage("");
                    }}
                    aria-label="Edit full name"
                    className="rounded-xl border border-slate-200 p-3 text-slate-600 hover:bg-slate-50"
                  >
                    <Pencil size={17} />
                  </button>
                </div>

                <p className="mt-2 text-xs text-slate-500">
                  Click the name field or pencil icon to type your full name.
                </p>
              </div>

              {/* Email */}
              <div>
                <label
                  htmlFor="email"
                  className="mb-2 block text-sm font-semibold text-slate-700"
                >
                  Email Address
                </label>

                <div className="flex min-w-0 items-center gap-2">
                  <div className="relative min-w-0 flex-1">
                    <Mail
                      size={18}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      id="email"
                      type="email"
                      autoComplete="email"
                      maxLength={254}
                      placeholder="Enter your email"
                      readOnly={!editingEmail}
                      value={profile.email}
                      onClick={() => setEditingEmail(true)}
                      onChange={(event) =>
                        updateProfile("email", event.target.value)
                      }
                      className={`w-full rounded-xl border py-3 pl-10 pr-3 text-sm outline-none transition ${
                        editingEmail
                          ? "border-blue-400 bg-white ring-4 ring-blue-50"
                          : "cursor-text border-slate-200 bg-slate-50 hover:border-blue-300"
                      }`}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setEditingEmail((value) => !value);
                      setMessage("");
                    }}
                    aria-label="Edit email"
                    className="rounded-xl border border-slate-200 p-3 text-slate-600 hover:bg-slate-50"
                  >
                    <Pencil size={17} />
                  </button>
                </div>
              </div>
            </div>
          </SettingsCard>

          {/* Role selection */}
          <SettingsCard
            title="Role & Access"
            description="Choose Manager or Admin for the profile display."
            icon={<BriefcaseBusiness size={22} />}
          >
            <label
              htmlFor="role"
              className="mb-2 block text-sm font-semibold text-slate-700"
            >
              Account Role
            </label>

            <select
              id="role"
              value={profile.role}
              onChange={(event) =>
                updateProfile(
                  "role",
                  event.target.value as Profile["role"]
                )
              }
              className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-blue-400 focus:ring-4 focus:ring-blue-50"
            >
              <option value="Manager">Manager</option>
              <option value="Admin">Admin</option>
            </select>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-4">
                <div className="mb-2 flex items-center gap-2 text-blue-700">
                  <BriefcaseBusiness size={18} />
                  <h3 className="font-bold">Manager</h3>
                </div>
                <p className="text-sm leading-6 text-slate-600">
                  Intended for permitted day-to-day management and review tasks.
                </p>
              </div>

              <div className="rounded-xl border border-violet-100 bg-violet-50/70 p-4">
                <div className="mb-2 flex items-center gap-2 text-violet-700">
                  <ShieldCheck size={18} />
                  <h3 className="font-bold">Admin</h3>
                </div>
                <p className="text-sm leading-6 text-slate-600">
                  Intended for authorized administrative configuration and access management.
                </p>
              </div>
            </div>

            <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
              <AlertCircle size={17} className="mt-0.5 shrink-0" />
              <p>
                Changing this dropdown only changes the profile setting stored
                in this browser. Real Admin permissions must be granted and
                verified by the backend.
              </p>
            </div>
          </SettingsCard>

          {/* Save and reset */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            {message && (
              <div
                role="status"
                className={`mb-4 flex items-start gap-2 rounded-xl border p-3 text-sm ${
                  messageType === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-rose-200 bg-rose-50 text-rose-800"
                }`}
              >
                {messageType === "success" ? (
                  <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
                ) : (
                  <AlertCircle size={18} className="mt-0.5 shrink-0" />
                )}
                {message}
              </div>
            )}

            <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row">
              <button
                type="button"
                onClick={resetChanges}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw size={17} />
                Reset changes
              </button>

              <button
                type="button"
                onClick={saveSettings}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-700"
              >
                <Save size={17} />
                Save Changes
              </button>
            </div>
          </section>

          <p className="px-1 pb-4 text-xs leading-5 text-slate-500">
            Note: This version saves profile preferences in your current
            browser only. Connect it to your authenticated backend to sync
            changes across devices and enforce account roles securely.
          </p>
        </div>
      </div>
    </main>
  );
}
