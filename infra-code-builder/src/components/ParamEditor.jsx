import { Info } from 'lucide-react';

export default function ParamEditor({ params, values, onChange }) {
  if (!params || params.length === 0) return null;

  function handleChange(name, value) {
    onChange({ ...values, [name]: value });
  }

  return (
    <div className="space-y-3">
      {params.filter(p => !p.hidden).map(p => (
        <div key={p.name} className="group">
          <label className="flex items-center gap-2 text-xs font-medium text-gray-300 mb-1">
            {p.name}
            {p.required && <span className="text-amber-400 text-[10px]">erforderlich</span>}
            {p.description && (
              <span className="relative">
                <Info size={12} className="text-gray-500 cursor-help" />
                <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 px-2 py-1 bg-gray-800 text-gray-300 text-[10px] rounded whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50 border border-gray-700">
                  {p.description}
                </span>
              </span>
            )}
          </label>

          {p.type === 'select' ? (
            <select
              value={values[p.name] ?? p.default ?? ''}
              onChange={e => handleChange(p.name, e.target.value)}
              className="w-full bg-gray-800/80 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 outline-none transition-all"
            >
              <option value="">-- Auswählen --</option>
              {p.options.map(o => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
          ) : p.type === 'bool' ? (
            <button
              type="button"
              onClick={() => handleChange(p.name, values[p.name] === true ? false : true)}
              className={`relative w-11 h-6 rounded-full transition-colors ${
                values[p.name] === true ? 'bg-emerald-500' : 'bg-gray-700'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                  values[p.name] === true ? 'translate-x-5' : ''
                }`}
              />
            </button>
          ) : p.type === 'textarea' ? (
            <textarea
              value={values[p.name] ?? p.default ?? ''}
              onChange={e => handleChange(p.name, e.target.value)}
              placeholder={p.description}
              rows={4}
              className="w-full bg-gray-800/80 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 font-mono focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 outline-none transition-all resize-y"
            />
          ) : (
            <input
              type="text"
              value={values[p.name] ?? p.default ?? ''}
              onChange={e => handleChange(p.name, e.target.value)}
              placeholder={p.description}
              className="w-full bg-gray-800/80 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 outline-none transition-all"
            />
          )}
        </div>
      ))}
    </div>
  );
}
