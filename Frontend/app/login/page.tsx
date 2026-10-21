"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async () => {
    setError("");

    if (!email.trim() || !password.trim()) {
      setError("Please enter email and password.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        "http://127.0.0.1:8000/auth/login",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: email.trim(),
            password: password,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Login failed. Please check your credentials."
        );
      }

      // Save real JWT token
      localStorage.setItem("token", data.access_token);

      // Save user information
      localStorage.setItem("user_id", String(data.user_id));
      localStorage.setItem("role", data.role);

      // Go to dashboard
      router.push("/dashboard");

    } catch (error) {
    console.error("Login error:", error);
    alert("Unable to connect to backend.");
  }
} ;

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-r from-sky-100 to-indigo-100 p-6">
      <div className="bg-white w-full max-w-2xl rounded-[40px] shadow-2xl p-10">

        <div className="flex justify-center mb-4">
          <div className="w-20 h-25 rounded-full bg-gradient-to-r from-blue-600 to-purple-600 flex items-center justify-center text-white text-3xl font-bold">
            DIs
          </div>
        </div>

        <h1 className="text-center text-6xl font-extrabold text-indigo-600 leading-tight">
          Document
          <br />
          Intelligence
          <br />
          System
        </h1>

        <p className="text-center text-slate-500 text-2xl mt-6 mb-10">
          Corporate Document Intelligence System
        </p>

        {/* EMAIL */}
        <input
          type="email"
          placeholder="Enter Email Address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full p-5 mb-6 border border-slate-300 rounded-3xl text-xl text-slate-700 outline-none focus:ring-2 focus:ring-blue-500"
        />

        {/* PASSWORD */}
        <input
          type="password"
          placeholder="Enter Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full p-5 mb-6 border border-slate-300 rounded-3xl text-xl text-slate-700 outline-none focus:ring-2 focus:ring-blue-500"
        />

        <div className="flex justify-between items-center mb-8">
          <label className="flex items-center gap-3 text-slate-700">
            <input type="checkbox" />
            Remember Me
          </label>

          <button
            type="button"
            className="text-blue-600 font-medium"
          >
            Forgot Password?
          </button>
        </div>

        {/* ERROR MESSAGE */}
        {error && (
          <div className="mb-6 p-4 rounded-2xl bg-red-50 border border-red-200 text-red-600 text-lg">
            {error}
          </div>
        )}

        {/* LOGIN BUTTON */}
        <button
          type="button"
          onClick={handleLogin}
          disabled={loading}
          className="w-full py-5 rounded-3xl text-white text-3xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 hover:scale-[1.02] transition disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {loading ? "Logging in..." : "Login"}
        </button>

        <div className="text-center mt-10 text-slate-700 text-xl">
          Don't have an account?
          <span className="text-blue-600 font-bold ml-2 cursor-pointer">
            Sign Up
          </span>
        </div>

      </div>
    </div>
  );
}