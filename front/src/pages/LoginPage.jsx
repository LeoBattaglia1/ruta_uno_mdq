import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Truck, Lock, User, LogIn, Eye, EyeOff } from "lucide-react";
import { apiRequest } from "../api/client";

export default function LoginPage({ onLoginSuccess }) {
  const navigate = useNavigate();
  const [usuario, setUsuario] = useState("");
  const [password, setPassword] = useState("");
  const [mostrarPass, setMostrarPass] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [logoError, setLogoError] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setCargando(true);

    try {
      const data = await apiRequest("/auth/login", {
        method: "POST",
        body: JSON.stringify({ usuario: usuario.trim(), password }),
      });

      localStorage.setItem("ruta_uno_token", data.token);
      localStorage.setItem("ruta_uno_usuario", JSON.stringify(data.usuario));
      onLoginSuccess?.(data.usuario);
      navigate("/", { replace: true });
    } catch (err) {
      setError(err.message || "No se pudo iniciar sesión");
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-gradient-to-br from-sky-100 via-sky-50 to-white flex items-center justify-center p-4 overflow-hidden">
      <div className="w-full max-w-md bg-white/95 backdrop-blur-xs rounded-3xl border border-sky-200/90 shadow-xl p-7 sm:p-8 space-y-6 relative z-10">
        {/* Cabecera */}
        <div className="flex flex-col items-center text-center space-y-2">
          {!logoError ? (
            <img
              src="/logo-ruta-uno.png"
              alt="Logística Ruta Uno MDQ"
              onError={() => setLogoError(true)}
              className="h-14 w-auto object-contain"
            />
          ) : (
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-sky-500 to-blue-700 text-white flex items-center justify-center shadow-md">
              <Truck className="w-7 h-7" />
            </div>
          )}

          <div>
            <h1 className="text-xl font-bold text-slate-800 tracking-tight">
              Ruta Uno MDQ
            </h1>
            <p className="text-xs text-slate-500">
              Ingresá tus credenciales para acceder al sistema
            </p>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 text-center">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Usuario
            </label>
            <div className="relative flex items-center">
              <User className="w-4 h-4 text-sky-600 absolute left-3.5 pointer-events-none" />
              <input
                type="text"
                required
                autoFocus
                autoComplete="username"
                placeholder="Ingresá tu usuario"
                value={usuario}
                onChange={(e) => setUsuario(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Contraseña
            </label>
            <div className="relative flex items-center">
              <Lock className="w-4 h-4 text-sky-600 absolute left-3.5 pointer-events-none" />
              <input
                type={mostrarPass ? "text" : "password"}
                required
                autoComplete="current-password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-10 py-2.5 rounded-2xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
              />
              <button
                type="button"
                onClick={() => setMostrarPass((v) => !v)}
                className="absolute right-3 text-slate-400 hover:text-slate-600 cursor-pointer"
                tabIndex={-1}
              >
                {mostrarPass ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={cargando}
            className="neuro-btn-active w-full flex items-center justify-center gap-2 py-2.5 rounded-2xl text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            {cargando ? "Ingresando..." : "Ingresar"}
          </button>
        </form>
      </div>

      {/* Marca de agua sutil */}
      <img
        src="/logoLB.png"
        alt=""
        onError={(e) => {
          e.currentTarget.style.display = "none";
        }}
        className="pointer-events-none select-none fixed bottom-4 right-4 h-9 w-auto opacity-35"
      />
    </div>
  );
}
