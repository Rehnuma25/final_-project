"use client";

import { useCallback, useEffect, useState } from "react";

type UserRole = "admin" | "manager" | "manager2" | "employee";

type ManagedUser = {

  id: number;

  full_name: string;

  email: string;

  role: UserRole;

  requested_role: string;

  approval_status: string;

  is_active: boolean;

};

type RegistrationRequest = {

  id: number;

  full_name: string;

  email: string;

  requested_role: string;

  approval_status: string;

  created_at: string | null;

};

const API_BASE = (

  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"

).replace(/\/+$/, "");

function roleLabel(role: string) {

  const labels: Record<string, string> = {

    admin: "Admin",

    manager: "User1",

    manager2: "Manager 2",

    employee: "Employee",

  };

  return labels[role] || role;

}

function displayUserName(user: ManagedUser) {
  // The database still has the old full_name "Manager 1" for this account.
  // Show the updated display name without changing backend data.
  if (
    user.email?.trim().toLowerCase() === "user1@gmail.com" ||
    user.full_name?.trim().toLowerCase() === "manager 1"
  ) {
    return "User 1";
  }

  if (user.full_name?.trim()) return user.full_name;

  if (user.role === "manager") return "User 1";
  if (user.role === "manager2") return "Manager 2";

  return user.email || `User ${user.id}`;
}

export default function SettingsPage() {

  const [users, setUsers] = useState<ManagedUser[]>([]);

  const [requests, setRequests] = useState<RegistrationRequest[]>([]);

  const [loading, setLoading] = useState(true);

  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");

  const [message, setMessage] = useState("");

  const [editingUser, setEditingUser] =

    useState<ManagedUser | null>(null);

  const [selectedRole, setSelectedRole] =

    useState<UserRole>("manager");

  const getToken = () =>

    localStorage.getItem("token") ||

    localStorage.getItem("access_token");

  const apiRequest = async (

    endpoint: string,

    options: RequestInit = {}

  ) => {

    const token = getToken();

    if (!token) {

      throw new Error("Login session not found. Please login again.");

    }

    const response = await fetch(`${API_BASE}${endpoint}`, {

      ...options,

      headers: {

        Accept: "application/json",

        ...(options.body ? { "Content-Type": "application/json" } : {}),

        Authorization: `Bearer ${token}`,

        ...options.headers,

      },

      cache: "no-store",

    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {

      throw new Error(

        data.detail || `Request failed with HTTP ${response.status}`

      );

    }

    return data;

  };

  const loadSettingsData = useCallback(async () => {

    setLoading(true);

    setError("");

    try {

      const [userData, requestData] = await Promise.all([

        apiRequest("/admin/users"),

        apiRequest("/admin/registrations/pending"),

      ]);

      setUsers(userData.users || []);

      setRequests(requestData.requests || []);

    } catch (err) {

      setError(

        err instanceof Error

          ? err.message

          : "Could not load user management data."

      );

    } finally {

      setLoading(false);

    }

  }, []);

  useEffect(() => {

    void loadSettingsData();

  }, [loadSettingsData]);

  // ----------------------------------------------------------

  // OPEN ROLE EDITOR

  // ----------------------------------------------------------

  function openRoleEditor(user: ManagedUser) {

    setEditingUser(user);

    setSelectedRole(user.role);

    setMessage("");

    setError("");

  }

  // ----------------------------------------------------------

  // UPDATE ROLE

  // ----------------------------------------------------------

  async function saveRole() {

    if (!editingUser) return;

    setSaving(true);

    setError("");

    setMessage("");

    try {

      await apiRequest(

        `/admin/users/${editingUser.id}/role`,

        {

          method: "PATCH",

          body: JSON.stringify({

            role: selectedRole,

          }),

        }

      );

      setMessage(

        `${editingUser.email} role updated successfully.`

      );

      setEditingUser(null);

      await loadSettingsData();

    } catch (err) {

      setError(

        err instanceof Error ? err.message : "Role update failed."

      );

    } finally {

      setSaving(false);

    }

  }

  // ----------------------------------------------------------

  // APPROVE REGISTRATION

  // ----------------------------------------------------------

  async function approveUser(userId: number) {

    if (!window.confirm("Approve this registration request?")) {

      return;

    }

    setSaving(true);

    setError("");

    setMessage("");

    try {

      await apiRequest(

        `/admin/registrations/${userId}/approve`,

        {

          method: "POST",

        }

      );

      setMessage("Registration approved successfully.");

      await loadSettingsData();

    } catch (err) {

      setError(

        err instanceof Error ? err.message : "Approval failed."

      );

    } finally {

      setSaving(false);

    }

  }

  // ----------------------------------------------------------

  // REJECT REGISTRATION

  // ----------------------------------------------------------

  async function rejectUser(userId: number) {

    if (!window.confirm("Reject this registration request?")) {

      return;

    }

    setSaving(true);

    setError("");

    setMessage("");

    try {

      await apiRequest(

        `/admin/registrations/${userId}/reject`,

        {

          method: "POST",

        }

      );

      setMessage("Registration rejected.");

      await loadSettingsData();

    } catch (err) {

      setError(

        err instanceof Error ? err.message : "Rejection failed."

      );

    } finally {

      setSaving(false);

    }

  }

  // ----------------------------------------------------------

  // LOADING

  // ----------------------------------------------------------

  if (loading) {

    return (

      <main className="flex min-h-screen items-center justify-center bg-slate-50">

        <p className="text-sm text-slate-500">

          Loading user management...

        </p>

      </main>

    );

  }

  // ----------------------------------------------------------

  // PAGE

  // ----------------------------------------------------------

  return (

    <main className="min-h-screen bg-slate-50 p-4 text-slate-900 sm:p-7">

      <div className="mx-auto max-w-7xl space-y-7">

        {/* PAGE HEADER */}

        <header>

          <h1 className="text-3xl font-bold">

            Admin Settings

          </h1>

          <p className="mt-2 text-sm text-slate-500">

            Manage user accounts, roles and registration approvals.

          </p>

        </header>

        {/* MESSAGES */}

        {error && (

          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">

            {error}

          </div>

        )}

        {message && (

          <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700">

            {message}

          </div>

        )}

        {/* USER MANAGEMENT */}

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">

          <div className="border-b border-slate-100 p-5">

            <h2 className="text-lg font-bold">

              User & Role Management

            </h2>

            <p className="mt-1 text-sm text-slate-500">

              View and update manager account roles.

            </p>

          </div>

          <div className="overflow-x-auto">

            <table className="w-full min-w-[750px] text-left text-sm">

              <thead className="bg-slate-50 text-slate-600">

                <tr>

                  <th className="px-5 py-4 font-semibold">Name</th>

                  <th className="px-5 py-4 font-semibold">Gmail</th>

                  <th className="px-5 py-4 font-semibold">Current Role</th>

                  <th className="px-5 py-4 font-semibold">Updated Role</th>

                  <th className="px-5 py-4 font-semibold">Action</th>

                </tr>

              </thead>

              <tbody className="divide-y divide-slate-100">

                {users

                  .filter((user) => user.approval_status === "APPROVED")

                  .map((user) => (

                    <tr key={user.id} className="hover:bg-slate-50">

                      <td className="px-5 py-4 font-medium">

                        {displayUserName(user)}

                      </td>

                      <td className="px-5 py-4 text-slate-600">

                        {user.email}

                      </td>

                      <td className="px-5 py-4">

                        {roleLabel(user.role)}

                      </td>

                      <td className="px-5 py-4">

                        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">

                          {roleLabel(user.role)}

                        </span>

                      </td>

                      <td className="px-5 py-4">

                        <button

                          type="button"

                          onClick={() => openRoleEditor(user)}

                          className="font-semibold text-blue-600 hover:text-blue-800"

                        >

                          Edit

                        </button>

                      </td>

                    </tr>

                  ))}

                {users.filter(

                  (user) => user.approval_status === "APPROVED"

                ).length === 0 && (

                  <tr>

                    <td

                      colSpan={5}

                      className="px-5 py-8 text-center text-slate-500"

                    >

                      No approved users found.

                    </td>

                  </tr>

                )}

              </tbody>

            </table>

          </div>

        </section>

        {/* REGISTRATION REQUESTS */}

        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">

          <div className="flex items-center justify-between border-b border-slate-100 p-5">

            <div>

              <h2 className="text-lg font-bold">

                Registration Requests

              </h2>

              <p className="mt-1 text-sm text-slate-500">

                Review new user registration requests.

              </p>

            </div>

            <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-bold text-orange-700">

              {requests.length} Pending

            </span>

          </div>

          <div className="divide-y divide-slate-100">

            {requests.map((request) => (

              <div

                key={request.id}

                className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between"

              >

                <div className="min-w-0">

                  <h3 className="font-bold text-slate-900">

                    {request.full_name || "New User"}

                  </h3>

                  <p className="mt-1 break-all text-sm text-slate-500">

                    {request.email}

                  </p>

                  <p className="mt-3 text-sm text-slate-700">

                    Requested Role:{" "}

                    <span className="font-semibold">

                      {roleLabel(request.requested_role)}

                    </span>

                  </p>

                  {request.created_at && (

                    <p className="mt-1 text-xs text-slate-400">

                      Registered:{" "}

                      {new Date(request.created_at).toLocaleString()}

                    </p>

                  )}

                </div>

                <div className="flex flex-wrap items-center gap-3">

                  <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-bold text-orange-700">

                    Pending

                  </span>

                  <button

                    type="button"

                    disabled={saving}

                    onClick={() => approveUser(request.id)}

                    className="rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"

                  >

                    Approve

                  </button>

                  <button

                    type="button"

                    disabled={saving}

                    onClick={() => rejectUser(request.id)}

                    className="rounded-lg border border-red-200 px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"

                  >

                    Reject

                  </button>

                </div>

              </div>

            ))}

            {requests.length === 0 && (

              <div className="p-8 text-center text-sm text-slate-500">

                No pending registration requests.

              </div>

            )}

          </div>

        </section>

        {/* ROLE EDIT MODAL */}

        {editingUser && (

          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">

            <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">

              <h2 className="text-xl font-bold">

                Update User Role

              </h2>

              <p className="mt-2 text-sm text-slate-500">

                {editingUser.email}

              </p>

              <label

                htmlFor="updated-role"

                className="mt-6 block text-sm font-semibold"

              >

                Updated Role

              </label>

              <select

                id="updated-role"

                value={selectedRole}

                onChange={(event) =>

                  setSelectedRole(event.target.value as UserRole)

                }

                className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm"

              >

                <option value="manager">Manager</option>

                <option value="manager2">Manager 2</option>

                <option value="employee">Employee</option>

              </select>

              <div className="mt-6 flex justify-end gap-3">

                <button

                  type="button"

                  disabled={saving}

                  onClick={() => setEditingUser(null)}

                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm"

                >

                  Cancel

                </button>

                <button

                  type="button"

                  disabled={saving}

                  onClick={saveRole}

                  className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
                  {saving ? "Saving..." : "Save Changes"}

                </button>

              </div>

            </div>

          </div>

        )}

      </div>

    </main>

  );

}
