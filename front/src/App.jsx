import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import MainLayout from "./layouts/MainLayout";
import DashboardPage from "./pages/DashboardPage";
import ViajesPage from "./pages/ViajesPage";
import FlotaPage from "./pages/FlotaPage";
import ChoferesPage from "./pages/ChoferesPage";
import ClientesPage from "./pages/ClientesPage";
import MapaPage from "./pages/MapaPage";
import ProveedoresPage from "./pages/ProveedoresPage";
import FinanzasPage from "./pages/FinanzasPage";
import DatosPage from "./pages/DatosPage";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<MainLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="viajes" element={<ViajesPage />} />
          <Route path="flota" element={<FlotaPage />} />
          <Route path="choferes" element={<ChoferesPage />} />
          <Route path="clientes" element={<ClientesPage />} />
          <Route path="mapa" element={<MapaPage />} />
          <Route
            path="clientes-mapa"
            element={<Navigate to="/clientes" replace />}
          />
          <Route path="proveedores" element={<ProveedoresPage />} />
          <Route path="finanzas" element={<FinanzasPage />} />
          <Route path="datos" element={<DatosPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
