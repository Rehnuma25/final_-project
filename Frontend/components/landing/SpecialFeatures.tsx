
"use client";

import Image from "next/image";
import { motion, useInView, useReducedMotion } from "framer-motion";
import { useRef } from "react";

import {
  UserRoundCheck,
  Layers3,
  ClipboardCheck,
  ShieldCheck,
} from "lucide-react";

const features = [
  {
    id: 1,
    title: "Human Review",
    description:
      "Review AI analysis results, verify findings, and ensure accurate financial decisions through human validation.",
    image: "/images/Human_review.jpg",
    alt: "Human Review Dashboard",
    icon: UserRoundCheck,
    color: "#16834C",
    background: "#F0FAF1",
    border: "#BDE8C8",
  },
  {
    id: 2,
    title: "Evidence",
    description:
      "Shows how much supporting evidence backs the analysis, helps assess risk, and demonstrates the reliability of findings.",
    image: "/images/Evidence.jpg",
    alt: "Financial Evidence Dashboard",
    icon: Layers3,
    color: "#B66A35",
    background: "#FFF5EC",
    border: "#F1D4B8",
  },
  {
    id: 3,
    title: "Request Approval",
    description:
      "Employees and managers can submit requests. Admins can review, approve, or reject suspicious or unauthorized requests.",
    image: "/images/request_approval.jpg",
    alt: "Request Approval Dashboard",
    icon: ClipboardCheck,
    color: "#16834C",
    background: "#EFF9F0",
    border: "#BDE8C8",
  },
  {
    id: 4,
    title: "Audit Log",
    description:
      "Maintains a complete activity history, including who logged in, when they logged out, and important system actions.",
    image: "/images/audit_log.jpg",
    alt: "Audit Log Dashboard",
    icon: ShieldCheck,
    color: "#8950B8",
    background: "#F8F1FF",
    border: "#E2CCF4",
  },
];


// ========================================
// INDIVIDUAL FEATURE CARD
// ========================================

function FeatureCard({
  feature,
  index,
}: {
  feature: (typeof features)[number];
  index: number;
}) {
  const cardRef = useRef<HTMLDivElement>(null);

  // Re-trigger whenever the card enters the viewport
  const isInView = useInView(cardRef, {
    once: false,
    amount: 0.35,
    margin: "0px 0px -8% 0px",
  });

  const shouldReduceMotion = useReducedMotion();

  const Icon = feature.icon;

  // First two cards enter from left.
  // Last two cards enter from right.
  const enterFromLeft = index < 2;

  const hiddenPosition = {
    opacity: 0,
    x: shouldReduceMotion ? 0 : enterFromLeft ? -180 : 180,
  };

  const visiblePosition = {
    opacity: 1,
    x: 0,
  };

  return (
    <motion.div
      ref={cardRef}
      initial={hiddenPosition}
      animate={isInView ? visiblePosition : hiddenPosition}
      transition={{
        duration: shouldReduceMotion ? 0 : 1.2,
        delay: shouldReduceMotion ? 0 : index * 0.16,
        ease: [0.22, 1, 0.36, 1],
      }}
      className={`
        min-w-0
        ${
          index === 1 || index === 3
            ? "lg:mt-12"
            : "lg:mt-0"
        }
      `}
    >

      {/* FLOATING ANIMATION STARTS AFTER ENTRANCE */}

      <motion.div
        animate={
          isInView && !shouldReduceMotion
            ? { y: [0, -13, 0] }
            : { y: 0 }
        }
        transition={
          isInView && !shouldReduceMotion
            ? {
                duration: 5,
                repeat: Infinity,
                ease: "easeInOut",
                delay: 1.2 + index * 0.15,
              }
            : {
                duration: 0.3,
              }
        }
        className="
          flex h-full min-w-0 flex-col overflow-hidden
          rounded-[25px] border
          shadow-[0_15px_40px_rgba(36,65,48,0.10)]
          transition-shadow duration-300
          hover:shadow-[0_22px_45px_rgba(36,65,48,0.16)]
        "
        style={{
          backgroundColor: feature.background,
          borderColor: feature.border,
        }}
      >

        {/* IMAGE PART */}

        <div className="
          relative h-[220px] w-full overflow-hidden
          border-b border-black/5 bg-white p-2
          sm:h-[230px]
          lg:h-[195px]
          xl:h-[215px]
        ">

          <Image
            src={feature.image}
            alt={feature.alt}
            fill
            priority={index === 0}
            sizes="
              (max-width: 640px) 100vw,
              (max-width: 1024px) 50vw,
              25vw
            "
            className="object-contain p-2"
          />

        </div>


        {/* TEXT PART */}

        <div className="flex flex-1 flex-col p-5 sm:p-6">

          {/* ICON */}

          <div
            className="
              mb-4 flex h-12 w-12 items-center
              justify-center rounded-xl shadow-sm
            "
            style={{
              backgroundColor: feature.color,
            }}
          >

            <Icon
              size={25}
              className="text-white"
              strokeWidth={2}
            />

          </div>


          {/* TITLE */}

          <h3
            className="text-xl font-extrabold leading-snug sm:text-2xl"
            style={{
              color: feature.color,
            }}
          >
            {feature.title}
          </h3>


          {/* DESCRIPTION */}

          <p className="mt-4 flex-1 text-sm leading-7 text-[#35463D]">
            {feature.description}
          </p>

        </div>

      </motion.div>

    </motion.div>
  );
}


// ========================================
// MAIN SPECIAL FEATURES SECTION
// ========================================

export default function SpecialFeatures() {
  const shouldReduceMotion = useReducedMotion();

  return (
    <section
      id="special-features"
      className="
        relative isolate overflow-hidden
        bg-gradient-to-br
        from-[#EAF4E9] via-[#FAF9F3] to-[#F5EFE7]
        px-4 py-20 sm:px-8
        lg:px-10 lg:py-28
      "
    >

      {/* BACKGROUND DECORATIONS */}

      <div className="
        pointer-events-none absolute -left-32 top-10
        h-80 w-80 rounded-full
        bg-green-200/30 blur-[100px]
      " />

      <div className="
        pointer-events-none absolute -right-32 top-20
        h-96 w-96 rounded-full
        bg-purple-200/25 blur-[110px]
      " />

      <div className="
        pointer-events-none absolute bottom-0 left-1/3
        h-72 w-72 rounded-full
        bg-orange-100/40 blur-[100px]
      " />


      <div className="relative z-10 mx-auto max-w-[1500px]">

        {/* SECTION TITLE */}

        <motion.div
          initial={
            shouldReduceMotion
              ? false
              : { opacity: 0, y: -25 }
          }
          whileInView={{
            opacity: 1,
            y: 0,
          }}
          viewport={{
            once: false,
            amount: 0.5,
          }}
          transition={{
            duration: 0.8,
          }}
          className="mb-14 text-center sm:mb-20"
        >

          <h2 className="
            text-3xl font-extrabold leading-tight
            tracking-tight text-[#103D2B]
            sm:text-4xl lg:text-5xl
          ">
            Special Feature of this{" "}

            <span className="text-[#A75B23]">
              Project
            </span>
          </h2>

          <p className="
            mx-auto mt-6 max-w-2xl
            text-sm leading-7 text-[#66746A]
            sm:text-base
          ">
            Explore the key features that make our Financial
            Documents Analysis System unique, reliable, and
            enterprise-ready.
          </p>

        </motion.div>


        {/* FOUR ANIMATED CARDS */}

        <div className="
          grid grid-cols-1 items-start
          gap-8 sm:grid-cols-2
          lg:grid-cols-4 lg:gap-5 xl:gap-7
        ">

          {features.map((feature, index) => (
            <FeatureCard
              key={feature.id}
              feature={feature}
              index={index}
            />
          ))}

        </div>

      </div>


      {/* BOTTOM DECORATIVE WAVE */}

      <div className="
        pointer-events-none absolute bottom-0
        left-0 w-full opacity-50
      ">

        <svg
          viewBox="0 0 1440 120"
          className="h-auto w-full"
          preserveAspectRatio="none"
          aria-hidden="true"
        >

          <path
            d="
              M0 70
              C240 5 420 130 720 70
              S1200 15 1440 65
              L1440 120 L0 120 Z
            "
            fill="#CDE5CF"
          />

        </svg>

      </div>

    </section>
  );
}
