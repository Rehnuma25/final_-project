
"use client";

import { useRef } from "react";
import { motion, useInView, useReducedMotion } from "framer-motion";

import {
  UploadCloud,
  BrainCircuit,
  FileSearch,
  ShieldAlert,
  UserRoundCheck,
  ClipboardCheck,
  FileBarChart,
} from "lucide-react";

// ========================================
// WORKFLOW DATA
// ========================================

const steps = [
  {
    title: "Document Upload",
    subtitle: "PDF · Excel · DOCX · CSV · Images",
    icon: UploadCloud,
    color: "#2563EB",
    bg: "#E5EEFF",
    x: "6.25%",
    y: 100,
  },
  {
    title: " Analysis",
    subtitle: "LLM · RAG",
    icon: BrainCircuit,
    color: "#078B96",
    bg: "#DDF8F7",
    x: "20.8%",
    y: 225,
  },
  {
    title: "Data Extraction",
    subtitle: "Text · Tables · Financial Data",
    icon: FileSearch,
    color: "#6751D5",
    bg: "#EEEAFF",
    x: "35.4%",
    y: 100,
  },
  {
    title: "Risk Assessment",
    subtitle: "Risk Scoring & Evidence Checking",
    icon: ShieldAlert,
    color: "#D17B25",
    bg: "#FFF0DF",
    x: "50%",
    y: 225,
  },
  {
    title: "Human Review",
    subtitle: "Verification & Manual Review",
    icon: UserRoundCheck,
    color: "#168653",
    bg: "#E0F7E9",
    x: "64.6%",
    y: 100,
  },
  {
    title: "Admin Approval",
    subtitle: "Approve · Reject · Authorization",
    icon: ClipboardCheck,
    color: "#A044B9",
    bg: "#F6E9FC",
    x: "79.2%",
    y: 225,
  },
  {
    title: "Final Report",
    subtitle: "Verified & Download",
    icon: FileBarChart,
    color: "#D34F82",
    bg: "#FCE8F0",
    x: "93.75%",
    y: 100,
  },
];

// Same SVG path for all desktop workflow lines
const workflowPath = `
  M100 155
  C200 155 230 280 333 280
  S465 155 567 155
  S700 280 800 280
  S930 155 1033 155
  S1165 280 1267 280
  S1400 155 1500 155
`;

// ========================================
// MAIN WORKFLOW COMPONENT
// ========================================

export default function Workflow() {
  const sectionRef = useRef<HTMLElement>(null);

  // Detect entering and leaving the section
  const isInView = useInView(sectionRef, {
    once: false,
    amount: 0.15,
  });

  const shouldReduceMotion = useReducedMotion();

  // ========================================
  // ANIMATION SETTINGS
  // ========================================

  const lineDuration = shouldReduceMotion ? 0 : 8;

  const lightDuration = shouldReduceMotion ? 0 : 30;

  return (
    <section
      ref={sectionRef}
      id="workflow"
      className="
        relative w-full overflow-hidden
        bg-[#F8FAF8]
        py-20 sm:py-24 lg:py-28
      "
    >

      <div className="relative mx-auto max-w-[1700px] px-5 sm:px-8 lg:px-12">

        {/* ================================== */}
        {/* SECTION HEADING */}
        {/* ================================== */}

        <motion.div
          animate={
            isInView
              ? { opacity: 1, y: 0 }
              : { opacity: 0, y: 25 }
          }
          transition={{
            duration: shouldReduceMotion ? 0 : 1,
          }}
          className="mb-14 text-center lg:mb-20"
        >

          <span className="
            inline-block rounded-full
            border border-[#D8E8DC]
            bg-[#EAF4EC]
            px-5 py-2
            text-xs font-bold uppercase
            tracking-[0.22em] text-[#39734E]
          ">
            How System Works
          </span>

          <h2 className="
            mt-6 text-3xl font-extrabold
            tracking-tight text-[#183B2D]
            sm:text-4xl lg:text-5xl
          ">
            System{" "}

            <span className="
              bg-gradient-to-r
              from-[#2875D8] to-[#168653]
              bg-clip-text text-transparent
            ">
              Workflow
            </span>
          </h2>

          <p className="
            mx-auto mt-5 max-w-2xl
            text-sm leading-7 text-[#68786F]
            sm:text-base
          ">
            From uploading financial documents to generating
            verified reports, explore how our system works.
          </p>

        </motion.div>


        {/* ================================== */}
        {/* DESKTOP & LAPTOP WORKFLOW */}
        {/* ================================== */}

        <div className="relative hidden h-[440px] w-full xl:block">

          {/* SVG ANIMATED WAVE */}

          <svg
            className="
              absolute inset-0
              h-full w-full overflow-visible
            "
            viewBox="0 0 1600 440"
            preserveAspectRatio="none"
            fill="none"
          >

            {/* Soft Background Line */}

            <path
              d={workflowPath}
              stroke="#B8D8F8"
              strokeWidth="13"
              strokeLinecap="round"
              opacity="0.25"
            />

            {/* MAIN LINE - SLOW DRAW */}

            <motion.path
              d={workflowPath}
              stroke="url(#workflowGradient)"
              strokeWidth="5"
              strokeLinecap="round"
              initial={false}
              animate={{
                pathLength: isInView ? 1 : 0,
              }}
              transition={{
                duration: lineDuration,
                ease: "easeInOut",
              }}
            />

            {/* MOVING LIGHT - VERY SLOW */}

            <motion.path
              d={workflowPath}
              stroke="white"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray="35 2000"
              initial={false}
              animate={{
                strokeDashoffset: isInView ? 0 : 2000,
              }}
              transition={{
                duration: lightDuration,
                repeat: isInView && !shouldReduceMotion
                  ? Infinity
                  : 0,
                ease: "linear",
              }}
            />

            {/* GRADIENT */}

            <defs>
              <linearGradient
                id="workflowGradient"
                x1="100"
                y1="155"
                x2="1500"
                y2="280"
                gradientUnits="userSpaceOnUse"
              >
                <stop stopColor="#3B82F6" />
                <stop offset="0.5" stopColor="#6386ED" />
                <stop offset="1" stopColor="#10A7B5" />
              </linearGradient>
            </defs>

          </svg>


          {/* ================================== */}
          {/* WORKFLOW NODES */}
          {/* ================================== */}

          {steps.map((step, index) => {

            const Icon = step.icon;

            return (
              <motion.div
                key={step.title}

                initial={false}

                animate={
                  isInView
                    ? {
                        opacity: 1,
                        scale: 1,
                        x: 0,
                      }
                    : {
                        opacity: 0,
                        scale: 0.85,
                        x: index < 2 ? -100 : 100,
                      }
                }

                transition={{
                  duration: shouldReduceMotion ? 0 : 1.4,
                  delay: shouldReduceMotion
                    ? 0
                    : isInView
                      ? index * 0.45
                      : 0,
                  ease: [0.22, 1, 0.36, 1],
                }}

                style={{
                  left: step.x,
                  top: step.y,
                  transform: "translateX(-50%)",
                }}

                className="
                  absolute z-10
                  -translate-x-1/2
                "
              >

                {/* FLOATING NODE */}

                <motion.div
                  animate={
                    isInView && !shouldReduceMotion
                      ? { y: [0, -10, 0] }
                      : { y: 0 }
                  }
                  transition={{
                    y: {
                      duration: 5.5,
                      repeat:
                        isInView && !shouldReduceMotion
                          ? Infinity
                          : 0,
                      ease: "easeInOut",
                      delay: isInView
                        ? 5 + index * 0.25
                        : 0,
                    },
                  }}
                >

                  {/* CARD */}

                  <div
                    className="
                      group flex min-w-[140px]
                      max-w-[180px]
                      flex-col items-center
                      rounded-[22px] border
                      px-3 py-4
                      shadow-[0_12px_30px_rgba(40,60,80,0.10)]
                      transition-shadow duration-300
                      hover:shadow-[0_18px_38px_rgba(40,60,80,0.17)]
                      xl:min-w-[155px]
                      2xl:min-w-[175px]
                    "
                    style={{
                      backgroundColor: step.bg,
                      borderColor: `${step.color}35`,
                    }}
                  >

                    {/* ICON */}

                    <div
                      className="
                        mb-2 flex h-11 w-11
                        items-center justify-center
                        rounded-2xl bg-white
                        shadow-sm
                        transition-transform duration-300
                        group-hover:scale-110
                      "
                      style={{
                        color: step.color,
                      }}
                    >
                      <Icon size={24} strokeWidth={2} />
                    </div>

                    {/* TITLE */}

                    <h3
                      className="
                        text-center text-sm
                        font-extrabold
                        xl:text-base
                      "
                      style={{
                        color: step.color,
                      }}
                    >
                      {step.title}
                    </h3>

                    {/* DESCRIPTION */}

                    <p className="
                      mt-1 max-w-[180px]
                      text-center text-[10px]
                      leading-5 text-[#64748B]
                      xl:text-xs
                    ">
                      {step.subtitle}
                    </p>

                  </div>

                  {/* NODE DOT */}

                  <div
                    className="
                      mx-auto mt-3 h-3 w-3
                      rounded-full border-[3px]
                      border-white shadow-md
                    "
                    style={{
                      backgroundColor: step.color,
                    }}
                  />

                </motion.div>

              </motion.div>
            );

          })}

        </div>


        {/* ================================== */}
        {/* TABLET & MOBILE RESPONSIVE */}
        {/* ================================== */}

        <div className="
          relative mx-auto max-w-2xl
          xl:hidden
        ">

          {/* VERTICAL ANIMATED LINE */}

          <div className="
            absolute bottom-8 left-[23px]
            top-8 w-[3px]
            overflow-hidden rounded-full
            bg-[#DCE9F4]
          ">

            <motion.div
              className="
                h-full w-full origin-top
                rounded-full
                bg-gradient-to-b
                from-blue-500 via-purple-500
                to-emerald-500
              "
              initial={false}
              animate={{
                scaleY: isInView ? 1 : 0,
              }}
              transition={{
                duration: lineDuration,
                ease: "easeInOut",
              }}
            />

          </div>


          {/* MOBILE WORKFLOW ITEMS */}

          <div className="space-y-5">

            {steps.map((step, index) => {

              const Icon = step.icon;

              return (
                <motion.div
                  key={step.title}
                  initial={false}

                  animate={
                    isInView
                      ? {
                          opacity: 1,
                          x: 0,
                        }
                      : {
                          opacity: 0,
                          x: 35,
                        }
                  }

                  transition={{
                    duration: shouldReduceMotion ? 0 : 1,
                    delay: shouldReduceMotion
                      ? 0
                      : isInView
                        ? index * 0.45
                        : 0,
                    ease: "easeOut",
                  }}

                  className="
                    relative flex items-center gap-4
                  "
                >

                  {/* ICON */}

                  <div
                    className="
                      relative z-10
                      flex h-12 w-12 shrink-0
                      items-center justify-center
                      rounded-2xl border-4
                      border-[#F8FAF8]
                      shadow-md
                    "
                    style={{
                      backgroundColor: step.bg,
                      color: step.color,
                    }}
                  >
                    <Icon size={21} />
                  </div>


                  {/* CONTENT CARD */}

                  <motion.div
                    animate={
                      isInView && !shouldReduceMotion
                        ? { y: [0, -5, 0] }
                        : { y: 0 }
                    }
                    transition={{
                      duration: 5,
                      repeat:
                        isInView && !shouldReduceMotion
                          ? Infinity
                          : 0,
                      ease: "easeInOut",
                      delay: isInView
                        ? 5 + index * 0.2
                        : 0,
                    }}
                    className="
                      flex-1 rounded-2xl
                      border p-4 shadow-sm
                    "
                    style={{
                      backgroundColor: step.bg,
                      borderColor: `${step.color}30`,
                    }}
                  >

                    <h3
                      className="font-bold"
                      style={{
                        color: step.color,
                      }}
                    >
                      {step.title}
                    </h3>

                    <p className="
                      mt-1 text-xs
                      leading-5 text-[#64748B]
                    ">
                      {step.subtitle}
                    </p>

                  </motion.div>

                </motion.div>
              );

            })}

          </div>

        </div>


        {/* ================================== */}
        {/* BOTTOM MESSAGE */}
        {/* ================================== */}

        <motion.div
          initial={false}
          animate={
            isInView
              ? { opacity: 1, y: 0 }
              : { opacity: 0, y: 20 }
          }
          transition={{
            duration: shouldReduceMotion ? 0 : 1,
            delay: isInView ? 1 : 0,
          }}
          className="
            mx-auto mt-16 max-w-3xl
            text-center
          "
        >

          <p className="
            text-sm font-medium
            leading-7 text-[#718078]
          ">
            Every stage is designed to support traceable analysis,
            evidence verification, human oversight, and accountable
            financial decisions.
          </p>

        </motion.div>

      </div>

    </section>
  );
}
