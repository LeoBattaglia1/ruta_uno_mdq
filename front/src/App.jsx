import { useState } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import MainLayout from "./layouts/MainLayout";
import LoginPage from "./pages/LoginPage";
import DashboardPage from "./pages/DashboardPage";
import ViajesPage from "./pages/ViajesPage";
import FlotaPage from "./pages/FlotaPage";
import ChoferesPage from "./pages/ChoferesPage";
import ClientesPage from "./pages/ClientesPage";
import ProveedoresPage from "./pages/ProveedoresPage";
import FinanzasPage from "./pages/FinanzasPage";
import ConfiguracionPage from "./pages/ConfiguracionPage";
// import DatosPage from "./pages/DatosPage";

function leerUsuarioGuardado() {
  try {
    const token = localStorage.getItem("ruta_uno_token");
    const raw = localStorage.getItem("ruta_uno_usuario");
    if (!token || !raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export default function App() {
  const [usuario, setUsuario] = useState(leerUsuarioGuardado);

  const handleLogout = () => {
    localStorage.removeItem("ruta_uno_token");
    localStorage.removeItem("ruta_uno_usuario");
    setUsuario(null);
  };

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={
            usuario ? (
              <Navigate to="/" replace />
            ) : (
              <LoginPage onLoginSuccess={setUsuario} />
            )
          }
        />

        <Route
          path="/"
          element={
            usuario ? (
              <MainLayout usuario={usuario} onLogout={handleLogout} />
            ) : (
              <Navigate to="/login" replace />
            )
          }
        >
          <Route index element={<DashboardPage />} />
          <Route path="viajes" element={<ViajesPage />} />
          <Route path="flota" element={<FlotaPage />} />
          <Route path="choferes" element={<ChoferesPage />} />
          <Route path="clientes" element={<ClientesPage />} />
          <Route
            path="clientes-mapa"
            element={<Navigate to="/clientes" replace />}
          />
          <Route path="proveedores" element={<ProveedoresPage />} />
          <Route path="finanzas" element={<FinanzasPage />} />
          <Route path="configuracion" element={<ConfiguracionPage />} />
          {/* <Route path="datos" element={<DatosPage />} /> */}
        </Route>

        <Route
          path="*"
          element={<Navigate to={usuario ? "/" : "/login"} replace />}
        />
      </Routes>
    </BrowserRouter>
  );
}
