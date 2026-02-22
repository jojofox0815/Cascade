import { useState, useEffect, useRef, useCallback } from 'react';
import { powershellModules, powershellCategories } from '../data/powershellModules';
import { generatePowerShellScript } from '../generators/powershellGenerator';
import ParamEditor from './ParamEditor';
import CodePreview from './CodePreview';
import OnlineSearch from './OnlineSearch';
import { Trash2, ChevronDown, ChevronRight, Settings, Plus, Search, Package, Terminal, Globe, Repeat, GitBranch, ShieldAlert, CornerDownRight } from 'lucide-react';
import { parsePowerShellCode } from '../parsers/powershellParser';

export default function PowerShellBuilder() {
  const [cmdlets, setCmdlets] = useState([]);
  const [selectedCmdlet, setSelectedCmdlet] = useState(null);
  const [showConfig, setShowConfig] = useState(true);
  const [scriptConfig, setScriptConfig] = useState({
    scriptName: 'MyScript',
    description: 'Auto-generated PowerShell script',
    requiresAdmin: false,
    errorHandling: true,
    logging: true,
    modules: [],
  });
  const [parameters, setParameters] = useState([]);
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [code, setCode] = useState('');
  const [pickerTab, setPickerTab] = useState('offline');
  const skipRegenRef = useRef(false);
  const [importToast, setImportToast] = useState(null);

  useEffect(() => {
    if (skipRegenRef.current) return;
    regenerate();
  }, [cmdlets, scriptConfig, parameters]);

  function regenerate() {
    const config = {
      ...scriptConfig,
      parameters,
      cmdlets: cmdlets.map(c => {
        if (c._controlFlow) return { _controlFlow: c._controlFlow };
        return {
          cmdletName: c.def.name,
          params: c.params,
          comment: c.comment,
          assignTo: c.assignTo,
          pipelineTo: c.pipelineTo,
        };
      }),
    };
    setCode(generatePowerShellScript(config));
  }

  function addControlFlow(type, defaults = {}) {
    const cf = { id: Date.now().toString(), _controlFlow: { type, ...defaults } };
    setCmdlets([...cmdlets, cf]);
    setSelectedCmdlet(cf.id);
  }

  function updateControlFlow(id, updates) {
    setCmdlets(cmdlets.map(c => c.id === id ? { ...c, _controlFlow: { ...c._controlFlow, ...updates } } : c));
  }

  // Flatten all cmdlets from all modules for the picker
  const allCmdlets = powershellModules.flatMap(m =>
    m.cmdlets.map(c => ({ ...c, category: m.category, moduleName: m.name }))
  );

  const filteredCmdlets = allCmdlets.filter(c => {
    const matchSearch = !search ||
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.description.toLowerCase().includes(search.toLowerCase());
    const matchCat = activeCategory === 'all' || c.category === activeCategory;
    return matchSearch && matchCat;
  });

  function addCmdlet(def) {
    const defaults = {};
    (def.params || []).forEach(p => {
      if (p.default !== undefined) defaults[p.name] = p.default;
    });
    const newCmdlet = {
      id: Date.now().toString(),
      def,
      params: defaults,
      comment: '',
      assignTo: '',
      pipelineTo: '',
    };
    setCmdlets([...cmdlets, newCmdlet]);
    setSelectedCmdlet(newCmdlet.id);
  }

  function addOnlineCmdlet(moduleData) {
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
    addCmdlet(def);
  }

  function updateCmdlet(id, updates) {
    setCmdlets(cmdlets.map(c => c.id === id ? { ...c, ...updates } : c));
  }

  const handleImportCode = useCallback((importData) => {
    try {
      const raw = importData?.data !== undefined ? importData.data : importData;
      const text = typeof raw === 'string' ? raw : Object.values(raw).filter(Boolean).join('\n');
      if (!text || !text.trim()) {
        setImportToast({ type: 'error', msg: 'Kein Code zum Importieren' });
        return;
      }
      const result = parsePowerShellCode(text);
      if (!result) {
        setImportToast({ type: 'error', msg: 'Code konnte nicht geparst werden' });
        return;
      }
      skipRegenRef.current = false;
      if (result.scriptConfig) setScriptConfig(prev => ({ ...prev, ...result.scriptConfig }));
      if (result.parameters) setParameters(result.parameters);
      if (result.cmdlets) setCmdlets(result.cmdlets);
      setSelectedCmdlet(null);
      setImportToast({ type: 'success', msg: `${result.cmdlets?.length || 0} Cmdlets, ${result.parameters?.length || 0} Parameter importiert` });
    } catch (e) {
      console.error('[PSImport] error:', e);
      setImportToast({ type: 'error', msg: `Fehler: ${e.message}` });
    }
  }, []);

  useEffect(() => {
    if (!importToast) return;
    const t = setTimeout(() => setImportToast(null), 4000);
    return () => clearTimeout(t);
  }, [importToast]);

  function removeCmdlet(id) {
    setCmdlets(cmdlets.filter(c => c.id !== id));
    if (selectedCmdlet === id) setSelectedCmdlet(null);
  }

  const selectedCmdletObj = cmdlets.find(c => c.id === selectedCmdlet);

  return (
    <div className="flex h-full gap-0">
      {/* Left: Cmdlet Picker */}
      <div className="w-72 shrink-0 border-r border-gray-800 flex flex-col bg-gray-900/30">
        <div className="flex border-b border-gray-800 shrink-0">
          <button onClick={() => setPickerTab('offline')} className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium transition-colors ${ pickerTab === 'offline' ? 'text-blue-400 border-b-2 border-blue-400' : 'text-gray-500 hover:text-gray-300' }`}>
            <Package size={13} /> Lokal
          </button>
          <button onClick={() => setPickerTab('online')} className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium transition-colors ${ pickerTab === 'online' ? 'text-blue-400 border-b-2 border-blue-400' : 'text-gray-500 hover:text-gray-300' }`}>
            <Globe size={13} /> Online
          </button>
        </div>

        {pickerTab === 'online' ? (
          <div className="flex-1 p-4 overflow-y-auto"><OnlineSearch type="powershell" onAddModule={addOnlineCmdlet} /></div>
        ) : (
        <div className="flex-1 flex flex-col p-4 overflow-hidden">
        <h3 className="text-sm font-semibold text-gray-300 mb-3">Cmdlets</h3>

        <div className="relative mb-3">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input
            type="text"
            placeholder="Cmdlet suchen..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full bg-gray-800/80 border border-gray-700 rounded-lg pl-9 pr-3 py-2 text-sm text-gray-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30 outline-none transition-all"
          />
        </div>

        <div className="flex gap-1.5 mb-3 overflow-x-auto pb-1">
          <button
            onClick={() => setActiveCategory('all')}
            className={`px-2.5 py-1 text-xs rounded-full whitespace-nowrap transition-colors ${
              activeCategory === 'all'
                ? 'bg-blue-500/20 text-blue-400 border border-blue-500/40'
                : 'bg-gray-800 text-gray-400 border border-gray-700 hover:text-gray-200'
            }`}
          >
            Alle
          </button>
          {powershellCategories.map(cat => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`px-2.5 py-1 text-xs rounded-full whitespace-nowrap transition-colors ${
                activeCategory === cat
                  ? 'bg-blue-500/20 text-blue-400 border border-blue-500/40'
                  : 'bg-gray-800 text-gray-400 border border-gray-700 hover:text-gray-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Control Flow buttons */}
        <div className="px-4 pb-2 border-b border-gray-800">
          <div className="text-[10px] text-gray-500 uppercase tracking-wider mb-1.5 font-medium">Control Flow</div>
          <div className="grid grid-cols-2 gap-1">
            <button onClick={() => addControlFlow('foreach', { variable: 'item', collection: '$items' })} className="flex items-center gap-1 px-2 py-1.5 text-[10px] rounded bg-violet-500/10 border border-violet-500/20 text-violet-400 hover:bg-violet-500/20 transition-colors"><Repeat size={10} /> ForEach</button>
            <button onClick={() => addControlFlow('for', { init: '$i = 0', condition: '$i -lt 10', increment: '$i++' })} className="flex items-center gap-1 px-2 py-1.5 text-[10px] rounded bg-violet-500/10 border border-violet-500/20 text-violet-400 hover:bg-violet-500/20 transition-colors"><Repeat size={10} /> For</button>
            <button onClick={() => addControlFlow('while', { condition: '$true' })} className="flex items-center gap-1 px-2 py-1.5 text-[10px] rounded bg-violet-500/10 border border-violet-500/20 text-violet-400 hover:bg-violet-500/20 transition-colors"><Repeat size={10} /> While</button>
            <button onClick={() => addControlFlow('if', { condition: '$true' })} className="flex items-center gap-1 px-2 py-1.5 text-[10px] rounded bg-amber-500/10 border border-amber-500/20 text-amber-400 hover:bg-amber-500/20 transition-colors"><GitBranch size={10} /> If</button>
            <button onClick={() => addControlFlow('elseif', { condition: '$true' })} className="flex items-center gap-1 px-2 py-1.5 text-[10px] rounded bg-amber-500/10 border border-amber-500/20 text-amber-400 hover:bg-amber-500/20 transition-colors"><CornerDownRight size={10} /> ElseIf</button>
            <button onClick={() => addControlFlow('else')} className="flex items-center gap-1 px-2 py-1.5 text-[10px] rounded bg-amber-500/10 border border-amber-500/20 text-amber-400 hover:bg-amber-500/20 transition-colors"><CornerDownRight size={10} /> Else</button>
            <button onClick={() => addControlFlow('try')} className="flex items-center gap-1 px-2 py-1.5 text-[10px] rounded bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 transition-colors"><ShieldAlert size={10} /> Try</button>
            <button onClick={() => addControlFlow('catch')} className="flex items-center gap-1 px-2 py-1.5 text-[10px] rounded bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 transition-colors"><ShieldAlert size={10} /> Catch</button>
            <button onClick={() => addControlFlow('finally')} className="flex items-center gap-1 px-2 py-1.5 text-[10px] rounded bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 transition-colors"><ShieldAlert size={10} /> Finally</button>
            <button onClick={() => addControlFlow('switch', { expression: '$value' })} className="flex items-center gap-1 px-2 py-1.5 text-[10px] rounded bg-amber-500/10 border border-amber-500/20 text-amber-400 hover:bg-amber-500/20 transition-colors"><GitBranch size={10} /> Switch</button>
            <button onClick={() => addControlFlow('end')} className="col-span-2 flex items-center justify-center gap-1 px-2 py-1.5 text-[10px] rounded bg-gray-800 border border-gray-700 text-gray-400 hover:text-gray-200 hover:bg-gray-700 transition-colors">{'}'} Block schließen</button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
          {filteredCmdlets.length === 0 && (
            <div className="text-center text-gray-500 text-sm py-8">Keine Cmdlets gefunden</div>
          )}
          {filteredCmdlets.map(c => (
            <button
              key={c.id}
              onClick={() => addCmdlet(c)}
              className="w-full flex items-start gap-3 p-3 rounded-lg bg-gray-800/50 border border-gray-800 hover:border-blue-500/40 hover:bg-gray-800 transition-all text-left group"
            >
              <Terminal size={16} className="text-gray-500 mt-0.5 shrink-0 group-hover:text-blue-400 transition-colors" />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-gray-200 font-mono">{c.name}</div>
                <div className="text-xs text-gray-500 mt-0.5 truncate">{c.description}</div>
              </div>
              <Plus size={16} className="text-gray-600 shrink-0 mt-0.5 group-hover:text-blue-400 transition-colors" />
            </button>
          ))}
        </div>
        </div>
        )}
      </div>

      {/* Center: Cmdlet list + config */}
      <div className="w-80 shrink-0 border-r border-gray-800 flex flex-col bg-gray-900/20">
        {/* Script Config */}
        <div className="border-b border-gray-800">
          <button
            onClick={() => setShowConfig(!showConfig)}
            className="w-full flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-gray-400 hover:text-gray-200 transition-colors"
          >
            <Settings size={14} />
            <span>Script-Konfiguration</span>
            {showConfig ? <ChevronDown size={14} className="ml-auto" /> : <ChevronRight size={14} className="ml-auto" />}
          </button>
          {showConfig && (
            <div className="px-4 pb-3 space-y-2">
              <div>
                <label className="text-xs text-gray-400">Script-Name</label>
                <input
                  value={scriptConfig.scriptName}
                  onChange={e => setScriptConfig({ ...scriptConfig, scriptName: e.target.value })}
                  className="w-full bg-gray-800/80 border border-gray-700 rounded-lg px-3 py-1.5 text-sm text-gray-200 focus:border-blue-500 outline-none mt-1"
                />
              </div>
              <div>
                <label className="text-xs text-gray-400">Beschreibung</label>
                <input
                  value={scriptConfig.description}
                  onChange={e => setScriptConfig({ ...scriptConfig, description: e.target.value })}
                  className="w-full bg-gray-800/80 border border-gray-700 rounded-lg px-3 py-1.5 text-sm text-gray-200 focus:border-blue-500 outline-none mt-1"
                />
              </div>
              <div className="flex flex-wrap gap-3">
                <label className="flex items-center gap-2 text-xs text-gray-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={scriptConfig.requiresAdmin}
                    onChange={e => setScriptConfig({ ...scriptConfig, requiresAdmin: e.target.checked })}
                    className="rounded border-gray-600 bg-gray-800 text-blue-500"
                  />
                  Admin-Rechte
                </label>
                <label className="flex items-center gap-2 text-xs text-gray-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={scriptConfig.errorHandling}
                    onChange={e => setScriptConfig({ ...scriptConfig, errorHandling: e.target.checked })}
                    className="rounded border-gray-600 bg-gray-800 text-blue-500"
                  />
                  Try/Catch
                </label>
                <label className="flex items-center gap-2 text-xs text-gray-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={scriptConfig.logging}
                    onChange={e => setScriptConfig({ ...scriptConfig, logging: e.target.checked })}
                    className="rounded border-gray-600 bg-gray-800 text-blue-500"
                  />
                  Logging
                </label>
              </div>

              {/* Script Parameters */}
              <div className="pt-2 border-t border-gray-700/50">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-gray-400">Script-Parameter</span>
                  <button
                    onClick={() => setParameters([...parameters, { name: '', type: 'string', mandatory: false, default: '', validateSet: [], validateNotNullOrEmpty: false }])}
                    className="text-blue-400 hover:text-blue-300"
                  >
                    <Plus size={14} />
                  </button>
                </div>
                {parameters.map((p, i) => (
                  <div key={i} className="flex gap-1.5 mb-1.5 items-center">
                    <input
                      placeholder="Name"
                      value={p.name}
                      onChange={e => { const np = [...parameters]; np[i] = { ...np[i], name: e.target.value }; setParameters(np); }}
                      className="flex-1 bg-gray-800/80 border border-gray-700 rounded px-2 py-1 text-xs text-gray-200 font-mono focus:border-blue-500 outline-none"
                    />
                    <select
                      value={p.type}
                      onChange={e => { const np = [...parameters]; np[i] = { ...np[i], type: e.target.value }; setParameters(np); }}
                      className="bg-gray-800/80 border border-gray-700 rounded px-1 py-1 text-[10px] text-gray-300 focus:border-blue-500 outline-none"
                    >
                      <option value="string">string</option>
                      <option value="int">int</option>
                      <option value="bool">bool</option>
                      <option value="switch">switch</option>
                      <option value="array">string[]</option>
                      <option value="hashtable">hashtable</option>
                    </select>
                    <label className="flex items-center text-[10px] text-gray-500 gap-0.5">
                      <input
                        type="checkbox"
                        checked={p.mandatory}
                        onChange={e => { const np = [...parameters]; np[i] = { ...np[i], mandatory: e.target.checked }; setParameters(np); }}
                        className="w-3 h-3 rounded border-gray-600 bg-gray-800 text-blue-500"
                      />
                      M
                    </label>
                    <button onClick={() => setParameters(parameters.filter((_, j) => j !== i))} className="text-gray-600 hover:text-red-400">
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>

              {/* Required Modules */}
              <div className="pt-2 border-t border-gray-700/50">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-gray-400">Benötigte Module</span>
                  <button
                    onClick={() => setScriptConfig({ ...scriptConfig, modules: [...scriptConfig.modules, ''] })}
                    className="text-blue-400 hover:text-blue-300"
                  >
                    <Plus size={14} />
                  </button>
                </div>
                {scriptConfig.modules.map((m, i) => (
                  <div key={i} className="flex gap-1.5 mb-1.5">
                    <input
                      placeholder="ModuleName"
                      value={m}
                      onChange={e => {
                        const nm = [...scriptConfig.modules];
                        nm[i] = e.target.value;
                        setScriptConfig({ ...scriptConfig, modules: nm });
                      }}
                      className="flex-1 bg-gray-800/80 border border-gray-700 rounded px-2 py-1 text-xs text-gray-200 font-mono focus:border-blue-500 outline-none"
                    />
                    <button onClick={() => setScriptConfig({ ...scriptConfig, modules: scriptConfig.modules.filter((_, j) => j !== i) })} className="text-gray-600 hover:text-red-400">
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Cmdlet list */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {cmdlets.length === 0 && (
            <div className="text-center text-gray-600 text-xs py-8">
              Klicke links auf ein Cmdlet, um es hinzuzufügen
            </div>
          )}
          {cmdlets.map(c => {
            if (c._controlFlow) {
              const cf = c._controlFlow;
              const labels = { foreach: 'ForEach', for: 'For', while: 'While', dowhile: 'Do-While', if: 'If', elseif: 'ElseIf', else: 'Else', try: 'Try', catch: 'Catch', finally: 'Finally', switch: 'Switch', switch_case: 'Case', switch_default: 'Default', end: '}', dowhile_end: '} While' };
              const group = ['foreach','for','while','dowhile','dowhile_end'].includes(cf.type) ? 'loop'
                : ['if','elseif','else','switch','switch_case','switch_default'].includes(cf.type) ? 'cond'
                : ['try','catch','finally'].includes(cf.type) ? 'err' : 'end';
              const selCls = { loop: 'bg-violet-500/10 border border-violet-500/30', cond: 'bg-amber-500/10 border border-amber-500/30', err: 'bg-red-500/10 border border-red-500/30', end: 'bg-gray-800/30 border border-gray-700' };
              const defCls = { loop: 'bg-gray-800/20 border border-transparent hover:border-violet-500/20', cond: 'bg-gray-800/20 border border-transparent hover:border-amber-500/20', err: 'bg-gray-800/20 border border-transparent hover:border-red-500/20', end: 'bg-gray-800/20 border border-transparent hover:border-gray-600' };
              const txtCls = { loop: 'text-violet-400', cond: 'text-amber-400', err: 'text-red-400', end: 'text-gray-400' };
              return (
                <div
                  key={c.id}
                  onClick={() => setSelectedCmdlet(c.id)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer transition-all ${
                    selectedCmdlet === c.id ? selCls[group] : defCls[group]
                  }`}
                >
                  <div className={`text-xs font-mono font-medium ${txtCls[group]}`}>{labels[cf.type] || cf.type}</div>
                  <div className="flex-1 text-[10px] text-gray-500 truncate">
                    {cf.condition || cf.collection || cf.expression || ''}
                  </div>
                  <button onClick={e => { e.stopPropagation(); removeCmdlet(c.id); }} className="text-gray-600 hover:text-red-400 shrink-0"><Trash2 size={12} /></button>
                </div>
              );
            }
            return (
              <div
                key={c.id}
                onClick={() => setSelectedCmdlet(c.id)}
                className={`flex items-center gap-2 px-3 py-2.5 rounded-lg cursor-pointer transition-all ${
                  selectedCmdlet === c.id
                    ? 'bg-blue-500/10 border border-blue-500/30'
                    : 'bg-gray-800/30 border border-transparent hover:border-gray-700'
                }`}
              >
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium text-gray-200 font-mono">{c.def.name}</div>
                  <div className="text-[10px] text-gray-500">{c.comment || c.def.description}</div>
                </div>
                <button
                  onClick={e => { e.stopPropagation(); removeCmdlet(c.id); }}
                  className="text-gray-600 hover:text-red-400 shrink-0"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Control Flow detail editor */}
      {selectedCmdletObj && selectedCmdletObj._controlFlow && (
        <div className="w-80 shrink-0 border-r border-gray-800 flex flex-col bg-gray-900/10 overflow-y-auto p-4">
          <h3 className="text-sm font-semibold text-gray-300 mb-3 font-mono">
            {{ foreach: 'ForEach-Loop', for: 'For-Loop', while: 'While-Loop', dowhile: 'Do-While', if: 'If-Bedingung', elseif: 'ElseIf', else: 'Else', try: 'Try', catch: 'Catch', finally: 'Finally', switch: 'Switch', end: 'Block Ende' }[selectedCmdletObj._controlFlow.type] || selectedCmdletObj._controlFlow.type}
          </h3>
          <div className="space-y-3">
            {(selectedCmdletObj._controlFlow.type === 'foreach') && (
              <>
                <div>
                  <label className="text-xs text-gray-400 mb-1 block">Variable</label>
                  <div className="flex items-center gap-1">
                    <span className="text-gray-500 text-sm">$</span>
                    <input value={selectedCmdletObj._controlFlow.variable || ''} onChange={e => updateControlFlow(selectedCmdletObj.id, { variable: e.target.value })} className="flex-1 bg-gray-800/80 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-200 font-mono focus:border-violet-500 outline-none" placeholder="item" />
                  </div>
                </div>
                <div>
                  <label className="text-xs text-gray-400 mb-1 block">Collection</label>
                  <input value={selectedCmdletObj._controlFlow.collection || ''} onChange={e => updateControlFlow(selectedCmdletObj.id, { collection: e.target.value })} className="w-full bg-gray-800/80 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-200 font-mono focus:border-violet-500 outline-none" placeholder="$items" />
                </div>
              </>
            )}
            {(selectedCmdletObj._controlFlow.type === 'for') && (
              <>
                <div>
                  <label className="text-xs text-gray-400 mb-1 block">Initialisierung</label>
                  <input value={selectedCmdletObj._controlFlow.init || ''} onChange={e => updateControlFlow(selectedCmdletObj.id, { init: e.target.value })} className="w-full bg-gray-800/80 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-200 font-mono focus:border-violet-500 outline-none" placeholder="$i = 0" />
                </div>
                <div>
                  <label className="text-xs text-gray-400 mb-1 block">Bedingung</label>
                  <input value={selectedCmdletObj._controlFlow.condition || ''} onChange={e => updateControlFlow(selectedCmdletObj.id, { condition: e.target.value })} className="w-full bg-gray-800/80 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-200 font-mono focus:border-violet-500 outline-none" placeholder="$i -lt 10" />
                </div>
                <div>
                  <label className="text-xs text-gray-400 mb-1 block">Inkrement</label>
                  <input value={selectedCmdletObj._controlFlow.increment || ''} onChange={e => updateControlFlow(selectedCmdletObj.id, { increment: e.target.value })} className="w-full bg-gray-800/80 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-200 font-mono focus:border-violet-500 outline-none" placeholder="$i++" />
                </div>
              </>
            )}
            {['while', 'dowhile_end', 'if', 'elseif'].includes(selectedCmdletObj._controlFlow.type) && (
              <div>
                <label className="text-xs text-gray-400 mb-1 block">Bedingung</label>
                <input value={selectedCmdletObj._controlFlow.condition || ''} onChange={e => updateControlFlow(selectedCmdletObj.id, { condition: e.target.value })} className="w-full bg-gray-800/80 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-200 font-mono focus:border-amber-500 outline-none" placeholder="$value -eq $true" />
              </div>
            )}
            {selectedCmdletObj._controlFlow.type === 'switch' && (
              <div>
                <label className="text-xs text-gray-400 mb-1 block">Ausdruck</label>
                <input value={selectedCmdletObj._controlFlow.expression || ''} onChange={e => updateControlFlow(selectedCmdletObj.id, { expression: e.target.value })} className="w-full bg-gray-800/80 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-200 font-mono focus:border-amber-500 outline-none" placeholder="$value" />
              </div>
            )}
            {selectedCmdletObj._controlFlow.type === 'catch' && (
              <div>
                <label className="text-xs text-gray-400 mb-1 block">Exception-Typ (optional)</label>
                <input value={selectedCmdletObj._controlFlow.exceptionType || ''} onChange={e => updateControlFlow(selectedCmdletObj.id, { exceptionType: e.target.value })} className="w-full bg-gray-800/80 border border-gray-700 rounded px-2 py-1.5 text-sm text-gray-200 font-mono focus:border-red-500 outline-none" placeholder="System.IO.IOException" />
              </div>
            )}
            {['else', 'try', 'finally', 'end'].includes(selectedCmdletObj._controlFlow.type) && (
              <p className="text-xs text-gray-500">Keine Konfiguration nötig.</p>
            )}
          </div>
        </div>
      )}

      {/* Cmdlet detail editor */}
      {selectedCmdletObj && !selectedCmdletObj._controlFlow && (
        <div className="w-80 shrink-0 border-r border-gray-800 flex flex-col bg-gray-900/10 overflow-y-auto p-4">
          <div className="flex items-start justify-between gap-2 mb-1">
            <h3 className="text-sm font-semibold text-gray-300 font-mono">{selectedCmdletObj.def.name}</h3>
            {selectedCmdletObj.def.docsUrl && (
              <a href={selectedCmdletObj.def.docsUrl} target="_blank" rel="noopener noreferrer" className="shrink-0 flex items-center gap-1 text-[10px] text-blue-400 hover:text-blue-300 bg-blue-500/10 px-2 py-0.5 rounded">
                Docs ↗
              </a>
            )}
          </div>
          <p className="text-xs text-gray-500 mb-1">{selectedCmdletObj.def.description}</p>
          {selectedCmdletObj.def.source === 'online' && (
            <div className="text-[10px] text-amber-400/70 bg-amber-500/5 border border-amber-500/20 rounded px-2 py-1 mb-3">Online-Cmdlet</div>
          )}

          <div className="space-y-3 mb-4">
            <div>
              <label className="text-xs font-medium text-gray-300 mb-1 block">Kommentar</label>
              <input
                value={selectedCmdletObj.comment}
                onChange={e => updateCmdlet(selectedCmdletObj.id, { comment: e.target.value })}
                placeholder="# Beschreibung..."
                className="w-full bg-gray-800/80 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 focus:border-blue-500 outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-300 mb-1 block">Ergebnis speichern in ($var)</label>
              <input
                value={selectedCmdletObj.assignTo}
                onChange={e => updateCmdlet(selectedCmdletObj.id, { assignTo: e.target.value })}
                placeholder="result"
                className="w-full bg-gray-800/80 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 font-mono focus:border-blue-500 outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-gray-300 mb-1 block">Pipeline an (|)</label>
              <input
                value={selectedCmdletObj.pipelineTo}
                onChange={e => updateCmdlet(selectedCmdletObj.id, { pipelineTo: e.target.value })}
                placeholder="Where-Object { $_.Status -eq 'Running' }"
                className="w-full bg-gray-800/80 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 font-mono focus:border-blue-500 outline-none"
              />
            </div>
          </div>

          <h4 className="text-xs font-semibold text-gray-400 mb-2 uppercase tracking-wider">Parameter</h4>
          <ParamEditor
            params={selectedCmdletObj.def.params}
            values={selectedCmdletObj.params}
            onChange={params => updateCmdlet(selectedCmdletObj.id, { params })}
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
        <CodePreview code={code} language="powershell" filename={`${scriptConfig.scriptName || 'script'}.ps1`} onCodeChange={(v) => { skipRegenRef.current = true; setCode(v); }} onRegenerate={() => { skipRegenRef.current = false; regenerate(); }} onImportCode={handleImportCode} />
      </div>
    </div>
  );
}
