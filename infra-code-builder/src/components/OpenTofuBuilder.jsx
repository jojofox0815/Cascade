import { useState, useEffect, useRef, useCallback } from 'react';
import { opentofuProviders, opentofuResources, opentofuResourceCategories } from '../data/opentofuModules';
import { generateOpenTofuConfig } from '../generators/opentofuGenerator';
import ModulePicker from './ModulePicker';
import ParamEditor from './ParamEditor';
import CodePreview from './CodePreview';
import OnlineSearch from './OnlineSearch';
import { Trash2, ChevronDown, ChevronRight, Settings, Plus, Server, Globe, Package } from 'lucide-react';
import { parseOpenTofuCode } from '../parsers/opentofuParser';

export default function OpenTofuBuilder() {
  const [selectedProviders, setSelectedProviders] = useState([]);
  const [resources, setResources] = useState([]);
  const [selectedResource, setSelectedResource] = useState(null);
  const [variables, setVariables] = useState([]);
  const [outputs, setOutputs] = useState([]);
  const [showConfig, setShowConfig] = useState(true);
  const [backend, setBackend] = useState({ type: '', config: {} });
  const [pickerTab, setPickerTab] = useState('offline');
  const [files, setFiles] = useState({});
  const skipRegenRef = useRef(false);
  const [importToast, setImportToast] = useState(null);

  const availableResources = opentofuResources.filter(r =>
    selectedProviders.some(sp => sp.id === r.provider)
  );
  const availableCategories = [...new Set(availableResources.map(r => r.category))];

  useEffect(() => {
    if (skipRegenRef.current) return;
    regenerate();
  }, [selectedProviders, resources, variables, outputs, backend]);

  function regenerate() {
    const config = {
      providers: selectedProviders.map(sp => ({
        ...sp,
        configValues: sp.configValues || [],
      })),
      resources: resources.map(r => ({
        resourceType: r.def.name,
        localName: r.localName,
        params: r.params,
      })),
      variables,
      outputs,
      backend: backend.type ? backend : null,
    };
    const generated = generateOpenTofuConfig(config);
    setFiles(generated);
  }

  function toggleProvider(provider) {
    const exists = selectedProviders.find(p => p.id === provider.id);
    if (exists) {
      setSelectedProviders(selectedProviders.filter(p => p.id !== provider.id));
      setResources(resources.filter(r => r.def.provider !== provider.id));
    } else {
      setSelectedProviders([...selectedProviders, { ...provider, configValues: provider.configParams.map(cp => ({ name: cp.name, value: cp.default || '' })) }]);
    }
  }

  function updateProviderConfig(providerId, paramName, value) {
    setSelectedProviders(selectedProviders.map(sp => {
      if (sp.id !== providerId) return sp;
      return {
        ...sp,
        configValues: sp.configValues.map(cv =>
          cv.name === paramName ? { ...cv, value } : cv
        ),
      };
    }));
  }

  function addResource(def) {
    const defaults = {};
    (def.params || []).forEach(p => {
      if (p.default !== undefined) defaults[p.name] = p.default;
    });
    const newRes = {
      id: Date.now().toString(),
      def,
      localName: def.name.replace(/^(aws_|azurerm_|google_|kubernetes_|docker_)/, '').replace(/[^a-z0-9_]/g, '_'),
      params: defaults,
    };
    setResources([...resources, newRes]);
    setSelectedResource(newRes.id);
  }

  function addOnlineResource(moduleData) {
    const def = {
      id: moduleData.id,
      name: moduleData.name,
      description: moduleData.description || moduleData.name,
      params: (moduleData.params || []).map(p => ({
        name: p.name,
        type: p.type || 'text',
        required: p.required || false,
        options: p.options,
        default: p.default,
        description: p.description || '',
      })),
      docsUrl: moduleData.docsUrl,
      source: 'online',
    };
    addResource(def);
  }

  function updateResource(id, updates) {
    setResources(resources.map(r => r.id === id ? { ...r, ...updates } : r));
  }

  const handleImportCode = useCallback((importData) => {
    try {
      const raw = importData?.data !== undefined ? importData.data : importData;
      if (!raw) {
        setImportToast({ type: 'error', msg: 'Kein Code zum Importieren' });
        return;
      }
      const result = parseOpenTofuCode(raw);
      if (!result) {
        setImportToast({ type: 'error', msg: 'Code konnte nicht geparst werden' });
        return;
      }
      skipRegenRef.current = false;
      if (result.providers && result.providers.length > 0) {
        setSelectedProviders(result.providers.map(p => ({
          ...p,
          configParams: (p.configValues || []).map(cv => ({ name: cv.name, type: 'text', description: '' })),
          configValues: p.configValues || [],
        })));
      }
      if (result.resources) setResources(result.resources);
      if (result.variables) setVariables(result.variables);
      if (result.outputs) setOutputs(result.outputs);
      if (result.backend && result.backend.type) setBackend(result.backend);
      setSelectedResource(null);
      setImportToast({ type: 'success', msg: `${result.resources?.length || 0} Resources, ${result.variables?.length || 0} Variablen importiert` });
    } catch (e) {
      console.error('[TofuImport] error:', e);
      setImportToast({ type: 'error', msg: `Fehler: ${e.message}` });
    }
  }, []);

  useEffect(() => {
    if (!importToast) return;
    const t = setTimeout(() => setImportToast(null), 4000);
    return () => clearTimeout(t);
  }, [importToast]);

  function removeResource(id) {
    setResources(resources.filter(r => r.id !== id));
    if (selectedResource === id) setSelectedResource(null);
  }

  const selectedRes = resources.find(r => r.id === selectedResource);

  return (
    <div className="flex h-full gap-0">
      {/* Left: Provider & Resource Picker */}
      <div className="w-72 shrink-0 border-r border-gray-800 flex flex-col bg-gray-900/30 overflow-y-auto">
        <div className="flex border-b border-gray-800 shrink-0">
          <button onClick={() => setPickerTab('offline')} className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium transition-colors ${ pickerTab === 'offline' ? 'text-purple-400 border-b-2 border-purple-400' : 'text-gray-500 hover:text-gray-300' }`}>
            <Package size={13} /> Lokal
          </button>
          <button onClick={() => setPickerTab('online')} className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium transition-colors ${ pickerTab === 'online' ? 'text-purple-400 border-b-2 border-purple-400' : 'text-gray-500 hover:text-gray-300' }`}>
            <Globe size={13} /> Online
          </button>
        </div>

        {pickerTab === 'online' ? (
          <div className="flex-1 p-4 overflow-y-auto"><OnlineSearch type="opentofu" onAddModule={addOnlineResource} /></div>
        ) : (<>
        {/* Providers */}
        <div className="p-4 border-b border-gray-800">
          <h3 className="text-sm font-semibold text-gray-300 mb-3">Provider</h3>
          <div className="space-y-1.5">
            {opentofuProviders.map(p => {
              const isSelected = selectedProviders.some(sp => sp.id === p.id);
              return (
                <button
                  key={p.id}
                  onClick={() => toggleProvider(p)}
                  className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left transition-all text-sm ${
                    isSelected
                      ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
                      : 'bg-gray-800/50 border border-gray-800 text-gray-400 hover:border-gray-600'
                  }`}
                >
                  <Server size={14} />
                  <span className="font-medium">{p.name}</span>
                  <span className="text-[10px] text-gray-500 ml-auto">{p.source}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Resources */}
        <div className="flex-1 p-4">
          <h3 className="text-sm font-semibold text-gray-300 mb-3">Ressourcen</h3>
          {selectedProviders.length === 0 ? (
            <p className="text-xs text-gray-500">Wähle zuerst einen Provider aus</p>
          ) : (
            <ModulePicker
              modules={availableResources}
              categories={availableCategories}
              onAdd={addResource}
            />
          )}
        </div>
        </>)}
      </div>

      {/* Center: Resource list + config */}
      <div className="w-80 shrink-0 border-r border-gray-800 flex flex-col bg-gray-900/20">
        {/* Config */}
        <div className="border-b border-gray-800">
          <button
            onClick={() => setShowConfig(!showConfig)}
            className="w-full flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-gray-400 hover:text-gray-200 transition-colors"
          >
            <Settings size={14} />
            <span>Provider-Konfiguration</span>
            {showConfig ? <ChevronDown size={14} className="ml-auto" /> : <ChevronRight size={14} className="ml-auto" />}
          </button>
          {showConfig && (
            <div className="px-4 pb-3 space-y-3">
              {selectedProviders.map(sp => (
                <div key={sp.id} className="space-y-2">
                  <span className="text-xs font-medium text-emerald-400">{sp.name}</span>
                  {sp.configParams.filter(cp => !cp.hidden).map(cp => (
                    <div key={cp.name}>
                      <label className="text-[10px] text-gray-500">{cp.name}</label>
                      <input
                        value={sp.configValues?.find(cv => cv.name === cp.name)?.value || ''}
                        onChange={e => updateProviderConfig(sp.id, cp.name, e.target.value)}
                        placeholder={cp.description}
                        className="w-full bg-gray-800/80 border border-gray-700 rounded px-2 py-1 text-xs text-gray-200 font-mono focus:border-emerald-500 outline-none mt-0.5"
                      />
                    </div>
                  ))}
                </div>
              ))}

              {/* Backend */}
              <div className="pt-2 border-t border-gray-700/50">
                <span className="text-xs text-gray-400">Backend</span>
                <select
                  value={backend.type}
                  onChange={e => setBackend({ type: e.target.value, config: {} })}
                  className="w-full bg-gray-800/80 border border-gray-700 rounded px-2 py-1 text-xs text-gray-200 focus:border-emerald-500 outline-none mt-1"
                >
                  <option value="">Kein Backend (lokal)</option>
                  <option value="s3">S3</option>
                  <option value="azurerm">Azure Blob</option>
                  <option value="gcs">GCS</option>
                  <option value="consul">Consul</option>
                </select>
              </div>

              {/* Variables */}
              <div className="pt-2 border-t border-gray-700/50">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-gray-400">Variablen</span>
                  <button
                    onClick={() => setVariables([...variables, { name: '', type: 'string', description: '', default: '' }])}
                    className="text-emerald-400 hover:text-emerald-300"
                  >
                    <Plus size={14} />
                  </button>
                </div>
                {variables.map((v, i) => (
                  <div key={i} className="flex gap-1 mb-1.5 items-center">
                    <input
                      placeholder="name"
                      value={v.name}
                      onChange={e => { const nv = [...variables]; nv[i] = { ...nv[i], name: e.target.value }; setVariables(nv); }}
                      className="flex-1 bg-gray-800/80 border border-gray-700 rounded px-2 py-1 text-xs text-gray-200 font-mono focus:border-emerald-500 outline-none"
                    />
                    <select
                      value={v.type}
                      onChange={e => { const nv = [...variables]; nv[i] = { ...nv[i], type: e.target.value }; setVariables(nv); }}
                      className="bg-gray-800/80 border border-gray-700 rounded px-1 py-1 text-[10px] text-gray-300 focus:border-emerald-500 outline-none"
                    >
                      <option value="string">string</option>
                      <option value="number">number</option>
                      <option value="bool">bool</option>
                      <option value="list(string)">list</option>
                      <option value="map(string)">map</option>
                    </select>
                    <button onClick={() => setVariables(variables.filter((_, j) => j !== i))} className="text-gray-600 hover:text-red-400">
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>

              {/* Outputs */}
              <div className="pt-2 border-t border-gray-700/50">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-gray-400">Outputs</span>
                  <button
                    onClick={() => setOutputs([...outputs, { name: '', value: '', description: '' }])}
                    className="text-emerald-400 hover:text-emerald-300"
                  >
                    <Plus size={14} />
                  </button>
                </div>
                {outputs.map((o, i) => (
                  <div key={i} className="flex gap-1 mb-1.5 items-center">
                    <input
                      placeholder="name"
                      value={o.name}
                      onChange={e => { const no = [...outputs]; no[i] = { ...no[i], name: e.target.value }; setOutputs(no); }}
                      className="flex-1 bg-gray-800/80 border border-gray-700 rounded px-2 py-1 text-xs text-gray-200 font-mono focus:border-emerald-500 outline-none"
                    />
                    <input
                      placeholder="value"
                      value={o.value}
                      onChange={e => { const no = [...outputs]; no[i] = { ...no[i], value: e.target.value }; setOutputs(no); }}
                      className="flex-1 bg-gray-800/80 border border-gray-700 rounded px-2 py-1 text-xs text-gray-200 font-mono focus:border-emerald-500 outline-none"
                    />
                    <button onClick={() => setOutputs(outputs.filter((_, j) => j !== i))} className="text-gray-600 hover:text-red-400">
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Resource list */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {resources.length === 0 && (
            <div className="text-center text-gray-600 text-xs py-8">
              Wähle links Ressourcen aus
            </div>
          )}
          {resources.map(r => (
            <div
              key={r.id}
              onClick={() => setSelectedResource(r.id)}
              className={`flex items-center gap-2 px-3 py-2.5 rounded-lg cursor-pointer transition-all ${
                selectedResource === r.id
                  ? 'bg-emerald-500/10 border border-emerald-500/30'
                  : 'bg-gray-800/30 border border-transparent hover:border-gray-700'
              }`}
            >
              <div className="flex-1 min-w-0">
                <div className="text-xs font-medium text-gray-200 font-mono">{r.def.name}.{r.localName}</div>
                <div className="text-[10px] text-gray-500">{r.def.description}</div>
              </div>
              <button
                onClick={e => { e.stopPropagation(); removeResource(r.id); }}
                className="text-gray-600 hover:text-red-400 shrink-0"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Resource detail editor */}
      {selectedRes && (
        <div className="w-80 shrink-0 border-r border-gray-800 flex flex-col bg-gray-900/10 overflow-y-auto p-4">
          <div className="flex items-start justify-between gap-2 mb-1">
            <h3 className="text-sm font-semibold text-gray-300 font-mono">{selectedRes.def.name}</h3>
            {selectedRes.def.docsUrl && (
              <a href={selectedRes.def.docsUrl} target="_blank" rel="noopener noreferrer" className="shrink-0 flex items-center gap-1 text-[10px] text-purple-400 hover:text-purple-300 bg-purple-500/10 px-2 py-0.5 rounded">
                Docs ↗
              </a>
            )}
          </div>
          <p className="text-xs text-gray-500 mb-1">{selectedRes.def.description}</p>
          {selectedRes.def.source === 'online' && (
            <div className="text-[10px] text-amber-400/70 bg-amber-500/5 border border-amber-500/20 rounded px-2 py-1 mb-3">Online-Ressource</div>
          )}

          <div className="mb-4">
            <label className="text-xs font-medium text-gray-300 mb-1 block">Lokaler Name</label>
            <input
              value={selectedRes.localName}
              onChange={e => updateResource(selectedRes.id, { localName: e.target.value })}
              className="w-full bg-gray-800/80 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 font-mono focus:border-emerald-500 outline-none"
            />
          </div>

          <h4 className="text-xs font-semibold text-gray-400 mb-2 uppercase tracking-wider">Parameter</h4>
          <ParamEditor
            params={selectedRes.def.params}
            values={selectedRes.params}
            onChange={params => updateResource(selectedRes.id, { params })}
          />
        </div>
      )}

      {/* Right: Code Preview */}
      <div className="flex-1 min-w-0 bg-gray-950">
        {importToast && (
          <div className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-lg shadow-lg border text-sm font-medium ${importToast.type === 'success' ? 'bg-emerald-900/90 border-emerald-500/30 text-emerald-200' : 'bg-red-900/90 border-red-500/30 text-red-200'}`}>
            {importToast.type === 'success' ? '\u2705 ' : '\u274c '}{importToast.msg}
          </div>
        )}
        <CodePreview files={files} onFileChange={(fname, content) => { skipRegenRef.current = true; setFiles(prev => ({ ...prev, [fname]: content })); }} onRegenerate={() => { skipRegenRef.current = false; regenerate(); }} onImportCode={handleImportCode} />
      </div>
    </div>
  );
}
