
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

type LoginResponse = {
  access_token?: string;
  token_type?: string;
  role?: string;
  user_id?: number;
  email?: string;
  full_name?: string;
  detail?: string;
};

type UserRole = "admin" | "manager" | "employee";

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

// Normalize database roles into frontend roles.
function normalizeRole(value: string | null | undefined): UserRole | null {
  if (!value) return null;

  const role = value.toLowerCase().trim();

  if (role === "admin") return "admin";

  if (
    role === "manager" ||
    role === "manager1" ||
    role === "manager2"
  ) {
    return "manager";
  }

  if (role === "employee" || role === "user") {
    return "employee";
  }

  return null;
}

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");

    if (!email.trim() || !password) {
      setError("Please enter your email and password.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${API_BASE}/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
        }),
      });

      const data: LoginResponse = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data.detail || "Login failed. Please check your credentials."
        );
      }

      if (!data.access_token) {
        throw new Error("Authentication token was not received.");
      }

      // Read the original database role.
      const rawRole = String(data.role || "").toLowerCase().trim();

      // Convert manager2 into frontend manager role.
      const normalizedRole = normalizeRole(rawRole);

      if (!normalizedRole) {
        throw new Error(
          `Unsupported user role: ${rawRole || "unknown"}`
        );
      }

      // Role-based dashboard destination.
      const destination =
        normalizedRole === "admin"
          ? "/admin/dashboard"
          : normalizedRole === "manager"
            ? "/manager/dashboard"
            : "/user/dashboard";

      // Clear previous authentication data.
      localStorage.removeItem("token");
      localStorage.removeItem("role");
      localStorage.removeItem("user_id");
      localStorage.removeItem("email");
      localStorage.removeItem("full_name");

      // Save current authentication data.
      localStorage.setItem("token", data.access_token);
      localStorage.setItem("role", normalizedRole);

      if (data.user_id !== undefined && data.user_id !== null) {
        localStorage.setItem("user_id", String(data.user_id));
      }

      localStorage.setItem(
        "email",
        (data.email || email.trim()).toLowerCase()
      );

      if (data.full_name) {
        localStorage.setItem("full_name", data.full_name);
      }

      console.log("LOGIN SUCCESS");
      console.log("DATABASE ROLE:", rawRole);
      console.log("FRONTEND ROLE:", normalizedRole);
      console.log("REDIRECTING TO:", destination);

      router.replace(destination);
    } catch (err) {
      console.error("LOGIN ERROR:", err);

      setError(
        err instanceof TypeError
          ? "Cannot connect to backend. Please check your server."
          : err instanceof Error
            ? err.message
            : "An unexpected error occurred."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-r from-sky-100 to-indigo-100 p-6">
      <div className="bg-white w-full max-w-2xl rounded-[40px] shadow-2xl p-8 md:p-10">
        {/* Logo */}
        <div className="flex justify-center mb-5">
          <div className="w-20 h-20 rounded-full bg-gradient-to-r from-blue-600 to-purple-600 flex items-center justify-center text-white text-2xl font-bold">
            MDAS
          </div>
        </div>

        {/* Heading */}
        <h1 className="text-center text-4xl md:text-5xl font-extrabold text-indigo-600 leading-tight">
          Multiple Documents Analysis System With NLP And Gen AI
        </h1>

        <p className="text-center text-slate-500 text-lg mt-5 mb-8">
          Document Intelligence System
        </p>

        {/* Login Form */}
        <form onSubmit={handleLogin}>
          {/* Email */}
          <label
            htmlFor="email"
            className="block mb-2 font-medium text-slate-700"
          >
            Email Address
          </label>

          <input
            id="email"
            type="email"
            autoComplete="username"
            placeholder="Enter Email Address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={loading}
            required
            className="w-full p-4 mb-6 border border-slate-300 rounded-2xl text-lg text-slate-700 outline-none focus:ring-2 focus:ring-blue-500"
          />

          {/* Password */}
          <label
            htmlFor="password"
            className="block mb-2 font-medium text-slate-700"
          >
            Password
          </label>

          <div className="relative mb-3">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Enter Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={loading}
              required
              className="w-full p-4 pr-24 border border-slate-300 rounded-2xl text-lg text-slate-700 outline-none focus:ring-2 focus:ring-blue-500"
            />

            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-4 top-1/2 -translate-y-1/2 text-blue-600 font-medium"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>

          {/* Forgot Password */}
          <div className="flex justify-end mb-6">
            <Link
              href="/forgot-password"
              className="text-blue-600 hover:text-indigo-700 text-sm font-medium"
            >
              Forgot Password?
            </Link>
          </div>

          {/* Error Message */}
          {error && (
            <div
              role="alert"
              className="mb-6 p-4 rounded-2xl bg-red-50 border border-red-200 text-red-600"
            >
              {error}
            </div>
          )}

          {/* Login Button */}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-4 rounded-2xl text-white text-xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 hover:opacity-90 transition disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {loading ? "Logging in..." : "Login"}
          </button>
        </form>

        {/* Sign Up */}
        <div className="text-center mt-8">
          <p className="text-slate-500">
            Don&apos;t have an account?{" "}
            <Link
              href="/signup"
              className="text-blue-600 font-bold hover:text-indigo-700"
            >
              Sign Up
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
