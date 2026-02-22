import { useState, useCallback } from 'react';
import { Search, Globe, Loader2, ExternalLink, Plus, WifiOff, ChevronRight, ArrowLeft, BookOpen, Package, FileText, ChevronDown, Layers } from 'lucide-react';
import {
  searchAnsibleModules, fetchAnsibleCollectionModules, fetchAnsibleModuleDoc,
  fullTextSearchAnsibleModules,
  searchTerraformProviders, fetchTerraformProviderResources, fetchTerraformResourceDoc,
  fullTextSearchTerraformResources,
  searchPowerShellModules, fetchPowerShellModuleCommands, fetchPowerShellCmdletDoc,
  fullTextSearchPowerShellCmdlets,
} from '../services/onlineModuleService';

const CONFIGS = {
  ansible: { label: 'Ansible Galaxy', placeholder: 'z.B. windows, docker, ldap...', color: 'emerald', itemLabel: 'Module', pkgLabel: 'Collections' },
  opentofu: { label: 'Terraform Registry', placeholder: 'z.B. windows, network, storage...', color: 'purple', itemLabel: 'Ressourcen', pkgLabel: 'Provider' },
  powershell: { label: 'PowerShell Gallery', placeholder: 'z.B. ActiveDirectory, Pester...', color: 'blue', itemLabel: 'Cmdlets', pkgLabel: 'Module' },
};

export default function OnlineSearch({ type, onAddModule }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [flatResults, setFlatResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [isOnline] = useState(navigator.onLine);
  const [searchMode, setSearchMode] = useState('fulltext'); // 'fulltext' | 'browse'

  // Drill-down state
  const [view, setView] = useState('search'); // search | modules | doc
  const [selectedPkg, setSelectedPkg] = useState(null);
  const [subModules, setSubModules] = useState([]);
  const [subLoading, setSubLoading] = useState(false);
  const [docData, setDocData] = useState(null);
  const [docLoading, setDocLoading] = useState(false);
  const [selectedSub, setSelectedSub] = useState(null);
  // For doc view from fulltext — store parent info for doc fetching
  const [docContext, setDocContext] = useState(null);

  const cfg = CONFIGS[type];
  const accent = cfg.color;

  const handleSearch = useCallback(async (e) => {
    e?.preventDefault();
    if (!query.trim() || !isOnline) return;
    setLoading(true);
    setError(null);
    setView('search');
    setFlatResults([]);
    setResults([]);
    try {
      if (searchMode === 'fulltext') {
        let data;
        if (type === 'ansible') data = await fullTextSearchAnsibleModules(query);
        else if (type === 'opentofu') data = await fullTextSearchTerraformResources(query);
        else data = await fullTextSearchPowerShellCmdlets(query);
        setFlatResults(data);
      } else {
        let data;
        if (type === 'ansible') data = await searchAnsibleModules(query);
        else if (type === 'opentofu') data = await searchTerraformProviders(query);
        else data = await searchPowerShellModules(query);
        setResults(data);
        if (type === 'ansible' && data.length === 1 && data[0]._filterModule) {
          drillDown(data[0]);
        }
      }
    } catch (err) {
      setError(err.message || 'Suche fehlgeschlagen');
    } finally {
      setLoading(false);
    }
  }, [query, isOnline, type, searchMode]);

  async function drillDown(pkg) {
    setSelectedPkg(pkg);
    setSubLoading(true);
    setSubModules([]);
    setView('modules');
    try {
      let subs = [];
      if (type === 'ansible') {
        subs = await fetchAnsibleCollectionModules(pkg.namespace, pkg.collection);
        if (pkg._filterModule) {
          const filter = pkg._filterModule.toLowerCase();
          const filtered = subs.filter(s => s.name.toLowerCase().includes(filter));
          if (filtered.length > 0) subs = filtered;
        }
      } else if (type === 'opentofu') {
        subs = await fetchTerraformProviderResources(pkg.namespace, pkg.provider);
      } else {
        subs = await fetchPowerShellModuleCommands(pkg.name);
      }
      setSubModules(subs);
    } catch {
      setSubModules([]);
    } finally {
      setSubLoading(false);
    }
  }

  async function showDoc(sub, parentPkg) {
    setSelectedSub(sub);
    setDocLoading(true);
    setDocData(null);
    setView('doc');
    const pkg = parentPkg || selectedPkg;
    setDocContext(pkg);
    try {
      let doc;
      if (type === 'ansible') {
        const parts = sub.fqcn ? sub.fqcn.split('.') : sub.collection ? sub.collection.split('.').concat(sub.name) : [pkg?.namespace, pkg?.collection, sub.name];
        doc = await fetchAnsibleModuleDoc(parts[0], parts[1], parts[2]);
      } else if (type === 'opentofu') {
        const ns = sub._provider?.namespace || pkg?.namespace;
        const prov = sub._provider?.provider || pkg?.provider;
        doc = await fetchTerraformResourceDoc(ns, prov, sub.slug, sub.docId);
      } else {
        const modName = sub.moduleName || pkg?.name;
        doc = await fetchPowerShellCmdletDoc(modName, sub.name);
      }
      setDocData(doc);
    } catch {
      setDocData({ url: sub.docsUrl || '', params: [], description: 'Dokumentation konnte nicht geladen werden.' });
    } finally {
      setDocLoading(false);
    }
  }

  function handleAddFromDoc() {
    if (!docData || !selectedSub) return;
    const moduleData = {
      id: selectedSub.id || selectedSub.name,
      name: selectedSub.fqcn || selectedSub.name,
      description: docData.description || selectedSub.description || '',
      params: docData.params || [],
      docsUrl: docData.url,
      collection: docContext?.name || selectedSub.collection,
      source: 'online',
    };
    onAddModule?.(moduleData);
  }

  function handleAddDirect(sub) {
    const moduleData = {
      id: sub.id || sub.name,
      name: sub.fqcn || sub.name,
      description: sub.description || '',
      params: [],
      docsUrl: sub.docsUrl || '',
      collection: sub.collection || sub.moduleName || selectedPkg?.name,
      source: 'online',
    };
    onAddModule?.(moduleData);
  }

  function goBack() {
    if (view === 'doc') {
      // If came from fulltext, go back to search; otherwise to modules
      if (searchMode === 'fulltext' && !selectedPkg) setView('search');
      else setView('modules');
    } else {
      setView('search');
    }
  }

  if (!isOnline) {
    return (
      <div className="flex flex-col items-center justify-center py-6 text-gray-500">
        <WifiOff size={20} className="mb-2 opacity-50" />
        <p className="text-xs">Offline — Online-Suche nicht verfügbar</p>
      </div>
    );
  }

  // ── DOC VIEW ──
  if (view === 'doc') {
    return (
      <div className="flex flex-col h-full">
        <button onClick={goBack} className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-gray-200 mb-3 transition-colors">
          <ArrowLeft size={13} /> Zurück
        </button>
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <h4 className="text-sm font-semibold text-gray-200 font-mono">{selectedSub?.fqcn || selectedSub?.name}</h4>
            {selectedSub?.collection && <div className="text-[9px] text-gray-600 mt-0.5">{selectedSub.collection}</div>}
            {docData?.description && <p className="text-[11px] text-gray-400 mt-1 leading-relaxed">{docData.description.slice(0, 300)}</p>}
          </div>
          {docData?.url && (
            <a href={docData.url} target="_blank" rel="noopener noreferrer" className="shrink-0 p-1.5 text-gray-500 hover:text-gray-300 rounded bg-gray-800/50">
              <ExternalLink size={13} />
            </a>
          )}
        </div>

        {docLoading ? (
          <div className="flex items-center justify-center py-8"><Loader2 size={20} className="animate-spin text-gray-500" /></div>
        ) : (
          <>
            {docData?.params?.length > 0 && (
              <div className="mb-3">
                <h5 className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider mb-2">Parameter ({docData.params.length})</h5>
                <div className="space-y-1 max-h-60 overflow-y-auto pr-1">
                  {docData.params.map(p => (
                    <div key={p.name} className="px-2.5 py-1.5 bg-gray-800/40 rounded border border-gray-800 text-[11px]">
                      <span className="font-mono text-gray-200">{p.name}</span>
                      {p.required && <span className="ml-1.5 text-amber-400 text-[9px]">required</span>}
                      {p.type === 'select' && p.options && (
                        <span className="ml-1.5 text-gray-500">[{p.options.slice(0, 5).join(', ')}{p.options.length > 5 ? '...' : ''}]</span>
                      )}
                      {p.description && <div className="text-gray-500 mt-0.5 leading-snug">{p.description.slice(0, 120)}</div>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {onAddModule && (
              <button
                onClick={handleAddFromDoc}
                className={`mt-auto flex items-center justify-center gap-2 w-full py-2.5 rounded-lg text-sm font-medium transition-colors bg-${accent}-600 hover:bg-${accent}-500 text-white`}
              >
                <Plus size={16} />
                Zum Builder hinzufügen {docData?.params?.length ? `(${docData.params.length} Params)` : ''}
              </button>
            )}
          </>
        )}
      </div>
    );
  }

  // ── MODULES VIEW (drill-down from browse mode) ──
  if (view === 'modules') {
    return (
      <div className="flex flex-col h-full">
        <button onClick={() => setView('search')} className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-gray-200 mb-2 transition-colors">
          <ArrowLeft size={13} /> Zurück zur Suche
        </button>
        <div className="mb-3">
          <h4 className="text-sm font-semibold text-gray-200">{selectedPkg?.name}</h4>
          <p className="text-[10px] text-gray-500">{selectedPkg?.description?.slice(0, 100)}</p>
        </div>

        {subLoading ? (
          <div className="flex items-center justify-center py-8"><Loader2 size={20} className="animate-spin text-gray-500" /></div>
        ) : subModules.length === 0 ? (
          <div className="text-center text-gray-500 text-xs py-6">
            <p>Keine {cfg.itemLabel} gefunden.</p>
            {selectedPkg?.docsUrl && (
              <a href={selectedPkg.docsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 mt-2 text-emerald-400 hover:text-emerald-300">
                <ExternalLink size={11} /> Doku öffnen
              </a>
            )}
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto space-y-1 pr-1">
            <div className="text-[10px] text-gray-500 mb-1">{subModules.length} {cfg.itemLabel}</div>
            {subModules.map(sub => (
              <div key={sub.id} className="flex items-center gap-1.5 p-2 rounded-lg bg-gray-800/40 border border-gray-800 hover:border-gray-600 transition-all group">
                <button onClick={() => showDoc(sub)} className="flex-1 min-w-0 text-left">
                  <div className="text-[11px] font-mono text-gray-200 truncate group-hover:text-white">{sub.fqcn || sub.name}</div>
                  {sub.description && <div className="text-[10px] text-gray-500 truncate">{sub.description}</div>}
                </button>
                <button onClick={() => showDoc(sub)} className="p-1 text-gray-600 hover:text-gray-300 shrink-0" title="Dokumentation">
                  <BookOpen size={12} />
                </button>
                {onAddModule && (
                  <button onClick={() => handleAddDirect(sub)} className={`p-1 text-gray-600 hover:text-${accent}-400 shrink-0`} title="Direkt hinzufügen">
                    <Plus size={13} />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ── SEARCH VIEW ──
  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-1.5 mb-2 text-xs text-gray-400">
        <Globe size={12} className={`text-${accent}-400`} />
        <span>{cfg.label}</span>
      </div>

      {/* Search mode toggle */}
      <div className="flex border border-gray-800 rounded-lg mb-2 overflow-hidden">
        <button
          onClick={() => { setSearchMode('fulltext'); setResults([]); setFlatResults([]); }}
          className={`flex-1 flex items-center justify-center gap-1 px-2 py-1.5 text-[10px] font-medium transition-colors ${
            searchMode === 'fulltext' ? `bg-${accent}-500/15 text-${accent}-400 border-r border-gray-800` : 'text-gray-500 hover:text-gray-300 border-r border-gray-800'
          }`}
        >
          <Search size={10} /> Volltext
        </button>
        <button
          onClick={() => { setSearchMode('browse'); setResults([]); setFlatResults([]); }}
          className={`flex-1 flex items-center justify-center gap-1 px-2 py-1.5 text-[10px] font-medium transition-colors ${
            searchMode === 'browse' ? `bg-${accent}-500/15 text-${accent}-400` : 'text-gray-500 hover:text-gray-300'
          }`}
        >
          <Layers size={10} /> {cfg.pkgLabel}
        </button>
      </div>

      <form onSubmit={handleSearch} className="flex gap-1.5 mb-3">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500" />
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={cfg.placeholder}
            className={`w-full bg-gray-800/80 border border-gray-700 rounded-lg pl-8 pr-3 py-1.5 text-xs text-gray-200 focus:border-${accent}-500 outline-none`}
          />
        </div>
        <button
          type="submit"
          disabled={loading || !query.trim()}
          className={`px-3 py-1.5 bg-${accent}-600 hover:bg-${accent}-500 disabled:bg-gray-700 disabled:text-gray-500 text-white text-xs rounded-lg font-medium transition-colors`}
        >
          {loading ? <Loader2 size={14} className="animate-spin" /> : 'Suchen'}
        </button>
      </form>

      {error && (
        <div className="text-xs text-red-400 bg-red-500/10 rounded-lg px-3 py-2 mb-2">{error}</div>
      )}

      {loading && (
        <div className="flex flex-col items-center justify-center py-8 gap-2">
          <Loader2 size={20} className="animate-spin text-gray-500" />
          <span className="text-[10px] text-gray-500">{searchMode === 'fulltext' ? `Durchsuche ${cfg.itemLabel}...` : 'Suche...'}</span>
        </div>
      )}

      {/* Fulltext results — flat list of individual modules/resources/cmdlets */}
      {searchMode === 'fulltext' && flatResults.length > 0 && !loading && (
        <div className="flex-1 overflow-y-auto space-y-1 pr-1">
          <div className="text-[10px] text-gray-500 mb-1">{flatResults.length} {cfg.itemLabel} gefunden</div>
          {flatResults.map(item => (
            <div key={item.id} className="flex items-center gap-1.5 p-2 rounded-lg bg-gray-800/40 border border-gray-800 hover:border-gray-600 transition-all group">
              <button onClick={() => showDoc(item, null)} className="flex-1 min-w-0 text-left">
                <div className="text-[11px] font-mono text-gray-200 truncate group-hover:text-white">{item.fqcn || item.name}</div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  {item.collection && <span className="text-[9px] text-gray-600 bg-gray-800 px-1 py-0.5 rounded">{item.collection}</span>}
                  {item.moduleName && <span className="text-[9px] text-gray-600 bg-gray-800 px-1 py-0.5 rounded">{item.moduleName}</span>}
                  {item._provider && <span className="text-[9px] text-gray-600 bg-gray-800 px-1 py-0.5 rounded">{item._provider.name}</span>}
                  {item.subcategory && <span className="text-[9px] text-gray-600">{item.subcategory}</span>}
                </div>
                {item.description && <div className="text-[10px] text-gray-500 truncate mt-0.5">{item.description}</div>}
              </button>
              <button onClick={() => showDoc(item, null)} className="p-1 text-gray-600 hover:text-gray-300 shrink-0" title="Dokumentation">
                <BookOpen size={12} />
              </button>
              {onAddModule && (
                <button onClick={() => handleAddDirect(item)} className={`p-1 text-gray-600 hover:text-${accent}-400 shrink-0`} title="Direkt hinzufügen">
                  <Plus size={13} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {searchMode === 'fulltext' && flatResults.length === 0 && !loading && !error && (
        <div className="text-center text-gray-600 text-xs py-6">
          Volltextsuche nach {cfg.itemLabel} in Name & Beschreibung
        </div>
      )}

      {/* Browse results — collection/provider/module cards */}
      {searchMode === 'browse' && !loading && (
        <>
          {results.length === 0 && !error && (
            <div className="text-center text-gray-600 text-xs py-6">
              Suche nach {cfg.pkgLabel} im {cfg.label}
            </div>
          )}
          <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
            {results.map(r => (
              <button
                key={r.id}
                onClick={() => drillDown(r)}
                className="w-full p-2.5 rounded-lg bg-gray-800/50 border border-gray-800 hover:border-gray-600 transition-all text-left group"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-gray-200 font-mono truncate group-hover:text-white">{r.name}</div>
                    <div className="text-[10px] text-gray-500 mt-0.5 line-clamp-2">{r.description}</div>
                    <div className="flex items-center gap-2 mt-1">
                      {r.version && <span className="text-[9px] text-gray-600 bg-gray-800 px-1.5 py-0.5 rounded">v{r.version}</span>}
                      <span className={`text-[9px] text-${accent}-400/60`}>Klicken zum Erkunden →</span>
                    </div>
                  </div>
                  <ChevronRight size={14} className="text-gray-600 shrink-0 mt-1 group-hover:text-gray-300" />
                </div>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
