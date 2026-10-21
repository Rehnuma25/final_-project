"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";


/* ============================================================
   TYPES
============================================================ */

type UserRole = "manager" | "admin";

type MenuItem = {
  name: string;
  path: string;
  roles?: UserRole[];
};

type MenuSection = {
  title: string;
  items: MenuItem[];
};


/* ============================================================
   SIDEBAR MENU
============================================================ */

const menuSections: MenuSection[] = [

  /* ==========================================================
     MAIN
  ========================================================== */

  {
    title: "",
    items: [
      {
        name: "Dashboard",
        path: "/dashboard",
      },
    ],
  },


  /* ==========================================================
     INVESTIGATION
  ========================================================== */

  {
    title: "INVESTIGATION",
    items: [
      {
        name: "Investigations",
        path: "/investigations",
      },

      {
        name: "Documents",
        path: "/documents",
      },

      {
        name: "Evidence Center",
        path: "/evidence",
      },
    ],
  },


  /* ==========================================================
     AI WORKSPACE
  ========================================================== */

  {
    title: "AI WORKSPACE",
    items: [
      {
        name: "Chat Workspace",
        path: "/ai-workspace",
      },

      {
        name: "Knowledge Base",
        path: "/knowledge",
      },
    ],
  },


  /* ==========================================================
     INSIGHTS
  ========================================================== */

  {
    title: "INSIGHTS",
    items: [
      {
        name: "Analytics",
        path: "/analytics",
      },
    ],
  },


  /* ==========================================================
     TRUST & SECURITY
  ========================================================== */

  {
    title: "TRUST & SECURITY",
    items: [
      {
        name: "Security Center",
        path: "/security",
      },

      {
        name: "Audit Log",
        path: "/audit-log",
      },

      {
        name: "Governance",
        path: "/governance",
      },
    ],
  },


  /* ==========================================================
     ADMINISTRATION
     ONLY ADMIN CAN SEE THESE
  ========================================================== */

  {
    title: "ADMINISTRATION",
    items: [
      {
        name: "User Management",
        path: "/admin/users",
        roles: ["admin"],
      },

      {
        name: "Role & Permissions",
        path: "/admin/permissions",
        roles: ["admin"],
      },

      {
        name: "System Configuration",
        path: "/admin/system",
        roles: ["admin"],
      },
    ],
  },


  /* ==========================================================
     SYSTEM
  ========================================================== */

  {
    title: "SYSTEM",
    items: [
      {
        name: "Settings",
        path: "/settings",
      },
    ],
  },

];


/* ============================================================
   SIDEBAR COMPONENT
============================================================ */

export default function Sidebar() {

  const pathname = usePathname();

  const [role, setRole] = useState<UserRole>("manager");


  /* ==========================================================
     LOAD USER ROLE
  ========================================================== */

  useEffect(() => {

    const savedRole = localStorage.getItem("role");

    if (
      savedRole === "manager" ||
      savedRole === "admin"
    ) {
      setRole(savedRole);
    }

  }, []);


  /* ==========================================================
     RENDER
  ========================================================== */

  return (

    <aside
      className="
        flex
        h-screen
        w-72
        shrink-0
        flex-col
        border-r
        border-blue-100
        bg-[#3d73ea]
        text-white
      "
    >


      {/* ======================================================
          BRAND
      ======================================================= */}

      <div className="border-b border-white/15 px-6 py-6">

        <Link
          href="/dashboard"
          className="block"
        >

          <h1 className="text-xl font-bold tracking-tight">
            Financial Investigation
          </h1>

          <p className="mt-1 text-xs text-blue-100">
            Evidence Intelligence Platform
          </p>

        </Link>

      </div>


      {/* ======================================================
          NAVIGATION
      ======================================================= */}

      <nav className="flex-1 overflow-y-auto px-4 py-5">

        <div className="space-y-6">

          {menuSections.map((section, sectionIndex) => {

            /* ==================================================
               FILTER ITEMS BASED ON ROLE
            ================================================== */

            const visibleItems = section.items.filter(
              (item) => {

                /*
                  যদি roles না থাকে,
                  তাহলে Manager + Admin দুইজনই দেখতে পারবে।
                */

                if (!item.roles) {
                  return true;
                }


                /*
                  roles থাকলে শুধুমাত্র
                  allowed role দেখতে পারবে।
                */

                return item.roles.includes(role);

              }
            );


            /* ==================================================
               HIDE EMPTY SECTIONS
            ================================================== */

            if (visibleItems.length === 0) {
              return null;
            }


            return (

              <div
                key={`${section.title}-${sectionIndex}`}
              >


                {/* ==================================================
                    SECTION TITLE
                ================================================== */}

                {section.title && (

                  <p
                    className="
                      mb-2
                      px-3
                      text-[10px]
                      font-semibold
                      tracking-[0.16em]
                      text-blue-100/70
                    "
                  >
                    {section.title}
                  </p>

                )}


                {/* ==================================================
                    MENU ITEMS
                ================================================== */}

                <div className="space-y-1">

                  {visibleItems.map((item) => {

                    const isActive =
                      pathname === item.path ||
                      pathname.startsWith(
                        `${item.path}/`
                      );


                    return (

                      <Link
                        key={item.path}
                        href={item.path}
                        className={`
                          block
                          rounded-xl
                          px-4
                          py-3
                          text-sm
                          font-medium
                          transition-all
                          duration-200

                          ${
                            isActive
                              ? `
                                bg-white
                                text-[#2563eb]
                                shadow-sm
                              `
                              : `
                                text-white/90
                                hover:bg-white/10
                                hover:text-white
                              `
                          }
                        `}
                      >

                        {item.name}

                      </Link>

                    );

                  })}

                </div>

              </div>

            );

          })}

        </div>

      </nav>


      {/* ======================================================
          USER ROLE
      ======================================================= */}

      <div className="border-t border-white/15 p-4">

        <div
          className="
            rounded-xl
            bg-white/10
            px-4
            py-3
          "
        >

          <p className="text-sm font-semibold">

            {role === "admin"
              ? "Administrator"
              : "Manager"}

          </p>


          <p className="mt-1 text-xs text-blue-100">

            {role === "admin"
              ? "System Administrator"
              : "Investigation Manager"}

          </p>

        </div>

      </div>

    </aside>

  );
}