import {
  LayoutDashboard,
  Route,
  Truck,
  Users,
  Building2,
  MapPin,
  Store,
  Wallet,
  BarChart3,
} from "lucide-react";

export const MENU_ITEMS = [
  {
    to: "/",
    label: "Panel Principal",
    shortLabel: "Panel",
    icon: LayoutDashboard,
  },
  {
    to: "/viajes",
    label: "Gestión de Viajes",
    shortLabel: "Viajes",
    icon: Route,
  },
  {
    to: "/flota",
    label: "Flota y Mantenimiento",
    shortLabel: "Flota",
    icon: Truck,
  },
  {
    to: "/choferes",
    label: "Choferes y Novedades",
    shortLabel: "Choferes",
    icon: Users,
  },
  {
    to: "/clientes",
    label: "Clientes y Estaciones",
    shortLabel: "Clientes",
    icon: Building2,
  },
  {
    to: "/mapa",
    label: "Mapa y Ubicaciones",
    shortLabel: "Mapa",
    icon: MapPin,
  },
  {
    to: "/proveedores",
    label: "Proveedores y Talleres",
    shortLabel: "Proveedores",
    icon: Store,
  },
  {
    to: "/finanzas",
    label: "Facturación y Caja",
    shortLabel: "Caja y Facturas",
    icon: Wallet,
  },
  {
    to: "/datos",
    label: "Datos e Informes",
    shortLabel: "Datos",
    icon: BarChart3,
  },
];
