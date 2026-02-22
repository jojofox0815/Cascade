import { useState, useEffect } from 'react';
import AnsibleBuilder from './components/AnsibleBuilder';
import OpenTofuBuilder from './components/OpenTofuBuilder';
import PowerShellBuilder from './components/PowerShellBuilder';
import { Blocks, Server, Cloud, Terminal, Download, Wifi, WifiOff } from 'lucide-react';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';

const TABS = [
  { id: 'ansible', label: 'Ansible', icon: Server, color: 'text-red-400', bg: 'bg-red-500/10', border: 'border-red-500/40', accent: 'red' },
  { id: 'opentofu', label: 'OpenTofu', icon: Cloud, color: 'text-purple-400', bg: 'bg-purple-500/10', border: 'border-purple-500/40', accent: 'purple' },
  { id: 'powershell', label: 'PowerShell', icon: Terminal, color: 'text-blue-400', bg: 'bg-blue-500/10', border: 'border-blue-500/40', accent: 'blue' },
];

function App() {
  const [activeTab, setActiveTab] = useState('ansible');
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return (
    <div className="h-screen flex flex-col overflow-hidden">
      {/* Header */}
      <header className="shrink-0 flex items-center justify-between px-5 py-3 bg-gray-900/80 border-b border-gray-800 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Blocks size={24} className="text-emerald-400" />
            <h1 className="text-lg font-bold text-gray-100 tracking-tight">InfraCode Builder</h1>
          </div>
          <span className="text-[10px] text-gray-500 bg-gray-800 px-2 py-0.5 rounded-full font-medium">v1.0</span>
        </div>

        {/* Tab Navigation */}
        <nav className="flex gap-1">
          {TABS.map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  isActive
                    ? `${tab.bg} ${tab.color} ${tab.border} border`
                    : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800/50 border border-transparent'
                }`}
              >
                <Icon size={16} />
                {tab.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-3">
          <div className={`flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full ${
            isOnline
              ? 'text-emerald-400 bg-emerald-500/10'
              : 'text-gray-500 bg-gray-800'
          }`}>
            {isOnline ? <Wifi size={12} /> : <WifiOff size={12} />}
            {isOnline ? 'Online' : 'Offline'}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-hidden">
        {activeTab === 'ansible' && <AnsibleBuilder />}
        {activeTab === 'opentofu' && <OpenTofuBuilder />}
        {activeTab === 'powershell' && <PowerShellBuilder />}
      </main>
    </div>
  );
}

export default App;
