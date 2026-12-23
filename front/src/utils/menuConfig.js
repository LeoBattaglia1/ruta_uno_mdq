import {
  Home,
  Route,
  Truck,
  Users,
  Building2,
  Package,
  Wallet,
  Settings,
  BarChart3,
} from "lucide-react";

export const MENU_ITEMS = [
  { to: "/", label: "Inicio", shortLabel: "Inicio", icon: Home },
  { to: "/viajes", label: "Viajes", shortLabel: "Viajes", icon: Route },
  { to: "/flota", label: "Flota", shortLabel: "Flota", icon: Truck },
  { to: "/choferes", label: "Choferes", shortLabel: "Choferes", icon: Users },
  {
    to: "/clientes",
    label: "Clientes",
    shortLabel: "Clientes",
    icon: Building2,
  },
  {
    to: "/proveedores",
    label: "Proveedores",
    shortLabel: "Proveedores",
    icon: Package,
  },
  { to: "/finanzas", label: "Finanzas", shortLabel: "Finanzas", icon: Wallet },
  { to: "/datos", label: "Datos", shortLabel: "Datos", icon: BarChart3 },
  {
    to: "/configuracion",
    label: "Configuración",
    shortLabel: "Configuración",
    icon: Settings,
  },
];
