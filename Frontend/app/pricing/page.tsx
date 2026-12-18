"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Check } from "lucide-react";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

type Plan = {
  id: string;
  name: string;
  price: number;
  days: number;
  doc_limit: number | null;
  tagline: string;
  popular?: boolean;
  features: string[];
};

const METHODS = [
  {
    id: "credit_card",
    label: "Credit Card",
    color: "bg-black",
    text: "text-white",
  },
  {
    id: "debit_card",
    label: "Debit Card",
    color: "bg-gray-900",
    text: "text-white",
  },
  {
    id: "bkash",
    label: "bKash",
    color: "bg-[#E2136E]",
    text: "text-white",
  },
  {
    id: "nagad",
    label: "Nagad",
    color: "bg-gradient-to-r from-[#FACC15] to-[#F97316]",
    text: "text-white",
  },
  {
    id: "upay",
    label: "Upay",
    color: "bg-gradient-to-r from-[#FACC15] to-[#2563EB]",
    text: "text-white",
  },
  {
    id: "rocket",
    label: "Rocket",
    color: "bg-[#7C3AED]",
    text: "text-white",
  },
];

export default function PricingPage() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [selected, setSelected] = useState<Plan | null>(null);

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");

  const [method, setMethod] = useState("");
  const [paymentOpen, setPaymentOpen] = useState(false);

  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");

  const [banner, setBanner] = useState<
    "success" | "failed" | "cancelled" | null
  >(null);

  useEffect(() => {
    const status = new URLSearchParams(
      window.location.search
    ).get("payment");

    if (
      status === "success" ||
      status === "failed" ||
      status === "cancelled"
    ) {
      setBanner(status);
    }

    fetch(`${API_BASE}/billing/plans`)
      .then((r) => {
        if (!r.ok) throw new Error("Could not load plans.");
        return r.json();
      })
      .then((d) => setPlans(d.plans || []))
      .catch(() => setError("Could not load plans."));
  }, []);

  async function pay() {
    if (!selected) return;

    if (!fullName.trim()) {
      setError("Please enter your full name.");
      return;
    }

    if (!method) {
      setError("Please select a payment method.");
      return;
    }

    setPaying(true);
    setError("");

    try {
      const token = localStorage.getItem("token");

      const res = await fetch(`${API_BASE}/billing/checkout`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token
            ? { Authorization: `Bearer ${token}` }
            : {}),
        },
        body: JSON.stringify({
          plan_id: selected.id,
          full_name: fullName,
          method,
          email: email || null,
          phone: phone || null,
        }),
      });

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        throw new Error(
          typeof data?.detail === "string"
            ? data.detail
            : "Payment could not be started."
        );
      }

      if (!data?.redirect_url) {
        throw new Error("Payment redirect URL is missing.");
      }

      window.location.href = data.redirect_url;

    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Payment failed."
      );
      setPaying(false);
    }
  }

  const selectedMethod = METHODS.find(
    (m) => m.id === method
  );

  return (
    <div className="min-h-screen bg-[#c9fbfb] p-6">

      <div className="mx-auto max-w-5xl">

        {/* PAGE HEADER */}

        <h1 className="text-center text-3xl font-bold text-slate-900">
          Choose your plan
        </h1>

        <p className="mt-2 text-center text-sm text-slate-600">
          Upgrade to keep uploading and chatting with your documents.
        </p>

        {/* PAYMENT STATUS */}

        {banner && (
          <div
            className={`mx-auto mt-5 max-w-xl rounded-xl border px-4 py-3 text-sm font-semibold ${
              banner === "success"
                ? "border-green-200 bg-green-50 text-green-700"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {banner === "success"
              ? "Payment successful. Your plan is active now."
              : banner === "cancelled"
              ? "Payment cancelled."
              : "Payment failed. Please try again."}

            {banner === "success" && (
              <a href="/chat" className="ml-3 underline">
                Back to chat
              </a>
            )}
          </div>
        )}

        {/* PRICING PLANS */}

        <div className="mt-8 grid gap-5 md:grid-cols-3">

          {plans.map((plan) => (
            <button
              key={plan.id}
              type="button"
              onClick={() => {
                setSelected(plan);
                setError("");
                setMethod("");
                setPaymentOpen(false);
              }}
              className={`relative rounded-3xl border bg-white p-6 text-left shadow-sm transition hover:shadow-lg ${
                plan.popular
                  ? "border-blue-500 ring-2 ring-blue-200"
                  : "border-slate-200"
              }`}
            >
              {plan.popular && (
                <span className="absolute right-4 top-4 rounded-full bg-blue-600 px-2.5 py-1 text-[10px] font-bold text-white">
                  Popular
                </span>
              )}

              <h2 className="text-xl font-bold text-slate-900">
                {plan.name}
              </h2>

              <p className="text-sm text-slate-500">
                {plan.tagline}
              </p>

              <p className="mt-5 text-4xl font-bold text-slate-900">
                ৳{plan.price}
                <span className="text-sm font-medium text-slate-500">
                  {" "}/ month
                </span>
              </p>

              <ul className="mt-5 space-y-2 text-sm text-slate-600">
                {plan.features.map((f) => (
                  <li key={f}>✓ {f}</li>
                ))}
              </ul>

              <div className="mt-6 rounded-xl bg-blue-600 py-2.5 text-center text-sm font-bold text-white">
                Choose {plan.name}
              </div>
            </button>
          ))}

        </div>
      </div>

      {/* CHECKOUT MODAL */}

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          onClick={() => !paying && setSelected(null)}
        >
          <div
            className="grid max-h-[92vh] w-full max-w-4xl gap-6 overflow-auto rounded-3xl bg-white p-6 shadow-2xl md:grid-cols-[1fr_320px]"
            onClick={(e) => e.stopPropagation()}
          >

            {/* BILLING INFORMATION */}

            <div>

              <h3 className="text-lg font-bold text-slate-900">
                Billing information
              </h3>

              <label className="mt-4 block text-sm font-semibold text-slate-700">
                Full name
              </label>

              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter your full name"
                className="mt-1 w-full rounded-xl bg-slate-100 px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-blue-200"
              />

              {/* COUNTRY */}

              <label className="mt-4 block text-sm font-semibold text-slate-700">
                Country or region
              </label>

              <div className="mt-1 flex w-full items-center rounded-xl border border-slate-200 bg-slate-100 px-4 py-3 text-sm font-medium text-slate-700">
                Bangladesh
              </div>

              {/* EMAIL AND PHONE */}

              <div className="mt-4 grid gap-3 sm:grid-cols-2">

                <div>
                  <label className="block text-sm font-semibold text-slate-700">
                    Email
                  </label>

                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter email (optional)"
                    className="mt-1 w-full rounded-xl bg-slate-100 px-4 py-3 text-sm outline-none"
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700">
                    Phone
                  </label>

                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="mt-1 w-full rounded-xl bg-slate-100 px-4 py-3 text-sm outline-none"
                  />
                </div>

              </div>

              {/* PAYMENT METHOD DROPDOWN */}

              <h3 className="mt-6 text-lg font-bold text-slate-900">
                Payment Method
              </h3>

              <div className="relative mt-3">

                {/* DROPDOWN BUTTON */}

                <button
                  type="button"
                  onClick={() => setPaymentOpen(!paymentOpen)}
                  className={`flex w-full items-center justify-between rounded-xl border bg-white px-4 py-3.5 text-left transition ${
                    paymentOpen
                      ? "border-blue-500 ring-2 ring-blue-100"
                      : "border-slate-200 hover:border-blue-400"
                  }`}
                >

                  <span
                    className={`text-sm font-semibold ${
                      selectedMethod
                        ? "text-slate-900"
                        : "text-slate-400"
                    }`}
                  >
                    {selectedMethod
                      ? selectedMethod.label
                      : "Select Payment Method"}
                  </span>

                  <ChevronDown
                    size={19}
                    className={`text-slate-500 transition-transform duration-200 ${
                      paymentOpen ? "rotate-180" : ""
                    }`}
                  />

                </button>

                {/* DROPDOWN OPTIONS */}

                {paymentOpen && (
                  <div className="absolute left-0 top-full z-30 mt-2 w-full overflow-hidden rounded-xl border border-slate-200 bg-white p-2 shadow-xl">

                    {METHODS.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setMethod(m.id);
                          setPaymentOpen(false);
                          setError("");
                        }}
                        className={`mb-1 flex w-full items-center justify-between rounded-lg px-4 py-3 text-left transition last:mb-0 ${
                          method === m.id
                            ? "bg-slate-100"
                            : "hover:bg-slate-50"
                        }`}
                      >

                        <span className="flex items-center gap-3">

                          <span
                            className={`h-3 w-3 rounded-full ${m.color}`}
                          />

                          <span className="text-sm font-semibold text-slate-700">
                            {m.label}
                          </span>

                        </span>

                        {method === m.id && (
                          <Check
                            size={17}
                            className="text-blue-600"
                          />
                        )}

                      </button>
                    ))}

                  </div>
                )}

              </div>

              <p className="mt-3 text-xs leading-5 text-slate-400">
                Card and mobile banking details are entered on the
                secure payment gateway page, not on this site.
              </p>

            </div>

            {/* ORDER SUMMARY */}

            <div className="h-fit rounded-2xl border border-slate-200 p-5">

              <h3 className="text-2xl font-bold text-slate-900">
                {selected.name} plan
              </h3>

              <div className="mt-4 space-y-2 text-sm text-slate-600">

                <div className="flex justify-between">
                  <span>{selected.name} monthly</span>
                  <span>৳{selected.price}</span>
                </div>

                <div className="flex justify-between border-t pt-2 font-bold text-slate-900">
                  <span>Total due today</span>
                  <span>৳{selected.price}</span>
                </div>

              </div>

              {/* SELECTED PAYMENT METHOD */}

              <div className="mt-5 rounded-xl bg-slate-50 p-3">

                <p className="text-xs text-slate-400">
                  Selected Payment Method
                </p>

                <div className="mt-2 flex items-center gap-2">

                  {selectedMethod ? (
                    <>
                      <span
                        className={`h-3 w-3 rounded-full ${selectedMethod.color}`}
                      />

                      <span className="text-sm font-bold text-slate-800">
                        {selectedMethod.label}
                      </span>
                    </>
                  ) : (
                    <span className="text-sm text-slate-400">
                      No payment method selected
                    </span>
                  )}

                </div>

              </div>

              {/* ERROR */}

              {error && (
                <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-600">
                  {error}
                </p>
              )}

              {/* PAY BUTTON */}

              <button
                type="button"
                onClick={pay}
                disabled={paying || !method}
                className="mt-5 w-full rounded-xl bg-blue-600 py-3 text-sm font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {paying
                  ? "Redirecting..."
                  : `Pay ৳${selected.price}`}
              </button>

              {/* CANCEL */}

              <button
                type="button"
                onClick={() => setSelected(null)}
                disabled={paying}
                className="mt-2 w-full rounded-xl py-2 text-xs font-semibold text-slate-500 hover:bg-slate-50"
              >
                Cancel
              </button>

            </div>

          </div>
        </div>
      )}

    </div>
  );
}