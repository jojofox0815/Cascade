import { useState } from 'react';
import { Search, Plus, Package } from 'lucide-react';

export default function ModulePicker({ modules, categories, onAdd, labelKey = 'name', categoryKey = 'category' }) {
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');

  const filtered = modules.filter(m => {
    const matchSearch = !search ||
      m[labelKey].toLowerCase().includes(search.toLowerCase()) ||
      (m.description && m.description.toLowerCase().includes(search.toLowerCase()));
    const matchCat = activeCategory === 'all' || m[categoryKey] === activeCategory;
    return matchSearch && matchCat;
  });

  return (
    <div className="flex flex-col h-full">
      <div className="relative mb-3">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
        <input
          type="text"
          placeholder="Module suchen..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="w-full bg-gray-800/80 border border-gray-700 rounded-lg pl-9 pr-3 py-2 text-sm text-gray-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 outline-none transition-all"
        />
      </div>

      <div className="flex gap-1.5 mb-3 overflow-x-auto pb-1 scrollbar-thin">
        <button
          onClick={() => setActiveCategory('all')}
          className={`px-2.5 py-1 text-xs rounded-full whitespace-nowrap transition-colors ${
            activeCategory === 'all'
              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
              : 'bg-gray-800 text-gray-400 border border-gray-700 hover:text-gray-200'
          }`}
        >
          Alle
        </button>
        {categories.map(cat => (
          <button
            key={cat}
            onClick={() => setActiveCategory(cat)}
            className={`px-2.5 py-1 text-xs rounded-full whitespace-nowrap transition-colors ${
              activeCategory === cat
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                : 'bg-gray-800 text-gray-400 border border-gray-700 hover:text-gray-200'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
        {filtered.length === 0 && (
          <div className="text-center text-gray-500 text-sm py-8">Keine Module gefunden</div>
        )}
        {filtered.map(m => (
          <button
            key={m.id}
            onClick={() => onAdd(m)}
            className="w-full flex items-start gap-3 p-3 rounded-lg bg-gray-800/50 border border-gray-800 hover:border-emerald-500/40 hover:bg-gray-800 transition-all text-left group"
          >
            <Package size={16} className="text-gray-500 mt-0.5 shrink-0 group-hover:text-emerald-400 transition-colors" />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium text-gray-200 font-mono">{m[labelKey]}</div>
              <div className="text-xs text-gray-500 mt-0.5 truncate">{m.description}</div>
            </div>
            <Plus size={16} className="text-gray-600 shrink-0 mt-0.5 group-hover:text-emerald-400 transition-colors" />
          </button>
        ))}
      </div>
    </div>
  );
}
