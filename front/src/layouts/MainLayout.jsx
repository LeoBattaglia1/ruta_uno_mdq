import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Header from "../components/Header";
import Sidebar from "../components/Sidebar";

export default function MainLayout({ usuario, onLogout }) {
  const { pathname } = useLocation();
  const esInicio = pathname === "/";
  const [collapsed, setCollapsed] = useState(!esInicio);

  useEffect(() => {
    setCollapsed(!esInicio);
  }, [esInicio]);

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-sky-50/70 via-white to-slate-100 text-slate-800">
      <Header
        usuario={usuario}
        onLogout={onLogout}
        onToggleSidebar={() => setCollapsed((prev) => !prev)}
      />

      <div className="flex flex-1 min-h-0">
        <Sidebar collapsed={collapsed} setCollapsed={setCollapsed} />

        <main className="flex-1 p-5 lg:p-7 overflow-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
