
"use client";

import { useState } from "react";
import Link from "next/link";

import {
  Search,
  ChevronDown,
  Menu,
  X,
  ArrowRight,
} from "lucide-react";

// ========================================
// SEARCH DATA
// ========================================

const searchItems = [
  {
    title: "Home",
    description: "Financial Documents Analysis System",
    href: "/#home",
    keywords: "home homepage landing",
  },
  {
    title: "Knowledge Workspace",
    description: "Upload and manage financial documents",
    href: "/feature/knowledge-workspace",
    keywords: "knowledge workspace upload documents pdf excel",
  },
  {
    title: "Document Chat",
    description: "Ask questions about your documents",
    href: "/feature/ai-document-chat",
    keywords: "document chat ai question answer",
  },
  {
    title: "Semantic Search",
    description: "Search relevant financial information",
    href: "/feature/semantic-search",
    keywords: "semantic search rag",
  },
  {
    title: " Image",
    description: "Voice commands and image understanding",
    href: "/feature/Voice_Image_part",
    keywords: " image  jpg png",
  },
  {
    title: "Vector Database",
    description: "Document embeddings and vector search",
    href: "/feature/vector-database",
    keywords: "vector database chromadb embeddings",
  },
  {
    title: "Role Management",
    description: "Admin, Manager and Employee access",
    href: "/feature/Role-Management",
    keywords: "role management admin manager employee",
  },
  {
    title: "Global Collaboration",
    description: "Team collaboration and access",
    href: "/feature/global-collaboration",
    keywords: "global collaboration team",
  },
  {
    title: "Special Features",
    description: "Explore the special features of the project",
    href: "/#special-features",
    keywords: "special features project",
  },
  {
    title: "Human Review",
    description: "Human verification of AI findings",
    href: "/#special-features",
    keywords: "human review verification validation",
  },
  {
    title: "Evidence",
    description: "Evidence verification and risk assessment",
    href: "/#special-features",
    keywords: "evidence risk assessment proof",
  },
  {
    title: "Request Approval",
    description: "Admin request approval and rejection",
    href: "/#special-features",
    keywords: "request approval admin employee manager",
  },
  {
    title: "Audit Log",
    description: "Login, logout and activity history",
    href: "/#special-features",
    keywords: "audit log login logout activity history",
  },
  {
    title: "Features",
    description: "Explore all system features",
    href: "/#features",
    keywords: "features system",
  },
  {
    title: "System Workflow",
    description: "Document upload to final report",
    href: "/#workflow",
    keywords: "workflow upload analysis extraction risk human review approval report",
  },
  {
    title: "Technology",
    description: "Technologies used in this project",
    href: "/#technology",
    keywords: "technology fastapi ollama postgresql python rag",
  },
  {
    title: "Rewards",
    description: "Explore the reward system",
    href: "/#reward",
    keywords: "rewards credits",
  },
  {
    title: "Security",
    description: "System security and protection",
    href: "/#security",
    keywords: "security protection access control",
  },
];

// ========================================
// REUSABLE SEARCH COMPONENT
// ========================================

function SearchBox({
  onNavigate,
}: {
  onNavigate?: () => void;
}) {
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);

  const filteredResults = searchItems.filter((item) => {
    const searchableText = (
      item.title +
      " " +
      item.description +
      " " +
      item.keywords
    ).toLowerCase();

    return searchableText.includes(query.trim().toLowerCase());
  });

  const handleNavigate = () => {
    setQuery("");
    setIsOpen(false);
    onNavigate?.();
  };

  return (
    <div className="relative w-full">

      {/* SEARCH INPUT */}

      <div className="
        flex items-center gap-2
        rounded-xl border border-blue-200
        bg-white px-3 py-2.5
        shadow-sm
        transition-all duration-200
        focus-within:border-cyan-500
        focus-within:ring-2
        focus-within:ring-cyan-400/30
      ">

        <Search
          size={18}
          className="shrink-0 text-slate-500"
        />

        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setIsOpen(false);
            }

            if (
              e.key === "Enter" &&
              filteredResults.length > 0
            ) {
              const firstResult = filteredResults[0];

              window.location.assign(firstResult.href);

              handleNavigate();
            }
          }}
          placeholder="Search features..."
          aria-label="Search website"
          className="
            min-w-0 w-full
            bg-transparent
            text-sm text-slate-800
            outline-none
            placeholder:text-slate-400
          "
        />

        {query.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setIsOpen(false);
            }}
            aria-label="Clear search"
            className="
              shrink-0 text-slate-400
              hover:text-slate-800
            "
          >
            <X size={16} />
          </button>
        )}

      </div>


      {/* SEARCH RESULTS DROPDOWN */}

      {isOpen && query.trim().length > 0 && (

        <div className="
          absolute left-0 top-full z-[100]
          mt-2 w-full
          max-h-[340px] overflow-y-auto
          rounded-xl border border-slate-200
          bg-white p-2
          shadow-2xl
        ">

          {filteredResults.length > 0 ? (

            <>

              <p className="
                px-3 py-2 text-[11px]
                font-bold uppercase
                tracking-wider text-slate-400
              ">
                Search Results ({filteredResults.length})
              </p>

              {filteredResults.map((item) => (

                <Link
                  key={item.title}
                  href={item.href}
                  onClick={handleNavigate}
                  className="
                    group flex items-center
                    justify-between gap-3
                    rounded-lg px-3 py-3
                    transition-colors
                    hover:bg-blue-50
                  "
                >

                  <div className="min-w-0">

                    <p className="
                      text-sm font-bold
                      text-slate-800
                      group-hover:text-blue-600
                    ">
                      {item.title}
                    </p>

                    <p className="
                      mt-1 text-xs
                      leading-5 text-slate-500
                    ">
                      {item.description}
                    </p>

                  </div>

                  <ArrowRight
                    size={16}
                    className="
                      shrink-0 text-slate-400
                      transition-transform
                      group-hover:translate-x-1
                      group-hover:text-blue-600
                    "
                  />

                </Link>

              ))}

            </>

          ) : (

            <div className="px-4 py-7 text-center">

              <Search
                size={25}
                className="mx-auto mb-3 text-slate-300"
              />

              <p className="
                text-sm font-semibold
                text-slate-700
              ">
                No results found
              </p>

              <p className="
                mt-1 text-xs text-slate-400
              ">
                Try another keyword.
              </p>

            </div>

          )}

        </div>

      )}

    </div>
  );
}


// ========================================
// MAIN NAVBAR
// ========================================

export default function Navbar() {

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [openDropdown, setOpenDropdown] = useState<string | null>(null);

  const toggleDropdown = (name: string) => {
    setOpenDropdown(
      openDropdown === name ? null : name
    );
  };

  const closeMenu = () => {
    setMobileMenuOpen(false);
    setOpenDropdown(null);
  };


  return (

    <header className="
      sticky top-0 z-50 w-full
      border-b border-blue-900/30
      bg-[#10234f]
      shadow-lg shadow-blue-950/10
    ">

      {/* ================================= */}
      {/* MAIN NAVBAR */}
      {/* ================================= */}

      <div className="
        mx-auto flex min-h-[76px]
        max-w-[1500px]
        items-center justify-between
        gap-4 px-4 sm:px-6 lg:px-8
      ">

        {/* LOGO */}

        <Link
          href="/"
          onClick={closeMenu}
          className="flex shrink-0 items-center gap-3"
        >

          <div className="
            flex h-12 w-12 items-center
            justify-center rounded-xl
            bg-gradient-to-br
            from-cyan-400 to-blue-600
            text-lg font-extrabold
            text-white shadow-md
            sm:h-14 sm:w-14 sm:text-xl
          ">
            MDAS
          </div>

          <div className="max-w-[190px] sm:max-w-none">

            <h2 className="
              text-sm font-bold
              leading-5 text-white
              sm:text-base lg:text-lg
            ">
              Multiple Documents
              <br className="hidden sm:block" />
              <span className="sm:hidden"> </span>
              Analysis System With NLP and Gen AI
            </h2>

            <p className="
              mt-0.5 text-[10px]
              text-blue-200 sm:text-xs
            ">
              Document Analysis System
            </p>

          </div>

        </Link>


        {/* ================================= */}
        {/* DESKTOP NAVIGATION */}
        {/* ================================= */}

        <nav className="
          hidden items-center
          gap-5 lg:flex xl:gap-7
        ">

          {/* HOME */}

          <Link
            href="/"
            className="
              font-medium text-white
              transition hover:text-cyan-300
            "
          >
            Home
          </Link>


          {/* DOCUMENTS */}

          <div className="group relative">

            <button
              type="button"
              className="
                flex items-center gap-1
                font-medium text-white
                transition hover:text-cyan-300
              "
            >
              Documents

              <ChevronDown
                size={16}
                className="
                  transition-transform
                  group-hover:rotate-180
                "
              />
            </button>

            <div className="
              invisible absolute left-0 top-full
              z-50 w-64 translate-y-2
              rounded-xl border border-slate-200
              bg-white p-2 opacity-0
              shadow-xl transition-all duration-200
              group-hover:visible
              group-hover:translate-y-0
              group-hover:opacity-100
              group-focus-within:visible
              group-focus-within:opacity-100
            ">

              <Link
                href="/feature/knowledge-workspace"
                className="
                  block rounded-lg p-3
                  text-sm text-slate-700
                  transition hover:bg-blue-50
                  hover:text-blue-600
                "
              >
                Knowledge Workspace
              </Link>

              <Link
                href="/feature/ai-document-chat"
                className="
                  block rounded-lg p-3
                  text-sm text-slate-700
                  transition hover:bg-blue-50
                  hover:text-blue-600
                "
              >
                Document Chat
              </Link>

            </div>

          </div>


          {/* FEATURES */}

          <div className="group relative">

            <button
              type="button"
              className="
                flex items-center gap-1
                font-medium text-white
                transition hover:text-cyan-300
              "
            >
              Features

              <ChevronDown
                size={16}
                className="
                  transition-transform
                  group-hover:rotate-180
                "
              />
            </button>

            <div className="
              invisible absolute left-0 top-full
              z-50 w-64 translate-y-2
              rounded-xl border border-slate-200
              bg-white p-2 opacity-0
              shadow-xl transition-all duration-200
              group-hover:visible
              group-hover:translate-y-0
              group-hover:opacity-100
              group-focus-within:visible
              group-focus-within:opacity-100
            ">

              <Link
                href="/feature/semantic-search"
                className="
                  block rounded-lg p-3
                  text-sm text-slate-700
                  transition hover:bg-blue-50
                  hover:text-blue-600
                "
              >
                Semantic Search
              </Link>

              <Link
                href="/feature/Voice_Image_part"
                className="
                  block rounded-lg p-3
                  text-sm text-slate-700
                  transition hover:bg-blue-50
                  hover:text-blue-600
                "
              >
                Image
              </Link>

              <Link
                href="/feature/vector-database"
                className="
                  block rounded-lg p-3
                  text-sm text-slate-700
                  transition hover:bg-blue-50
                  hover:text-blue-600
                "
              >
                Vector Database
              </Link>

            </div>

          </div>


          {/* SECURITY */}

          <div className="group relative">

            <button
              type="button"
              className="
                flex items-center gap-1
                font-medium text-white
                transition hover:text-cyan-300
              "
            >
              Security

              <ChevronDown
                size={16}
                className="
                  transition-transform
                  group-hover:rotate-180
                "
              />
            </button>

            <div className="
              invisible absolute left-0 top-full
              z-50 w-64 translate-y-2
              rounded-xl border border-slate-200
              bg-white p-2 opacity-0
              shadow-xl transition-all duration-200
              group-hover:visible
              group-hover:translate-y-0
              group-hover:opacity-100
              group-focus-within:visible
              group-focus-within:opacity-100
            ">

              <Link
                href="/feature/Role-Management"
                className="
                  block rounded-lg p-3
                  text-sm text-slate-700
                  transition hover:bg-blue-50
                  hover:text-blue-600
                "
              >
                Role Management
              </Link>

              <Link
                href="/feature/global-collaboration"
                className="
                  block rounded-lg p-3
                  text-sm text-slate-700
                  transition hover:bg-blue-50
                  hover:text-blue-600
                "
              >
                Global Collaboration
              </Link>

            </div>

          </div>

        </nav>


        {/* ================================= */}
        {/* DESKTOP RIGHT SIDE */}
        {/* ================================= */}

        <div className="
          hidden items-center gap-3
          lg:flex
        ">

          {/* WORKING DESKTOP SEARCH */}

          <div className="w-36 xl:w-48">
            <SearchBox />
          </div>


          {/* GET STARTED */}

          <Link
            href="/login"
            className="
              whitespace-nowrap rounded-xl
              bg-gradient-to-r
              from-cyan-500 to-blue-600
              px-5 py-3 text-sm font-bold
              text-white shadow-md
              transition duration-300
              hover:-translate-y-0.5
              hover:shadow-lg
              hover:shadow-blue-500/30
            "
          >
            Login
          </Link>

        </div>


        {/* MOBILE MENU BUTTON */}

        <button
          type="button"
          aria-label={
            mobileMenuOpen ? "Close menu" : "Open menu"
          }
          aria-expanded={mobileMenuOpen}
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="
            flex h-10 w-10 shrink-0
            items-center justify-center
            rounded-lg border
            border-blue-300/30
            text-white transition
            hover:bg-white/10
            lg:hidden
          "
        >

          {mobileMenuOpen ? (
            <X size={25} />
          ) : (
            <Menu size={25} />
          )}

        </button>

      </div>


      {/* ================================= */}
      {/* MOBILE NAVIGATION */}
      {/* ================================= */}

      {mobileMenuOpen && (

        <div className="
          border-t border-blue-300/20
          bg-[#10234f]
          px-5 pb-6 pt-4
          shadow-xl lg:hidden
        ">

          <nav className="flex flex-col gap-2">

            {/* HOME */}

            <Link
              href="/"
              onClick={closeMenu}
              className="
                rounded-lg px-4 py-3
                font-medium text-white
                transition hover:bg-white/10
              "
            >
              Home
            </Link>


            {/* DOCUMENTS */}

            <div>

              <button
                type="button"
                onClick={() => toggleDropdown("documents")}
                className="
                  flex w-full items-center
                  justify-between rounded-lg
                  px-4 py-3 font-medium
                  text-white transition
                  hover:bg-white/10
                "
              >
                Documents

                <ChevronDown
                  size={18}
                  className={`
                    transition-transform
                    ${
                      openDropdown === "documents"
                        ? "rotate-180"
                        : ""
                    }
                  `}
                />

              </button>

              {openDropdown === "documents" && (

                <div className="
                  ml-4 space-y-1
                  border-l-2 border-cyan-400/50
                  pl-3
                ">

                  <Link
                    href="/feature/knowledge-workspace"
                    onClick={closeMenu}
                    className="
                      block rounded-lg px-4 py-2.5
                      text-sm text-blue-100
                      hover:bg-white/10
                    "
                  >
                    Knowledge Workspace
                  </Link>

                  <Link
                    href="/feature/ai-document-chat"
                    onClick={closeMenu}
                    className="
                      block rounded-lg px-4 py-2.5
                      text-sm text-blue-100
                      hover:bg-white/10
                    "
                  >
                    Document Chat
                  </Link>

                </div>

              )}

            </div>


            {/* FEATURES */}

            <div>

              <button
                type="button"
                onClick={() => toggleDropdown("features")}
                className="
                  flex w-full items-center
                  justify-between rounded-lg
                  px-4 py-3 font-medium
                  text-white transition
                  hover:bg-white/10
                "
              >
                Features

                <ChevronDown
                  size={18}
                  className={`
                    transition-transform
                    ${
                      openDropdown === "features"
                        ? "rotate-180"
                        : ""
                    }
                  `}
                />

              </button>

              {openDropdown === "features" && (

                <div className="
                  ml-4 space-y-1
                  border-l-2 border-cyan-400/50
                  pl-3
                ">

                  <Link
                    href="/feature/semantic-search"
                    onClick={closeMenu}
                    className="
                      block rounded-lg px-4 py-2.5
                      text-sm text-blue-100
                      hover:bg-white/10
                    "
                  >
                    Semantic Search
                  </Link>

                  <Link
                    href="/feature/Voice_Image_part"
                    onClick={closeMenu}
                    className="
                      block rounded-lg px-4 py-2.5
                      text-sm text-blue-100
                      hover:bg-white/10
                    "
                  >
                  Image
                  </Link>

                  <Link
                    href="/feature/vector-database"
                    onClick={closeMenu}
                    className="
                      block rounded-lg px-4 py-2.5
                      text-sm text-blue-100
                      hover:bg-white/10
                    "
                  >
                    Vector Database
                  </Link>

                </div>

              )}

            </div>


            {/* SECURITY */}

            <div>

              <button
                type="button"
                onClick={() => toggleDropdown("security")}
                className="
                  flex w-full items-center
                  justify-between rounded-lg
                  px-4 py-3 font-medium
                  text-white transition
                  hover:bg-white/10
                "
              >
                Security

                <ChevronDown
                  size={18}
                  className={`
                    transition-transform
                    ${
                      openDropdown === "security"
                        ? "rotate-180"
                        : ""
                    }
                  `}
                />

              </button>

              {openDropdown === "security" && (

                <div className="
                  ml-4 space-y-1
                  border-l-2 border-cyan-400/50
                  pl-3
                ">

                  <Link
                    href="/feature/Role-Management"
                    onClick={closeMenu}
                    className="
                      block rounded-lg px-4 py-2.5
                      text-sm text-blue-100
                      hover:bg-white/10
                    "
                  >
                    Role Management
                  </Link>

                  <Link
                    href="/feature/global-collaboration"
                    onClick={closeMenu}
                    className="
                      block rounded-lg px-4 py-2.5
                      text-sm text-blue-100
                      hover:bg-white/10
                    "
                  >
                    Global Collaboration
                  </Link>

                </div>

              )}

            </div>


            {/* MOBILE WORKING SEARCH */}

            <div className="relative z-[60] mt-3">
              <SearchBox onNavigate={closeMenu} />
            </div>


            {/* MOBILE GET STARTED */}

            <Link
              href="/login"
              onClick={closeMenu}
              className="
                mt-3 flex items-center
                justify-center rounded-xl
                bg-gradient-to-r
                from-cyan-500 to-blue-600
                px-5 py-3.5 font-bold
                text-white shadow-lg
                transition hover:opacity-90
              "
            >
              Login
            </Link>

          </nav>

        </div>

      )}

    </header>

  );

}
