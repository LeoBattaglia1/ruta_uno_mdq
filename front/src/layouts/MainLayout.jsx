import { useState } from "react";
import { Outlet } from "react-router-dom";
import Header from "../components/Header";
import Sidebar from "../components/Sidebar";
import UsuarioModal from "../components/UsuarioModal";

export default function MainLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [usuario, setUsuario] = useState(() => {
    const saved = localStorage.getItem("usuario_ruta_uno");
    return saved
      ? JSON.parse(saved)
      : {
          nombre: "Administrador",
          mail: "admin@rutaunomdq.com",
          rol: "Administración",
        };
  });

  const handleSaveUsuario = (nuevoUsuario) => {
    setUsuario(nuevoUsuario);
    localStorage.setItem("usuario_ruta_uno", JSON.stringify(nuevoUsuario));
  };

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-sky-50/70 via-white to-slate-100 text-slate-800">
      <Header
        usuario={usuario}
        onOpenUserModal={() => setModalOpen(true)}
        onToggleSidebar={() => setCollapsed((prev) => !prev)}
      />

      <div className="flex flex-1 min-h-0">
        <Sidebar collapsed={collapsed} setCollapsed={setCollapsed} />

        <main className="flex-1 p-5 lg:p-7 overflow-auto">
          <Outlet />
        </main>
      </div>
      <UsuarioModal
        key={`${modalOpen}-${usuario.nombre}-${usuario.mail}-${usuario.rol}`}
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        usuario={usuario}
        onSave={handleSaveUsuario}
      />
    </div>
  );
}
