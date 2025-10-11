import { useStore } from '../store';
import { Search, Clock, Sparkles, PlayCircle, CheckSquare, Square } from 'lucide-react';
import { useState, useMemo } from 'react';

interface SidebarProps {
  onOpenBuilder: () => void;
}

export function Sidebar({ onOpenBuilder }: SidebarProps) {
  const { scenarios, selectedScenario, selectScenario, runScenario } = useStore();
  const [search, setSearch] = useState('');
  const [selectedSuite, setSelectedSuite] = useState<string>('');
  const [selectedTag, setSelectedTag] = useState<string>('');
  const [selectedScenarios, setSelectedScenarios] = useState<Set<string>>(new Set());
  const [isRunning, setIsRunning] = useState(false);

  // Get unique suites and tags
  const suites = useMemo(() => {
    const uniqueSuites = Array.from(new Set(scenarios.map(s => s.suite))).sort();
    return uniqueSuites;
  }, [scenarios]);

  const tags = useMemo(() => {
    const allTags = scenarios.flatMap(s => s.metadata?.tags || []);
    const uniqueTags = Array.from(new Set(allTags)).sort();
    return uniqueTags;
  }, [scenarios]);

  const filteredScenarios = scenarios.filter(s => {
    const matchesSearch = s.description.toLowerCase().includes(search.toLowerCase()) ||
      s.id.toLowerCase().includes(search.toLowerCase());
    const matchesSuite = !selectedSuite || s.suite === selectedSuite;
    const matchesTag = !selectedTag || (s.metadata?.tags || []).includes(selectedTag);
    return matchesSearch && matchesSuite && matchesTag;
  });

  const toggleScenario = (id: string) => {
    setSelectedScenarios(prev => {
      const newSet = new Set(prev);
      if (newSet.has(id)) {
        newSet.delete(id);
      } else {
        newSet.add(id);
      }
      return newSet;
    });
  };

  const toggleAll = () => {
    if (selectedScenarios.size === filteredScenarios.length) {
      setSelectedScenarios(new Set());
    } else {
      setSelectedScenarios(new Set(filteredScenarios.map(s => s.id)));
    }
  };

  const handleRunSelected = async () => {
    if (selectedScenarios.size === 0) return;

    setIsRunning(true);
    try {
      // Run scenarios in parallel
      await Promise.all(
        Array.from(selectedScenarios).map(id => runScenario(id))
      );
    } catch (error) {
      console.error('Failed to run scenarios:', error);
    } finally {
      setIsRunning(false);
      setSelectedScenarios(new Set());
    }
  };

  return (
    <div className="w-[420px] bg-slate-800 border-r border-slate-700 flex flex-col">
      {/* Search and Filters */}
      <div className="p-4 border-b border-slate-700 space-y-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
          <input
            type="text"
            placeholder="Search scenarios..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-900 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-violet-500"
          />
        </div>

        {/* Suite Filter */}
        <select
          value={selectedSuite}
          onChange={e => setSelectedSuite(e.target.value)}
          className="w-full px-3 py-2 bg-slate-900 border border-slate-600 rounded-lg text-white text-sm focus:outline-none focus:border-violet-500"
        >
          <option value="">All Suites</option>
          {suites.map(suite => (
            <option key={suite} value={suite}>
              {suite}
            </option>
          ))}
        </select>

        {/* Tag Filter */}
        <select
          value={selectedTag}
          onChange={e => setSelectedTag(e.target.value)}
          className="w-full px-3 py-2 bg-slate-900 border border-slate-600 rounded-lg text-white text-sm focus:outline-none focus:border-violet-500"
        >
          <option value="">All Tags</option>
          {tags.map(tag => (
            <option key={tag} value={tag}>
              {tag}
            </option>
          ))}
        </select>

        {/* Bulk Actions */}
        {filteredScenarios.length > 0 && (
          <div className="flex gap-2 pt-2 border-t border-slate-700">
            <button
              onClick={toggleAll}
              className="flex items-center gap-2 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-white text-sm rounded transition-colors flex-1"
            >
              {selectedScenarios.size === filteredScenarios.length ? (
                <><CheckSquare size={16} /> Deselect All</>
              ) : (
                <><Square size={16} /> Select All</>
              )}
            </button>
            <button
              onClick={handleRunSelected}
              disabled={selectedScenarios.size === 0 || isRunning}
              className="flex items-center gap-2 px-3 py-1.5 bg-purple-600 hover:bg-purple-700 text-white text-sm rounded transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex-1"
            >
              <PlayCircle size={16} />
              {isRunning ? 'Running...' : `Run ${selectedScenarios.size || ''}`}
            </button>
          </div>
        )}
      </div>

      {/* Scenario List */}
      <div className="flex-1 overflow-y-auto">
        {filteredScenarios.length === 0 ? (
          <div className="p-8 text-center text-slate-400">
            <Clock size={48} className="mx-auto mb-4 opacity-50" />
            <p className="text-sm">No scenarios found</p>
            <p className="text-xs mt-2">Run <code className="px-2 py-1 bg-slate-900 rounded">npx evaldeck scan</code> to generate</p>
          </div>
        ) : (
          filteredScenarios.map(scenario => {
            const isSelected = selectedScenarios.has(scenario.id);
            const isActive = selectedScenario?.id === scenario.id;

            return (
              <div
                key={scenario.id}
                className={`w-full border-b border-slate-700 transition-colors ${
                  isActive ? 'bg-slate-700' : 'hover:bg-slate-700/50'
                }`}
              >
                <div className="flex items-start gap-3 px-4 py-3">
                  {/* Checkbox */}
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleScenario(scenario.id)}
                    className="mt-1 w-4 h-4 rounded border-slate-600 bg-slate-800 text-violet-600 focus:ring-violet-500 focus:ring-offset-slate-900 cursor-pointer"
                  />

                  {/* Content - clickable to select */}
                  <button
                    onClick={() => selectScenario(scenario.id)}
                    className="flex-1 text-left min-w-0"
                  >
                    <h3 className="font-medium text-white text-sm truncate">{scenario.id}</h3>
                    <p className="text-xs text-slate-400 mt-1 line-clamp-2">{scenario.description}</p>

                    <div className="flex gap-2 mt-2 flex-wrap">
                      <span className="text-xs px-2 py-0.5 rounded bg-slate-600 text-slate-300">
                        {scenario.suite}
                      </span>
                      {scenario.metadata?.tags && scenario.metadata.tags.slice(0, 2).map(tag => (
                        <span key={tag} className="text-xs px-2 py-0.5 rounded bg-violet-500/20 text-violet-300">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Footer */}
      <div className="p-4 border-t border-slate-700">
        <button
          onClick={onOpenBuilder}
          className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white rounded-lg transition-all shadow-lg shadow-violet-500/50 font-medium"
        >
          <Sparkles size={18} />
          New Scenario
        </button>
      </div>
    </div>
  );
}
