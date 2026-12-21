export default function Encabezado({
  titulo,
  subtitulo = "",
  izquierdaExtra = null,
  acciones = null,
  variante = "finanzas", // 'finanzas' | 'choferes' | 'flota'
}) {
  const gradientes = {
    finanzas: "from-sky-900 via-indigo-900 to-slate-900",
    choferes: "from-sky-900 via-blue-900 to-slate-900",
    flota: "from-slate-900 via-indigo-950 to-sky-950",
  };

  return (
    <div
      className={`rounded-3xl bg-gradient-to-r ${
        gradientes[variante] || gradientes.finanzas
      } px-5 sm:px-6 py-4 text-white shadow-sm flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3`}
    >
      <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
        {izquierdaExtra}
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight shrink-0">
          {titulo}
        </h1>
        {subtitulo && (
          <p className="text-xs text-sky-100/80 truncate">{subtitulo}</p>
        )}
      </div>

      {acciones && (
        <div className="flex flex-wrap items-center gap-2.5 flex-1 lg:flex-initial lg:justify-end">
          {acciones}
        </div>
      )}
    </div>
  );
}
