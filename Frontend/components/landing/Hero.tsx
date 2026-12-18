
"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { ArrowRight, Play } from "lucide-react";

export default function Hero() {
  // Replace these paths with your 4 image locations
  const heroImages = [
     "/images/images_4.jpg",
    "/images/images_3.jpg",
    "/images/images.jpg",
  ];

  const [activeImage, setActiveImage] = useState(0);

  // Automatically change image every 4 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      setActiveImage((previous) => (previous + 1) % heroImages.length);
    }, 4000);

    return () => clearInterval(interval);
  }, [heroImages.length]);

  return (
    <section className="relative min-h-[650px] overflow-hidden bg-gradient-to-br from-[#eff8ff] via-[#e3f2ff] to-[#d5eaff]">

      {/* Background Decorations */}
      <div className="pointer-events-none absolute -right-40 top-10 h-[450px] w-[450px] rounded-full bg-blue-300/20 blur-[100px]" />

      <div className="pointer-events-none absolute -left-40 bottom-0 h-[350px] w-[350px] rounded-full bg-sky-300/20 blur-[100px]" />

      {/* Main Hero Content */}
      <div className="relative mx-auto grid min-h-[650px] max-w-[1450px] grid-cols-1 items-center gap-10 px-6 py-16 md:px-10 lg:grid-cols-2 lg:gap-12 lg:px-14 lg:py-20">

        {/* LEFT SIDE - CONTENT */}
        <div className="relative z-10 order-1 max-w-[650px]">

          {/* Heading */}
          <h1 className="text-4xl font-extrabold leading-[1.15] tracking-tight text-[#10234f] sm:text-5xl lg:text-[58px]">

            Multiple Documents Analysis System  

            <span className="mt-2 block bg-gradient-to-r from-[#0866df] to-[#2999ee] bg-clip-text text-transparent">
             With NLP And Gen AI
            </span>

          </h1>

          {/* Description */}
          <p className="mt-7 max-w-[600px] text-base leading-8 text-[#344767] sm:text-lg">

            Upload Excel, PDF, images, DOC files, CSV files, and scanned
            documents. summarizes  financial answers,

          </p>

          {/* Buttons */}
          <div className="mt-9 flex flex-wrap items-center gap-4">

            {/* Get Started */}
            <a
              href="/login"
              className="group inline-flex items-center gap-3 rounded-xl bg-gradient-to-r from-[#075de5] to-[#2689f0] px-8 py-4 text-base font-bold text-white shadow-lg shadow-blue-500/25 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl hover:shadow-blue-500/30"
            >
              Get Started

              <ArrowRight
                size={20}
                className="transition-transform duration-300 group-hover:translate-x-1"
              />
            </a>

           
           

          </div>

        </div>

        {/* RIGHT SIDE - AUTO IMAGE SLIDER */}
        <div className="relative order-2 flex w-full items-center justify-center">

          <div className="relative w-full overflow-hidden">

            {/* Automatic Image Change */}
            <div
              key={activeImage}
              className="relative h-[380px] w-full animate-hero-fade sm:h-[380px] md:h-[450px] lg:h-[490px]"
            >

              <Image
                src={heroImages[activeImage]}
                alt={`Financial document analysis preview ${activeImage + 1}`}
                fill
                priority={activeImage === 0}
                sizes="(max-width: 868px) 100vw, 50vw"
                className="object-contain"
              />

            </div>

          </div>

        </div>

      </div>

      {/* Image Fade Animation */}
      <style jsx>{`
        @keyframes heroFade {
          from {
            opacity: 0;
            transform: scale(0.985);
          }
          to {
            opacity: 1;
            transform: scale(1);
          }
        }

        .animate-hero-fade {
          animation: heroFade 0.9s ease-in-out;
        }

        @media (prefers-reduced-motion: reduce) {
          .animate-hero-fade {
            animation: none;
          }
        }
      `}</style>

    </section>
  );
}
