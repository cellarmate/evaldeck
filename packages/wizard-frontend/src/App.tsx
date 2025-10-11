import { useEffect, useState } from 'react';
import { useStore } from './store';
import { Sidebar } from './components/Sidebar';
import { ScenarioEditor } from './components/ScenarioEditor';
import { Dashboard } from './components/Dashboard';
import { Settings } from './components/Settings';
import { PromptLibrary } from './components/PromptLibrary';
import { ToolLibrary } from './components/ToolLibrary';
import { FixturesLibrary } from './components/FixturesLibrary';
import { ScenarioBuilderModal } from './components/ScenarioBuilderModal';
import { ScannerModal } from './components/ScannerModal';
import { FileText, BarChart3, Settings as SettingsIcon, MessageSquare, Wrench, Database, Scan } from 'lucide-react';

type View = 'dashboard' | 'scenarios' | 'prompts' | 'tools' | 'fixtures' | 'settings';

export default function App() {
  const [view, setView] = useState<View>('dashboard');
  const [showBuilderModal, setShowBuilderModal] = useState(false);
  const [showScannerModal, setShowScannerModal] = useState(false);
  const { fetchScenarios, fetchResults, fetchPrompts, fetchTools, fetchFixtures, createScenario } = useStore();

  useEffect(() => {
    fetchScenarios();
    fetchResults();
    fetchPrompts();
    fetchTools();
    fetchFixtures();
  }, []);

  return (
    <div className="h-screen flex flex-col bg-slate-950">
      {/* Header */}
      <header className="bg-gradient-to-r from-slate-900 via-purple-900/20 to-slate-900 border-b border-violet-500/30 px-6 py-4 backdrop-blur-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="relative">
              <div className="absolute inset-0 bg-violet-500 blur-xl opacity-50" />
              <div className="relative text-4xl">🎴</div>
            </div>
            <div>
              <h1 className="text-2xl font-bold bg-gradient-to-r from-violet-400 via-purple-400 to-pink-400 bg-clip-text text-transparent">
                EvalDeck
              </h1>
              <p className="text-sm text-slate-400">Evaluation Workbench</p>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => setShowScannerModal(true)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-lg transition-all font-medium bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white shadow-lg shadow-emerald-500/50"
            >
              <Scan size={18} />
              Scan Project
            </button>
            <button
              onClick={() => setView('dashboard')}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-lg transition-all font-medium ${
                view === 'dashboard'
                  ? 'bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-lg shadow-violet-500/50'
                  : 'bg-slate-800/50 text-slate-300 hover:bg-slate-800 border border-violet-500/20'
              }`}
            >
              <BarChart3 size={18} />
              Dashboard
            </button>
            <button
              onClick={() => setView('prompts')}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-lg transition-all font-medium ${
                view === 'prompts'
                  ? 'bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-lg shadow-violet-500/50'
                  : 'bg-slate-800/50 text-slate-300 hover:bg-slate-800 border border-violet-500/20'
              }`}
            >
              <MessageSquare size={18} />
              Prompts
            </button>
            <button
              onClick={() => setView('tools')}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-lg transition-all font-medium ${
                view === 'tools'
                  ? 'bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-lg shadow-violet-500/50'
                  : 'bg-slate-800/50 text-slate-300 hover:bg-slate-800 border border-violet-500/20'
              }`}
            >
              <Wrench size={18} />
              Tools
            </button>
            <button
              onClick={() => setView('fixtures')}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-lg transition-all font-medium ${
                view === 'fixtures'
                  ? 'bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-lg shadow-violet-500/50'
                  : 'bg-slate-800/50 text-slate-300 hover:bg-slate-800 border border-violet-500/20'
              }`}
            >
              <Database size={18} />
              Fixtures
            </button>
            <button
              onClick={() => setView('scenarios')}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-lg transition-all font-medium ${
                view === 'scenarios'
                  ? 'bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-lg shadow-violet-500/50'
                  : 'bg-slate-800/50 text-slate-300 hover:bg-slate-800 border border-violet-500/20'
              }`}
            >
              <FileText size={18} />
              Scenarios
            </button>
            <button
              onClick={() => setView('settings')}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-lg transition-all font-medium ${
                view === 'settings'
                  ? 'bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-lg shadow-violet-500/50'
                  : 'bg-slate-800/50 text-slate-300 hover:bg-slate-800 border border-violet-500/20'
              }`}
            >
              <SettingsIcon size={18} />
              Settings
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {view === 'dashboard' ? (
          <Dashboard />
        ) : view === 'prompts' ? (
          <PromptLibrary />
        ) : view === 'tools' ? (
          <ToolLibrary />
        ) : view === 'fixtures' ? (
          <FixturesLibrary />
        ) : view === 'settings' ? (
          <Settings />
        ) : (
          <>
            <Sidebar onOpenBuilder={() => setShowBuilderModal(true)} />
            <ScenarioEditor />
          </>
        )}
      </div>

      {/* Scenario Builder Modal */}
      <ScenarioBuilderModal
        isOpen={showBuilderModal}
        onClose={() => setShowBuilderModal(false)}
        onSave={async (scenario) => {
          await createScenario(scenario);
          setShowBuilderModal(false);
        }}
      />

      {/* Scanner Modal */}
      <ScannerModal
        isOpen={showScannerModal}
        onClose={() => setShowScannerModal(false)}
        onComplete={() => {
          setShowScannerModal(false);
          fetchScenarios();
          fetchPrompts();
          fetchTools();
          fetchFixtures();
        }}
      />
    </div>
  );
}
