import { useState, useEffect, useRef, useCallback } from 'react';
import { ansibleModules, ansibleCategories } from '../data/ansibleModules';
import { generateAnsiblePlaybook, generateAnsibleTaskFile, generateAnsibleVarsFile, generateAnsibleRole } from '../generators/ansibleGenerator';
import ModulePicker from './ModulePicker';
import ParamEditor from './ParamEditor';
import CodePreview from './CodePreview';
import OnlineSearch from './OnlineSearch';
import { Trash2, GripVertical, ChevronDown, ChevronRight, Settings, Plus, FolderTree, Globe, Package, Repeat, Filter } from 'lucide-react';
import { parseAnsibleCode } from '../parsers/ansibleParser';
import yaml from 'js-yaml';

const OUTPUT_MODES = [
  { id: 'playbook', label: 'Playbook' },
  { id: 'tasks', label: 'Tasks-Datei' },
  { id: 'role', label: 'Rolle' },
  { id: 'vars', label: 'Variablen' },
];

export default function AnsibleBuilder() {
  const [tasks, setTasks] = useState([]);
  const [handlers, setHandlers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [selectedTask, setSelectedTask] = useState(null);
  const [listView, setListView] = useState('tasks');
  const [outputMode, setOutputMode] = useState('playbook');
  const [showConfig, setShowConfig] = useState(false);
  const [playConfig, setPlayConfig] = useState({
    name: 'Configure Servers',
    hosts: 'all',
    become: true,
    gatherFacts: true,
  });
  const [vars, setVars] = useState([]);
  const [roleName, setRoleName] = useState('my_role');
  const [code, setCode] = useState('');
  const [pickerTab, setPickerTab] = useState('offline');
  const [files, setFiles] = useState(null);
  const skipRegenRef = useRef(false);
  const [importToast, setImportToast] = useState(null);

  useEffect(() => {
    if (skipRegenRef.current) return;
    regenerate();
  }, [tasks, handlers, roles, playConfig, outputMode, vars, roleName]);

  function formatBuilderTask(t) {
    const ft = {
      name: t.taskName || `${t.module.name}`,
      module: t.module.name,
      params: { ...t.params },
      when: t.when || undefined,
      register: t.register || undefined,
      notify: t.notify || undefined,
      become: t.become,
      tags: t.tags ? t.tags.split(',').map(s => s.trim()).filter(Boolean) : undefined,
      ignore_errors: t.ignoreErrors || false,
    };
    if (t.loopType === 'loop' && t.loopItems) {
      const items = t.loopItems.trim();
      if (items.startsWith('{{') || items.startsWith('[')) {
        ft.loop = items;
      } else {
        ft.loop = items.split('\n').map(s => s.trim()).filter(Boolean);
      }
      if (t.loopVar) ft.loop_control = { loop_var: t.loopVar };
    } else if (t.loopType === 'with_items' && t.loopItems) {
      const items = t.loopItems.trim();
      if (items.startsWith('{{') || items.startsWith('[')) {
        ft.with_items = items;
      } else {
        ft.with_items = items.split('\n').map(s => s.trim()).filter(Boolean);
      }
    } else if (t.loopType === 'until' && t.until) {
      ft.until = t.until;
      if (t.retries) ft.retries = parseInt(t.retries) || 5;
      if (t.delay) ft.delay = parseInt(t.delay) || 10;
    } else if (t.loopType === 'with_dict' && t.loopItems) {
      ft.with_dict = t.loopItems.trim();
    }
    return ft;
  }

  function regenerate() {
    const formattedTasks = tasks.map(formatBuilderTask);
    const formattedHandlers = handlers.map(formatBuilderTask);

    const varsObj = {};
    vars.forEach(v => {
      if (v.key) varsObj[v.key] = v.value;
    });

    const rolesForYaml = (roles || []).map(r => {
      const roleNameVal = (r.role || '').trim();
      if (!roleNameVal) return null;
      const varsText = (r.vars || '').trim();
      if (!varsText) return roleNameVal;
      try {
        const parsedVars = yaml.load(varsText);
        if (parsedVars && typeof parsedVars === 'object' && !Array.isArray(parsedVars)) {
          return { role: roleNameVal, vars: parsedVars };
        }
      } catch {
        // pass
      }
      return { role: roleNameVal };
    }).filter(Boolean);

    if (outputMode === 'playbook') {
      const yaml = generateAnsiblePlaybook({
        ...playConfig,
        tasks: formattedTasks,
        vars: varsObj,
        handlers: formattedHandlers,
        roles: rolesForYaml,
      });
      setCode(yaml);
      setFiles(null);
    } else if (outputMode === 'tasks') {
      const yaml = generateAnsibleTaskFile(formattedTasks);
      setCode(yaml);
      setFiles(null);
    } else if (outputMode === 'vars') {
      const yaml = generateAnsibleVarsFile(varsObj);
      setCode(yaml);
      setFiles(null);
    } else if (outputMode === 'role') {
      const roleFiles = generateAnsibleRole(roleName, formattedTasks, varsObj, formattedHandlers);
      setFiles(roleFiles);
      setCode('');
    }
  }

  function addTask(module) {
    const defaults = {};
    (module.params || []).forEach(p => {
      if (p.default !== undefined) defaults[p.name] = p.default;
    });
    const newTask = {
      id: Date.now().toString(),
      module,
      taskName: module.description || module.name,
      params: defaults,
      when: '',
      register: '',
      notify: '',
      become: undefined,
      tags: '',
      ignoreErrors: false,
      loopType: 'none',
      loopItems: '',
      loopVar: '',
      until: '',
      retries: '',
      delay: '',
    };
    if (listView === 'handlers' && (outputMode === 'playbook' || outputMode === 'role')) {
      setHandlers(prev => [...prev, newTask]);
    } else {
      setTasks(prev => [...prev, newTask]);
    }
    setSelectedTask(newTask.id);
  }

  function addOnlineModule(moduleData) {
    const mod = {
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
      collection: moduleData.collection,
    };
    addTask(mod);
  }

  function updateTask(id, updates) {
    if (listView === 'handlers' && (outputMode === 'playbook' || outputMode === 'role')) {
      setHandlers(prev => prev.map(t => t.id === id ? { ...t, ...updates } : t));
    } else {
      setTasks(prev => prev.map(t => t.id === id ? { ...t, ...updates } : t));
    }
  }

  const handleImportCode = useCallback((importData) => {
    try {
      const raw = importData?.data !== undefined ? importData.data : importData;
      const input = typeof raw === 'string' ? raw : raw;
      const text = typeof input === 'string' ? input : Object.values(input || {}).filter(Boolean).join('\n');
      if (!text || !text.trim()) {
        setImportToast({ type: 'error', msg: 'Kein Code zum Importieren' });
        return;
      }
      let result;
      try {
        result = parseAnsibleCode(input);
      } catch (parseErr) {
        setImportToast({ type: 'error', msg: 'Parse-Fehler: ' + parseErr.message });
        return;
      }
      if (!result) {
        setImportToast({ type: 'error', msg: 'Code konnte nicht geparst werden' });
        return;
      }
      const importedTasks = (result.tasks || []).filter(Boolean);
      const importedHandlers = (result.handlers || []).filter(Boolean);
      skipRegenRef.current = false;
      if (result.playConfig) setPlayConfig(prev => ({ ...prev, ...result.playConfig }));
      setTasks(importedTasks);
      setHandlers(importedHandlers);
      if (result.roles) setRoles(result.roles);
      if (result.vars) setVars(result.vars);
      if (result.outputMode) setOutputMode(result.outputMode);
      setSelectedTask(null);
      setImportToast({ type: 'success', msg: `${importedTasks.length} Tasks, ${result.vars?.length || 0} Variablen importiert` });
    } catch (e) {
      console.error('[AnsibleImport] error:', e);
      setImportToast({ type: 'error', msg: `Fehler: ${e.message}` });
    }
  }, []);

  useEffect(() => {
    if (!importToast) return;
    const t = setTimeout(() => setImportToast(null), 4000);
    return () => clearTimeout(t);
  }, [importToast]);

  function removeTask(id) {
    if (listView === 'handlers' && (outputMode === 'playbook' || outputMode === 'role')) {
      setHandlers(prev => prev.filter(t => t.id !== id));
    } else {
      setTasks(prev => prev.filter(t => t.id !== id));
    }
    if (selectedTask === id) setSelectedTask(null);
  }

  function moveTask(idx, dir) {
    if (listView === 'handlers' && (outputMode === 'playbook' || outputMode === 'role')) {
      setHandlers(prev => {
        const next = [...prev];
        const swapIdx = idx + dir;
        if (swapIdx < 0 || swapIdx >= next.length) return prev;
        [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
        return next;
      });
    } else {
      setTasks(prev => {
        const next = [...prev];
        const swapIdx = idx + dir;
        if (swapIdx < 0 || swapIdx >= next.length) return prev;
        [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
        return next;
      });
    }
  }

  const activeList = (listView === 'handlers' && (outputMode === 'playbook' || outputMode === 'role')) ? handlers : tasks;
  const selectedTaskObj = activeList.find(t => t.id === selectedTask);

  return (
    <div className="flex h-full gap-0">
      {/* Left: Module Picker */}
      <div className="w-72 shrink-0 border-r border-gray-800 flex flex-col bg-gray-900/30">
        <div className="flex border-b border-gray-800">
          <button onClick={() => setPickerTab('offline')} className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium transition-colors ${ pickerTab === 'offline' ? 'text-emerald-400 border-b-2 border-emerald-400' : 'text-gray-500 hover:text-gray-300' }`}>
            <Package size={13} /> Lokal
          </button>
          <button onClick={() => setPickerTab('online')} className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-medium transition-colors ${ pickerTab === 'online' ? 'text-emerald-400 border-b-2 border-emerald-400' : 'text-gray-500 hover:text-gray-300' }`}>
            <Globe size={13} /> Online
          </button>
        </div>
        <div className="flex-1 overflow-hidden p-4">
          {pickerTab === 'offline' ? (
            <ModulePicker
              modules={ansibleModules}
              categories={ansibleCategories}
              onAdd={addTask}
            />
          ) : (
            <OnlineSearch type="ansible" onAddModule={addOnlineModule} />
          )}
        </div>
      </div>

      {/* Center: Task list + config */}
      <div className="w-80 shrink-0 border-r border-gray-800 flex flex-col bg-gray-900/20">
        {/* Output mode selector */}
        <div className="flex border-b border-gray-800">
          {OUTPUT_MODES.map(m => (
            <button
              key={m.id}
              onClick={() => setOutputMode(m.id)}
              className={`flex-1 px-2 py-2.5 text-xs font-medium transition-colors ${
                outputMode === m.id
                  ? 'text-emerald-400 border-b-2 border-emerald-400 bg-gray-800/50'
                  : 'text-gray-500 hover:text-gray-300'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Play config */}
        <div className="border-b border-gray-800">
          <button
            onClick={() => setShowConfig(!showConfig)}
            className="w-full flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-gray-400 hover:text-gray-200 transition-colors"
          >
            <Settings size={14} />
            <span>Konfiguration</span>
            {showConfig ? <ChevronDown size={14} className="ml-auto" /> : <ChevronRight size={14} className="ml-auto" />}
          </button>
          {showConfig && (
            <div className="px-4 pb-3 space-y-2">
              {outputMode === 'role' && (
                <div>
                  <label className="text-xs text-gray-400">Rollenname</label>
                  <input
                    value={roleName}
                    onChange={e => setRoleName(e.target.value)}
                    className="w-full bg-gray-800/80 border border-gray-700 rounded-lg px-3 py-1.5 text-sm text-gray-200 focus:border-emerald-500 outline-none mt-1"
                  />
                </div>
              )}
              {(outputMode === 'playbook') && (
                <>
                  <div>
                    <label className="text-xs text-gray-400">Play-Name</label>
                    <input
                      value={playConfig.name}
                      onChange={e => setPlayConfig({ ...playConfig, name: e.target.value })}
                      className="w-full bg-gray-800/80 border border-gray-700 rounded-lg px-3 py-1.5 text-sm text-gray-200 focus:border-emerald-500 outline-none mt-1"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-gray-400">Hosts</label>
                    <input
                      value={playConfig.hosts}
                      onChange={e => setPlayConfig({ ...playConfig, hosts: e.target.value })}
                      className="w-full bg-gray-800/80 border border-gray-700 rounded-lg px-3 py-1.5 text-sm text-gray-200 focus:border-emerald-500 outline-none mt-1"
                    />
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-2 text-xs text-gray-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={playConfig.become}
                        onChange={e => setPlayConfig({ ...playConfig, become: e.target.checked })}
                        className="rounded border-gray-600 bg-gray-800 text-emerald-500 focus:ring-emerald-500/30"
                      />
                      become
                    </label>
                    <label className="flex items-center gap-2 text-xs text-gray-400 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={playConfig.gatherFacts}
                        onChange={e => setPlayConfig({ ...playConfig, gatherFacts: e.target.checked })}
                        className="rounded border-gray-600 bg-gray-800 text-emerald-500 focus:ring-emerald-500/30"
                      />
                      gather_facts
                    </label>
                  </div>
                </>
              )}

              {/* Variables */}
              <div className="pt-2 border-t border-gray-700/50">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-gray-400">Variablen</span>
                  <button
                    onClick={() => setVars([...vars, { key: '', value: '' }])}
                    className="text-xs text-emerald-400 hover:text-emerald-300"
                  >
                    <Plus size={14} />
                  </button>
                </div>
                {vars.map((v, i) => (
                  <div key={i} className="flex gap-1.5 mb-1.5">
                    <input
                      placeholder="key"
                      value={v.key}
                      onChange={e => {
                        const nv = [...vars];
                        nv[i] = { ...nv[i], key: e.target.value };
                        setVars(nv);
                      }}
                      className="flex-1 bg-gray-800/80 border border-gray-700 rounded px-2 py-1 text-xs text-gray-200 font-mono focus:border-emerald-500 outline-none"
                    />
                    <input
                      placeholder="value"
                      value={v.value}
                      onChange={e => {
                        const nv = [...vars];
                        nv[i] = { ...nv[i], value: e.target.value };
                        setVars(nv);
                      }}
                      className="flex-1 bg-gray-800/80 border border-gray-700 rounded px-2 py-1 text-xs text-gray-200 font-mono focus:border-emerald-500 outline-none"
                    />
                    <button onClick={() => setVars(vars.filter((_, j) => j !== i))} className="text-gray-600 hover:text-red-400">
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))}
              </div>

              {(outputMode === 'playbook') && (
                <div className="pt-2 border-t border-gray-700/50">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs text-gray-400">Rollen</span>
                    <button
                      onClick={() => setRoles(prev => [...prev, { id: Date.now().toString(), role: '', vars: '' }])}
                      className="text-xs text-emerald-400 hover:text-emerald-300"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                  {roles.map((r) => (
                    <div key={r.id} className="mb-2">
                      <div className="flex gap-1.5 items-center">
                        <input
                          placeholder="role"
                          value={r.role}
                          onChange={e => setRoles(prev => prev.map(x => x.id === r.id ? { ...x, role: e.target.value } : x))}
                          className="flex-1 bg-gray-800/80 border border-gray-700 rounded px-2 py-1 text-xs text-gray-200 font-mono focus:border-emerald-500 outline-none"
                        />
                        <button
                          onClick={() => setRoles(prev => prev.filter(x => x.id !== r.id))}
                          className="text-gray-600 hover:text-red-400"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                      <textarea
                        placeholder="vars (YAML/JSON)"
                        value={r.vars || ''}
                        onChange={e => setRoles(prev => prev.map(x => x.id === r.id ? { ...x, vars: e.target.value } : x))}
                        rows={3}
                        className="mt-1 w-full bg-gray-800/80 border border-gray-700 rounded px-2 py-1 text-xs text-gray-200 font-mono focus:border-emerald-500 outline-none resize-y"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {(outputMode === 'playbook' || outputMode === 'role') && (
          <div className="flex border-b border-gray-800">
            <button
              onClick={() => { setListView('tasks'); setSelectedTask(null); }}
              className={`flex-1 px-2 py-2 text-xs font-medium transition-colors ${ listView === 'tasks' ? 'text-emerald-400 border-b-2 border-emerald-400 bg-gray-800/30' : 'text-gray-500 hover:text-gray-300' }`}
            >
              Tasks
            </button>
            <button
              onClick={() => { setListView('handlers'); setSelectedTask(null); }}
              className={`flex-1 px-2 py-2 text-xs font-medium transition-colors ${ listView === 'handlers' ? 'text-emerald-400 border-b-2 border-emerald-400 bg-gray-800/30' : 'text-gray-500 hover:text-gray-300' }`}
            >
              Handler
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {activeList.length === 0 && (
            <div className="text-center text-gray-600 text-xs py-8">
              Klicke links auf ein Modul, um einen Task hinzuzufügen
            </div>
          )}
          {activeList.map((t, idx) => (
            <div
              key={t.id}
              onClick={() => setSelectedTask(t.id)}
              className={`flex items-center gap-2 px-3 py-2.5 rounded-lg cursor-pointer transition-all ${
                selectedTask === t.id
                  ? 'bg-emerald-500/10 border border-emerald-500/30'
                  : 'bg-gray-800/30 border border-transparent hover:border-gray-700'
              }`}
            >
              <div className="flex flex-col gap-0.5 shrink-0">
                <button onClick={e => { e.stopPropagation(); moveTask(idx, -1); }} className="text-gray-600 hover:text-gray-300">
                  <GripVertical size={12} />
                </button>
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-medium text-gray-200 truncate">{t.taskName}</div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] text-gray-500 font-mono">{t.module.name}</span>
                  {t.loopType && t.loopType !== 'none' && (
                    <span className="text-[9px] text-violet-400 bg-violet-500/10 border border-violet-500/20 rounded px-1 py-0"><Repeat size={8} className="inline mr-0.5" />{t.loopType}</span>
                  )}
                  {t.when && (
                    <span className="text-[9px] text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded px-1 py-0"><Filter size={8} className="inline mr-0.5" />when</span>
                  )}
                </div>
              </div>
              <button
                onClick={e => { e.stopPropagation(); removeTask(t.id); }}
                className="text-gray-600 hover:text-red-400 shrink-0 transition-colors"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Task detail editor */}
      {selectedTaskObj && (
        <div className="w-80 shrink-0 border-r border-gray-800 flex flex-col bg-gray-900/10 overflow-y-auto p-4">
          <div className="flex items-start justify-between gap-2 mb-1">
            <h3 className="text-sm font-semibold text-gray-300 font-mono">{selectedTaskObj.module.name}</h3>
            {selectedTaskObj.module.docsUrl && (
              <a href={selectedTaskObj.module.docsUrl} target="_blank" rel="noopener noreferrer" className="shrink-0 flex items-center gap-1 text-[10px] text-emerald-400 hover:text-emerald-300 bg-emerald-500/10 px-2 py-0.5 rounded">
                Docs ↗
              </a>
            )}
          </div>
          <p className="text-xs text-gray-500 mb-4">{selectedTaskObj.module.description}</p>
          {selectedTaskObj.module.source === 'online' && (
            <div className="text-[10px] text-amber-400/70 bg-amber-500/5 border border-amber-500/20 rounded px-2 py-1 mb-3">Online-Modul{selectedTaskObj.module.collection ? ` — ${selectedTaskObj.module.collection}` : ''}</div>
          )}

          <div className="space-y-3 mb-4">
            <div>
              <label className="text-xs font-medium text-gray-300 mb-1 block">Task-Name</label>
              <input
                value={selectedTaskObj.taskName}
                onChange={e => updateTask(selectedTaskObj.id, { taskName: e.target.value })}
                className="w-full bg-gray-800/80 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 focus:border-emerald-500 outline-none"
              />
            </div>
          </div>

          <div className="mb-4">
            <h4 className="text-xs font-semibold text-gray-400 mb-2 uppercase tracking-wider">Parameter</h4>
            <ParamEditor
              params={selectedTaskObj.module.params}
              values={selectedTaskObj.params}
              onChange={params => updateTask(selectedTaskObj.id, { params })}
            />
          </div>

          <div className="space-y-3 pt-3 border-t border-gray-800">
            <h4 className="text-xs font-semibold text-violet-400 uppercase tracking-wider flex items-center gap-1.5"><Repeat size={12} /> Loop</h4>
            <div>
              <label className="text-xs text-gray-400 mb-1 block">Loop-Typ</label>
              <select
                value={selectedTaskObj.loopType || 'none'}
                onChange={e => updateTask(selectedTaskObj.id, { loopType: e.target.value })}
                className="w-full bg-gray-800/80 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 focus:border-violet-500 outline-none"
              >
                <option value="none">Kein Loop</option>
                <option value="loop">loop (Liste)</option>
                <option value="with_items">with_items (Legacy)</option>
                <option value="with_dict">with_dict (Dictionary)</option>
                <option value="until">until (Retry)</option>
              </select>
            </div>
            {(selectedTaskObj.loopType === 'loop' || selectedTaskObj.loopType === 'with_items') && (
              <>
                <div>
                  <label className="text-xs text-gray-400 mb-1 block">Items (eins pro Zeile oder Variable)</label>
                  <textarea
                    value={selectedTaskObj.loopItems || ''}
                    onChange={e => updateTask(selectedTaskObj.id, { loopItems: e.target.value })}
                    placeholder={"{{ packages }}\n— oder —\nnginx\npostgresql\nredis"}
                    rows={4}
                    className="w-full bg-gray-800/80 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 font-mono focus:border-violet-500 outline-none resize-none"
                  />
                  <p className="text-[10px] text-gray-600 mt-1">Variable: {'{{ var_name }}'} · Inline: ein Wert pro Zeile · Im Task: {'{{ item }}'}</p>
                </div>
                {selectedTaskObj.loopType === 'loop' && (
                  <div>
                    <label className="text-xs text-gray-400 mb-1 block">loop_var (optional)</label>
                    <input
                      value={selectedTaskObj.loopVar || ''}
                      onChange={e => updateTask(selectedTaskObj.id, { loopVar: e.target.value })}
                      placeholder="pkg"
                      className="w-full bg-gray-800/80 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 font-mono focus:border-violet-500 outline-none"
                    />
                    <p className="text-[10px] text-gray-600 mt-1">{'Standard: {{ item }} — mit loop_var z.B. {{ pkg }}'}</p>
                  </div>
                )}
              </>
            )}
            {selectedTaskObj.loopType === 'with_dict' && (
              <div>
                <label className="text-xs text-gray-400 mb-1 block">Dictionary-Variable</label>
                <input
                  value={selectedTaskObj.loopItems || ''}
                  onChange={e => updateTask(selectedTaskObj.id, { loopItems: e.target.value })}
                  placeholder="{{ users }}"
                  className="w-full bg-gray-800/80 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 font-mono focus:border-violet-500 outline-none"
                />
                <p className="text-[10px] text-gray-600 mt-1">{'Zugriff: {{ item.key }} und {{ item.value }}'}</p>
              </div>
            )}
            {selectedTaskObj.loopType === 'until' && (
              <>
                <div>
                  <label className="text-xs text-gray-400 mb-1 block">until (Bedingung)</label>
                  <input
                    value={selectedTaskObj.until || ''}
                    onChange={e => updateTask(selectedTaskObj.id, { until: e.target.value })}
                    placeholder="result.rc == 0"
                    className="w-full bg-gray-800/80 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 font-mono focus:border-violet-500 outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs text-gray-400 mb-1 block">retries</label>
                    <input
                      type="number"
                      value={selectedTaskObj.retries || ''}
                      onChange={e => updateTask(selectedTaskObj.id, { retries: e.target.value })}
                      placeholder="5"
                      className="w-full bg-gray-800/80 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 font-mono focus:border-violet-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-gray-400 mb-1 block">delay (Sek.)</label>
                    <input
                      type="number"
                      value={selectedTaskObj.delay || ''}
                      onChange={e => updateTask(selectedTaskObj.id, { delay: e.target.value })}
                      placeholder="10"
                      className="w-full bg-gray-800/80 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 font-mono focus:border-violet-500 outline-none"
                    />
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="space-y-3 pt-3 border-t border-gray-800">
            <h4 className="text-xs font-semibold text-amber-400 uppercase tracking-wider flex items-center gap-1.5"><Filter size={12} /> Bedingung & Variablen</h4>
            <div>
              <label className="text-xs text-gray-400 mb-1 block">when (Bedingung)</label>
              <input
                value={selectedTaskObj.when}
                onChange={e => updateTask(selectedTaskObj.id, { when: e.target.value })}
                placeholder="ansible_os_family == 'Debian'"
                className="w-full bg-gray-800/80 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 font-mono focus:border-amber-500 outline-none"
              />
              <p className="text-[10px] text-gray-600 mt-1">Beispiele: ansible_os_family == 'RedHat' · result.rc != 0 · inventory_hostname in groups['webservers']</p>
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1 block">register (Ergebnis in Variable speichern)</label>
              <input
                value={selectedTaskObj.register}
                onChange={e => updateTask(selectedTaskObj.id, { register: e.target.value })}
                placeholder="result"
                className="w-full bg-gray-800/80 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 font-mono focus:border-amber-500 outline-none"
              />
              <p className="text-[10px] text-gray-600 mt-1">{'Nutzung in when: result.stdout, result.rc, result.changed'}</p>
            </div>
          </div>

          <div className="space-y-3 pt-3 border-t border-gray-800">
            <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Erweitert</h4>
            <div>
              <label className="text-xs text-gray-400 mb-1 block">notify (Handler)</label>
              <input
                value={selectedTaskObj.notify}
                onChange={e => updateTask(selectedTaskObj.id, { notify: e.target.value })}
                placeholder="restart nginx"
                className="w-full bg-gray-800/80 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 font-mono focus:border-emerald-500 outline-none"
              />
            </div>
            <div>
              <label className="text-xs text-gray-400 mb-1 block">tags (komma-getrennt)</label>
              <input
                value={selectedTaskObj.tags}
                onChange={e => updateTask(selectedTaskObj.id, { tags: e.target.value })}
                placeholder="setup, packages"
                className="w-full bg-gray-800/80 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-200 font-mono focus:border-emerald-500 outline-none"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-gray-400 cursor-pointer">
              <input
                type="checkbox"
                checked={selectedTaskObj.ignoreErrors || false}
                onChange={e => updateTask(selectedTaskObj.id, { ignoreErrors: e.target.checked })}
                className="rounded border-gray-600 bg-gray-800 text-emerald-500"
              />
              ignore_errors
            </label>
          </div>
        </div>
      )}

      {importToast && (
        <div className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-lg shadow-lg border text-sm font-medium animate-in fade-in slide-in-from-top-2 ${
          importToast.type === 'success'
            ? 'bg-emerald-900/90 border-emerald-500/30 text-emerald-200'
            : 'bg-red-900/90 border-red-500/30 text-red-200'
        }`}>
          {importToast.type === 'success' ? '✅ ' : '❌ '}{importToast.msg}
        </div>
      )}

      {/* Right: Code Preview */}
      <div className="flex-1 min-w-0 bg-gray-950">
        {files ? (
          <CodePreview files={files} onFileChange={(fname, content) => { skipRegenRef.current = true; setFiles(prev => ({ ...prev, [fname]: content })); }} onRegenerate={() => { skipRegenRef.current = false; regenerate(); }} onImportCode={handleImportCode} />
        ) : (
          <CodePreview code={code} language="yaml" filename={outputMode === 'playbook' ? 'playbook.yml' : outputMode === 'tasks' ? 'tasks/main.yml' : 'vars/main.yml'} onCodeChange={(v) => { skipRegenRef.current = true; setCode(v); }} onRegenerate={() => { skipRegenRef.current = false; regenerate(); }} onImportCode={handleImportCode} />
        )}
      </div>
    </div>
  );
}
