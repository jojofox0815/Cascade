import { useState } from 'react';
import { Download, FolderArchive, Loader2 } from 'lucide-react';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';

export default function ExportButton({ files, singleCode, singleFilename }) {
  const [exporting, setExporting] = useState(false);

  async function handleExportZip() {
    if (!files || Object.keys(files).length === 0) return;
    setExporting(true);
    try {
      const zip = new JSZip();
      for (const [name, content] of Object.entries(files)) {
        if (content) {
          const parts = name.split('/');
          if (parts.length > 1) {
            let folder = zip;
            for (let i = 0; i < parts.length - 1; i++) {
              folder = folder.folder(parts[i]);
            }
            folder.file(parts[parts.length - 1], content);
          } else {
            zip.file(name, content);
          }
        }
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      saveAs(blob, 'infracode-export.zip');
    } finally {
      setExporting(false);
    }
  }

  function handleExportSingle() {
    if (!singleCode) return;
    const blob = new Blob([singleCode], { type: 'text/plain' });
    saveAs(blob, singleFilename || 'code.txt');
  }

  if (files && Object.keys(files).filter(k => files[k]).length > 1) {
    return (
      <button
        onClick={handleExportZip}
        disabled={exporting}
        className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium transition-colors disabled:opacity-50"
      >
        {exporting ? <Loader2 size={14} className="animate-spin" /> : <FolderArchive size={14} />}
        Alle als ZIP
      </button>
    );
  }

  if (singleCode) {
    return (
      <button
        onClick={handleExportSingle}
        className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium transition-colors"
      >
        <Download size={14} />
        Download
      </button>
    );
  }

  return null;
}
