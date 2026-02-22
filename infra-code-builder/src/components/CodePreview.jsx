import { useState, useRef, useCallback, useEffect } from 'react';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { oneDark } from 'react-syntax-highlighter/dist/esm/styles/prism';
import { Copy, Check, Download, FileCode, Pencil, Eye, RotateCcw, Upload, X } from 'lucide-react';

export default function CodePreview({ code, language, filename, files, onCodeChange, onFileChange, onRegenerate, onImportCode }) {
  const [copied, setCopied] = useState(false);
  const [activeFile, setActiveFile] = useState(filename || (files ? Object.keys(files)[0] : null));
  const [editing, setEditing] = useState(false);
  const [manuallyEdited, setManuallyEdited] = useState(false);
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [importText, setImportText] = useState('');
  const textareaRef = useRef(null);
  const importRef = useRef(null);

  const isEditable = !!(onCodeChange || onFileChange);
  const displayCode = files ? (files[activeFile] || '') : (code || '');
  const displayLang = language || getLang(activeFile);

  // Keep activeFile in sync when files change
  useEffect(() => {
    if (files && activeFile && !files[activeFile]) {
      setActiveFile(Object.keys(files)[0] || null);
    }
  }, [files]);

  function getLang(fname) {
    if (!fname) return 'yaml';
    if (fname.endsWith('.yml') || fname.endsWith('.yaml')) return 'yaml';
    if (fname.endsWith('.tf')) return 'hcl';
    if (fname.endsWith('.ps1')) return 'powershell';
    if (fname.endsWith('.tfvars')) return 'hcl';
    return 'yaml';
  }

  async function handleCopy() {
    await navigator.clipboard.writeText(displayCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleDownload() {
    if (files) {
      // Download all files as separate downloads
      Object.entries(files).forEach(([fname, content]) => {
        if (!content) return;
        const blob = new Blob([content], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fname;
        a.click();
        URL.revokeObjectURL(url);
      });
    } else {
      const blob = new Blob([displayCode], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = activeFile || filename || 'code.txt';
      a.click();
      URL.revokeObjectURL(url);
    }
  }

  const handleTextChange = useCallback((e) => {
    const newValue = e.target.value;
    setManuallyEdited(true);
    if (files && onFileChange) {
      onFileChange(activeFile, newValue);
    } else if (onCodeChange) {
      onCodeChange(newValue);
    }
  }, [files, activeFile, onCodeChange, onFileChange]);

  function handleRegenerate() {
    setManuallyEdited(false);
    if (onRegenerate) onRegenerate();
  }

  function toggleEdit() {
    setEditing(!editing);
    if (!editing) {
      // Entering edit mode — focus textarea next tick
      setTimeout(() => textareaRef.current?.focus(), 50);
    }
  }

  // Handle Tab key in textarea for indentation
  function handleKeyDown(e) {
    if (e.key === 'Tab') {
      e.preventDefault();
      const ta = e.target;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const val = ta.value;
      const newVal = val.substring(0, start) + '    ' + val.substring(end);
      // Update via the callback
      if (files && onFileChange) {
        onFileChange(activeFile, newVal);
      } else if (onCodeChange) {
        onCodeChange(newVal);
      }
      setManuallyEdited(true);
      // Restore cursor
      setTimeout(() => {
        ta.selectionStart = ta.selectionEnd = start + 4;
      }, 0);
    }
  }

  function handleImportClick() {
    if (manuallyEdited) {
      if (onImportCode) onImportCode({ data: files || displayCode, _ts: Date.now() });
      setManuallyEdited(false);
      setEditing(false);
    } else {
      setImportText('');
      setShowImportDialog(true);
      setTimeout(() => importRef.current?.focus(), 50);
    }
  }

  function handleImportConfirm() {
    if (importText.trim() && onImportCode) {
      onImportCode({ data: importText, _ts: Date.now() });
    }
    setShowImportDialog(false);
    setImportText('');
    setEditing(false);
  }

  const importDialog = showImportDialog && (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-8" onClick={() => setShowImportDialog(false)}>
      <div className="bg-gray-900 border border-gray-700 rounded-xl shadow-2xl w-full max-w-3xl max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-800">
          <div className="flex items-center gap-2">
            <Upload size={16} className="text-blue-400" />
            <span className="text-sm font-semibold text-gray-200">Code importieren</span>
          </div>
          <button onClick={() => setShowImportDialog(false)} className="text-gray-500 hover:text-gray-300 transition-colors"><X size={18} /></button>
        </div>
        <div className="p-4 flex-1 min-h-0">
          <p className="text-xs text-gray-400 mb-2">Code hier einfügen — Module, Parameter, Bedingungen und Loops werden automatisch erkannt und in die GUI übernommen.</p>
          <textarea
            ref={importRef}
            value={importText}
            onChange={e => setImportText(e.target.value)}
            placeholder="Code hier einfügen (Ctrl+V)..."
            spellCheck={false}
            className="w-full h-80 bg-gray-950 border border-gray-700 rounded-lg px-4 py-3 text-sm text-gray-200 font-mono resize-none outline-none focus:border-blue-500 selection:bg-blue-500/30"
            style={{ tabSize: 2 }}
          />
        </div>
        <div className="flex items-center justify-between px-5 py-3 border-t border-gray-800">
          <span className="text-[11px] text-gray-600">{importText.trim() ? `${importText.split('\n').length} Zeilen` : 'Noch kein Code eingefügt'}</span>
          <div className="flex gap-2">
            <button onClick={() => setShowImportDialog(false)} className="px-4 py-1.5 text-xs rounded bg-gray-800 hover:bg-gray-700 text-gray-300 transition-colors">Abbrechen</button>
            <button
              onClick={handleImportConfirm}
              disabled={!importText.trim()}
              className="px-4 py-1.5 text-xs rounded bg-blue-600 hover:bg-blue-500 text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
            >
              <Upload size={13} /> Übernehmen
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  if (!displayCode && (!files || Object.values(files).every(v => !v))) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-gray-500 p-8">
        <FileCode size={48} className="mb-4 opacity-40" />
        <p className="text-lg font-medium">Noch kein Code generiert</p>
        <p className="text-sm mt-1">Füge Module und Konfiguration hinzu, um Code zu generieren</p>
        {onImportCode && (
          <button
            onClick={handleImportClick}
            className="mt-4 flex items-center gap-2 px-4 py-2 text-sm rounded-lg bg-blue-600 hover:bg-blue-500 text-white transition-colors"
          >
            <Upload size={15} /> Code einfügen & importieren
          </button>
        )}
        {importDialog}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {files && Object.keys(files).length > 1 && (
        <div className="flex gap-1 px-3 pt-2 pb-1 overflow-x-auto border-b border-gray-800 bg-gray-900/50">
          {Object.keys(files).filter(f => files[f]).map(f => (
            <button
              key={f}
              onClick={() => setActiveFile(f)}
              className={`px-3 py-1.5 text-xs rounded-t font-mono whitespace-nowrap transition-colors ${
                activeFile === f
                  ? 'bg-gray-800 text-emerald-400 border-b-2 border-emerald-400'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800/50'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between px-4 py-2 bg-gray-900/80 border-b border-gray-800">
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono text-gray-400">{activeFile || filename}</span>
          {manuallyEdited && (
            <span className="text-[10px] text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded px-1.5 py-0.5">bearbeitet</span>
          )}
        </div>
        <div className="flex gap-1.5">
          {isEditable && (
            <>
              <button
                onClick={toggleEdit}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded transition-colors ${
                  editing
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                    : 'bg-gray-800 hover:bg-gray-700 text-gray-300'
                }`}
              >
                {editing ? <><Eye size={13} /> Vorschau</> : <><Pencil size={13} /> Bearbeiten</>}
              </button>
              {manuallyEdited && onRegenerate && (
                <button
                  onClick={handleRegenerate}
                  className="flex items-center gap-1.5 px-2.5 py-1 text-xs rounded bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/20 transition-colors"
                  title="Code neu generieren (manuelle Änderungen gehen verloren)"
                >
                  <RotateCcw size={13} /> Neu generieren
                </button>
              )}
              {onImportCode && (
                <button
                  onClick={handleImportClick}
                  className="flex items-center gap-1.5 px-2.5 py-1 text-xs rounded bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 border border-blue-500/20 transition-colors"
                  title={manuallyEdited ? 'Bearbeiteten Code in GUI übernehmen' : 'Code einfügen und in GUI importieren'}
                >
                  <Upload size={13} /> Code übernehmen
                </button>
              )}
            </>
          )}
          <button
            onClick={handleCopy}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs rounded bg-gray-800 hover:bg-gray-700 text-gray-300 transition-colors"
          >
            {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
            {copied ? 'Kopiert!' : 'Kopieren'}
          </button>
          <button
            onClick={handleDownload}
            className="flex items-center gap-1.5 px-2.5 py-1 text-xs rounded bg-gray-800 hover:bg-gray-700 text-gray-300 transition-colors"
          >
            <Download size={14} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto relative">
        {editing && isEditable ? (
          <textarea
            ref={textareaRef}
            value={displayCode}
            onChange={handleTextChange}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            className="absolute inset-0 w-full h-full bg-transparent text-gray-200 font-mono text-[13px] leading-[1.6] p-4 pl-[3.5rem] resize-none outline-none border-none selection:bg-blue-500/30"
            style={{ tabSize: 4 }}
          />
        ) : (
          <SyntaxHighlighter
            language={displayLang}
            style={oneDark}
            customStyle={{
              margin: 0,
              borderRadius: 0,
              background: 'transparent',
              fontSize: '13px',
              lineHeight: '1.6',
              padding: '16px',
            }}
            showLineNumbers
            lineNumberStyle={{ color: '#4a5568', fontSize: '11px' }}
          >
            {displayCode}
          </SyntaxHighlighter>
        )}
      </div>
      {importDialog}
    </div>
  );
}
