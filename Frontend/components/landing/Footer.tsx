
"use client";

import Link from "next/link";
import {
  Mail,
  Phone,
  ArrowRight,
  BrainCircuit,
  FileText,
} from "lucide-react";

export default function Footer() {
  const paymentMethods = [
    {
      name: "bKash",
      image: "/images/bkash-logo.png",
    },
    {
      name: "Upay",
      image: "/images/upay-pic.png",
    },
    {
      name: "Nagad",
      image: "/images/nogod-logo.png",
    },
    {
      name: "Rocket",
      image: "/images/rocket-pic.png",
    },
    {
      name: "Credit Card",
      image: "/images/credit-card.png",
    },
  ];

  return (
    <footer className="w-full overflow-hidden">

      {/* MAIN FOOTER */}

      <div className="bg-[#D2E7F8] text-[#163653]">

        <div className="mx-auto max-w-7xl px-6 py-16 sm:px-8 lg:px-10">

          {/* PAYMENT METHODS */}

          <div className="flex flex-col items-center text-center">

            <h3 className="mb-8 text-lg font-bold text-[#12365A]">
              We Accept
            </h3>

            <div className="flex flex-wrap items-center justify-center gap-7 sm:gap-10">

              {paymentMethods.map((method) => (
                <div
                  key={method.name}
                  className="group flex flex-col items-center gap-3"
                >

                  <div className="
                    flex h-16 w-16
                    items-center justify-center
                    rounded-full
                    border border-white
                    bg-white
                    p-3
                    shadow-md
                    transition-all duration-300
                    group-hover:-translate-y-2
                    group-hover:shadow-xl
                  ">

                    <img
                      src={method.image}
                      alt={method.name}
                      className="h-full w-full object-contain"
                    />

                  </div>

                  <span className="
                    text-sm font-semibold
                    text-[#163653]
                    transition-colors
                    group-hover:text-blue-700
                  ">
                    {method.name}
                  </span>

                </div>
              ))}

            </div>

          </div>


          {/* SYSTEM INTRODUCTION */}

          <div className="mt-14 text-center">

            <h2 className="
              text-2xl font-extrabold
              leading-snug
              text-[#12365A]
              sm:text-3xl
              lg:text-4xl
            ">
              Multiple Documents Analysis System
              <br className="hidden sm:block" />
              <span className="text-[#0874CC]">
                {" "}with NLP and Generative AI
              </span>
            </h2>

            <p className="
              mx-auto mt-4 max-w-2xl
              text-sm leading-7
              text-[#496783]
              sm:text-base
            ">
              An intelligent document analysis platform that transforms
              multiple documents into meaningful insights using Natural
              Language Processing, Retrieval-Augmented Generation (RAG),
              Large Language Models and Generative AI.
            </p>

          </div>


          {/* CONTACT INFORMATION */}

          <div className="
            mt-12 grid grid-cols-1
            items-center gap-8
            border-t border-[#A9CBE5]
            pt-10
            text-center
            md:grid-cols-3
          ">

            {/* EMAIL */}

            <div className="flex flex-col items-center">

              <Mail
                size={25}
                className="mb-3 text-[#0874CC]"
              />

              <a
                href="mailto:nadiaupoma@gmail.com"
                className="
                  break-all
                  text-lg font-bold
                  text-[#E53935]
                  transition-colors
                  hover:text-[#B71C1C]
                  sm:text-xl
                "
              >
                nadiaupoma@gmail.com
              </a>

              <p className="mt-2 text-sm text-[#496783]">
                Email Us Anytime
              </p>

            </div>


            {/* PHONE */}

            <div className="flex flex-col items-center">

              <Phone
                size={25}
                className="mb-3 text-[#0874CC]"
              />

              <a
                href="tel:1234567891001"
                className="
                  text-lg font-bold
                  text-[#163653]
                  transition-colors
                  hover:text-blue-700
                  sm:text-xl
                "
              >
                1234567891001
              </a>

              <p className="mt-2 text-sm text-[#496783]">
                Contact Us
              </p>

            </div>


            {/* SYSTEM INFORMATION */}

            <div className="flex flex-col items-center">

              <BrainCircuit
                size={28}
                className="mb-3 text-[#0874CC]"
              />

              <h3 className="
                text-lg font-bold
                text-[#12365A]
                sm:text-xl
              ">
                Document Intelligence System
              </h3>

              <p className="mt-2 text-sm font-medium text-[#496783]">
                Powered by Large Language Models (LLM)
              </p>

            </div>

          </div>


          {/* BRAND LOGO & GET STARTED */}

          <div className="
            mt-12 flex flex-col
            items-center justify-center
            gap-6
            border-t border-[#A9CBE5]
            pt-10
            text-center
            sm:flex-row sm:justify-between
            sm:text-left
          ">
          </div>

        </div>

      </div>


      {/* BOTTOM FOOTER */}

      <div className="
        border-t border-white/10
        bg-[#12365A]
        text-white
      ">

        <div className="
          mx-auto flex max-w-7xl
          flex-col items-center
          justify-between gap-5
          px-6 py-7
          text-center
          sm:px-8
          md:flex-row md:text-left
          lg:px-10
        ">

          {/* COPYRIGHT */}

          <div className="flex items-center gap-2">

            <FileText
              size={17}
              className="text-blue-200"
            />

            <p className="
              text-xs leading-6
              text-blue-100/75
              sm:text-sm
            ">
              © 2026 Multiple Documents Analysis System.
              All Rights Reserved.
            </p>

          </div>


          {/* BOTTOM LINKS */}

          <div className="
            flex flex-wrap
            items-center justify-center
            gap-6 text-xs
            text-blue-100/80
            sm:text-sm
          ">

            <Link
              href="/"
              className="transition-colors hover:text-white"
            >
              Privacy
            </Link>

            <Link
              href="/"
              className="transition-colors hover:text-white"
            >
              Terms
            </Link>

            <Link
              href="/"
              className="transition-colors hover:text-white"
            >
              Cookies
            </Link>

          </div>

        </div>

      </div>

    </footer>
  );
}
