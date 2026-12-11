import { NavLink } from "react-router-dom";
import { ChevronRight, ChevronLeft, BarChart3 } from "lucide-react";
import { MENU_ITEMS } from "../utils/menuConfig";

export default function Sidebar({ collapsed, setCollapsed }) {
  const items = MENU_ITEMS.some((item) => item.to === "/datos")
    ? MENU_ITEMS
    : [
        ...MENU_ITEMS,
        {
          to: "/datos",
          shortLabel: "Datos",
          icon: BarChart3,
        },
      ];

  return (
    <aside
      className={`relative shrink-0 bg-gradient-to-b from-sky-50/90 via-[#eef7fd] to-[#e2f1fb] border-r border-sky-200/80 transition-all duration-300 ease-in-out z-20 flex flex-col justify-between ${
        collapsed ? "w-[72px]" : "w-64"
      }`}
    >
      <nav className="p-3 flex flex-col gap-2.5 mt-1">
        {items.map(({ to, shortLabel, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            onClick={() => setCollapsed(true)}
            className={({ isActive }) =>
              `group relative flex items-center h-11 rounded-2xl transition-all duration-300 ease-out overflow-visible ${
                collapsed ? "w-11 hover:w-52 hover:z-40" : "w-full"
              } ${
                isActive
                  ? "neuro-btn-active text-white"
                  : "neuro-btn text-slate-600 hover:bg-gradient-to-r hover:from-sky-500 hover:to-blue-600 hover:text-white"
              }`
            }
          >
            {({ isActive }) => (
              <div className="flex items-center w-full h-full px-3 overflow-hidden whitespace-nowrap">
                <Icon
                  className={`w-5 h-5 shrink-0 transition-transform duration-300 group-hover:scale-110 ${
                    isActive
                      ? "text-white"
                      : "text-sky-600 group-hover:text-white"
                  }`}
                />

                <span
                  className={`ml-3 text-sm font-semibold tracking-tight transition-all duration-300 ${
                    collapsed
                      ? "opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0"
                      : "opacity-100 translate-x-0"
                  }`}
                >
                  {shortLabel}
                </span>
              </div>
            )}
          </NavLink>
        ))}
      </nav>

      {/* Botón inferior neumorphic para expandir o contraer */}
      <div className="p-3 border-t border-sky-200/70">
        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          className="neuro-btn w-full h-10 rounded-2xl text-sky-700 hover:text-sky-900 active:scale-[0.98] flex items-center justify-center gap-2 text-xs font-semibold transition cursor-pointer"
        >
          {collapsed ? (
            <ChevronRight className="w-4 h-4" />
          ) : (
            <>
              <ChevronLeft className="w-4 h-4" />
              <span>Contraer menú</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
