
"use client";

import Link from "next/link";
import {
  Gift,
  ArrowRight,
  Crown,
  CheckCircle2,
} from "lucide-react";

export default function reward() {
  return (
    <section className="relative overflow-hidden py-28 bg-gradient-to-br from-indigo-450 via-blue-500 to-cyan-500 text-white">

      {/* Background Blur */}

      <div className="absolute w-96 h-96 rounded-full bg-blue-700/20 blur-3xl top-0 left-0 animate-pulse"></div>

      <div className="absolute w-96 h-96 rounded-full bg-purple-500/20 blur-3xl bottom-0 right-0 animate-pulse"></div>

      <div className="max-w-7xl mx-auto px-6">

        <div className="grid lg:grid-cols-2 gap-20 items-center">

          {/* LEFT - ORIGINAL DESIGN PRESERVED */}

          <div>

            <h2 className="mt-8 text-6xl font-extrabold leading-tight"> Earn Credits<br />Unlock Premium </h2>

            <p className="mt-8 text-xl text-slate-300 leading-9">Start with a
              <span className="text-cyan-400 font-bold"> {" "}30 Days FREE Trial</span>
                  and earn Credits every time you interact with the platform.</p>

            {/* Trial Card */}

            <div className="mt-10 rounded-3xl bg-white/10 backdrop-blur-lg border border-white/20 p-6">

              <div className="flex justify-between">

                <div>

                  <h3 className="text-3xl font-bold">

                    30 Days Free Trial

                  </h3>

                  <p className="mt-2 text-slate-300"> Full access to Chat, Voice, Images, PDF Analysis and RAG Search. </p>

                </div>

                <Gift className="text-cyan-300" size={45} />

              </div>

              <div className="mt-8">

                <div className="flex justify-between text-sm">

                  <span>Trial Progress</span>

                  <span>12 / 30 Days</span>

                </div>

                <div className="mt-3 h-4 rounded-full bg-white/20 overflow-hidden">

                  <div
                    className="h-full bg-gradient-to-r from-cyan-400 to-blue-500 animate-pulse"
                    style={{ width: "40%" }}
                  />

                </div>

              </div>

            </div>

            {/* Buttons */}

            <div className="mt-10 flex gap-5">

              <Link
                href="/login"
                className="px-8 py-4 rounded-xl bg-cyan-500 hover:bg-cyan-600 font-semibold flex items-center gap-2 transition"
              >
                Start Free Trial

                <ArrowRight size={20} />

              </Link>

            </div>

          </div>

          {/* RIGHT - TWO FLOATING PLAN CARDS */}

          <div className="relative">

            <div className="grid sm:grid-cols-2 gap-6 items-stretch">

              {/* FREE PLAN CARD */}

              <div className="plan-wrapper free-wrapper">

                <div className="plan-glow free-glow"></div>

                <div className="plan-card free-card">

                  <div className="flex justify-between items-center">

                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-400 to-blue-400 flex items-center justify-center text-white shadow-lg">

                      <Gift size={32} />

                    </div>

                    <span className="text-xs font-bold text-green-600 bg-green-50 px-4 py-2 rounded-full">

                      FREE PLAN

                    </span>

                  </div>

                  <h3 className="mt-8 text-2xl font-extrabold text-slate-800">

                    30 Days Free Trial

                  </h3>

                  <h2 className="mt-3 text-5xl font-extrabold text-blue-600">

                    $0

                  </h2>

                  <p className="mt-2 text-sm text-slate-500 leading-6">

                    Enjoy 30 days of free access to intelligent features.

                  </p>

                  <div className="mt-7 space-y-4 text-sm text-slate-600">

                    <p className="flex items-center gap-2">

                      <CheckCircle2 size={19} className="text-green-500 shrink-0" /> Chat</p>

                    <p className="flex items-center gap-2">

                      <CheckCircle2 size={19} className="text-green-500 shrink-0" />

                      PDF Analysis

                    </p>

                    <p className="flex items-center gap-2">

                      <CheckCircle2 size={19} className="text-green-500 shrink-0" />

                      RAG Search

                    </p>

                    <p className="flex items-center gap-2">

                      <CheckCircle2 size={19} className="text-green-500 shrink-0" />

                      Image Analysis

                    </p>

                  </div>

                  <Link
                    href="/login"
                    className="mt-9 w-full flex justify-center items-center gap-2 rounded-xl py-4 px-3 bg-gradient-to-r from-violet-500 to-blue-500 text-white font-bold hover:scale-[1.03] transition duration-300 shadow-lg shadow-blue-200"
                  >

                    Start Free Trial

                    <ArrowRight size={19} />

                  </Link>

                </div>

              </div>

              {/* PREMIUM PLAN CARD */}

              <div className="plan-wrapper premium-wrapper">

                <div className="plan-glow premium-glow"></div>

                <div className="plan-card premium-card">

                  <div className="flex justify-between items-center">

                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-orange-400 to-pink-500 flex items-center justify-center text-white shadow-lg">

                      <Crown size={32} />

                    </div>

                    <span className="text-xs font-bold text-orange-600 bg-orange-100 px-4 py-2 rounded-full">

                      PREMIUM

                    </span>

                  </div>

                  <h3 className="mt-8 text-2xl font-extrabold text-slate-800">Premium Access </h3>

                  <h2 className="mt-3 text-5xl font-extrabold text-orange-500">

                    $5<span className="text-base font-medium text-slate-500">/month</span>

                  </h2>

                  <p className="mt-2 text-sm text-slate-500 leading-6">

                    Continue your intelligent journey after the free trial.

                  </p>

                  <div className="mt-7 space-y-4 text-sm text-slate-600">

                    <p className="flex items-center gap-2">

                      <CheckCircle2 size={19} className="text-orange-500 shrink-0" />

                      Extended Access

                    </p>

                    <p className="flex items-center gap-2"><CheckCircle2 size={19} className="text-orange-500 shrink-0" />

                      Advanced PDF Analysis </p>

                    <p className="flex items-center gap-2">

                      <CheckCircle2 size={19} className="text-orange-500 shrink-0" />

                      Premium  Features

                    </p>

                    <p className="flex items-center gap-2">

                      <CheckCircle2 size={19} className="text-orange-500 shrink-0" />

                      Enhanced RAG Search

                    </p>

                  </div>

                  <Link
                    href="/login"
                    className="mt-9 w-full flex justify-center items-center gap-2 rounded-xl py-4 px-3 bg-gradient-to-r from-orange-400 to-pink-500 text-white font-bold hover:scale-[1.03] transition duration-300 shadow-lg shadow-pink-200"
                  >

                    Explore Premium

                    <ArrowRight size={19} />

                  </Link>

                </div>

              </div>

            </div>

          </div>

        </div>

      </div>

      {/* FLOATING + SOFT BLUR ANIMATION */}

      <style jsx>{`

        .plan-wrapper {
          position: relative;
          height: 100%;
          isolation: isolate;
        }

        .plan-card {
          position: relative;
          z-index: 2;
          height: 100%;
          min-height: 510px;
          padding: 28px;
          border-radius: 28px;
          transition:
            transform 0.4s ease,
            box-shadow 0.5s ease;
          animation: gentleFloat 4.5s ease-in-out infinite;
        }

        .free-card {
          background: rgba(255, 255, 255, 0.97);
          border: 1px solid rgba(255, 255, 255, 0.8);
          box-shadow: 0 15px 45px rgba(147, 197, 253, 0.18);
        }

        .premium-card {
          background: linear-gradient(
            145deg,
            #ffffff,
            #fff8f1,
            #fff3f8
          );
          border: 1px solid rgba(255, 220, 190, 0.8);
          box-shadow: 0 15px 45px rgba(251, 146, 60, 0.15);
          animation-delay: 1.2s;
        }

        .plan-glow {
          position: absolute;
          z-index: 1;
          inset: -12px;
          border-radius: 38px;
          filter: blur(24px);
          opacity: 0.35;
          transition: opacity 0.8s ease, filter 0.8s ease;
          animation: glowPulse 4s ease-in-out infinite;
        }

        .free-glow {
          background: linear-gradient(
            135deg,
            #a78bfa,
            #60a5fa,
            #67e8f9
          );
        }

        .premium-glow {
          background: linear-gradient(
            135deg,
            #fb923c,
            #f472b6,
            #fda4af
          );
          animation-delay: 1.2s;
        }

        .plan-wrapper:hover .plan-card {
          transform: translateY(-8px) scale(1.015);
        }

        .plan-wrapper:hover .plan-glow {
          opacity: 0.75;
          filter: blur(32px);
        }

        @keyframes gentleFloat {
          0%, 100% {
            transform: translateY(0px);
          }

          50% {
            transform: translateY(-9px);
          }
        }

        @keyframes glowPulse {
          0%, 100% {
            opacity: 0.25;
            filter: blur(28px);
          }

          50% {
            opacity: 0.65;
            filter: blur(17px);
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .plan-card,
          .plan-glow {
            animation: none;
          }
        }

      `}</style>

    </section>
  );
}
