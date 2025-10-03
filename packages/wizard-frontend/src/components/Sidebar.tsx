import { useStore } from '../store';
import { Search, Plus, Clock } from 'lucide-react';
import { useState, useMemo } from 'react';

export function Sidebar() {
  const { scenarios, selectedScenario, selectScenario, createBlankScenario } = useStore();
  const [search, setSearch] = useState('');
  const [selectedSuite, setSelectedSuite] = useState<string>('');
  const [selectedTag, setSelectedTag] = useState<string>('');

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

  const getDifficultyColor = (difficulty?: string) => {
    switch (difficulty) {
      case 'easy': return 'bg-green-500/20 text-green-400';
      case 'medium': return 'bg-yellow-500/20 text-yellow-400';
      case 'hard': return 'bg-red-500/20 text-red-400';
      default: return 'bg-slate-500/20 text-slate-400';
    }
  };

  return (
    <div className="w-80 bg-slate-800 border-r border-slate-700 flex flex-col">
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
      </div>

      {/* Scenario List */}
      <div className="flex-1 overflow-y-auto">
        {filteredScenarios.length === 0 ? (
          <div className="p-8 text-center text-slate-400">
            <Clock size={48} className="mx-auto mb-4 opacity-50" />
            <p className="text-sm">No scenarios found</p>
            <p className="text-xs mt-2">Run <code className="px-2 py-1 bg-slate-900 rounded">npx evaldeck init</code> to generate</p>
          </div>
        ) : (
          filteredScenarios.map(scenario => (
            <button
              key={scenario.id}
              onClick={() => selectScenario(scenario.id)}
              className={`w-full text-left px-4 py-3 border-b border-slate-700 hover:bg-slate-700/50 transition-colors ${
                selectedScenario?.id === scenario.id ? 'bg-slate-700' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <h3 className="font-medium text-white text-sm truncate">{scenario.id}</h3>
                  <p className="text-xs text-slate-400 mt-1 line-clamp-2">{scenario.description}</p>

                  <div className="flex gap-2 mt-2">
                    {scenario.metadata?.difficulty && (
                      <span className={`text-xs px-2 py-0.5 rounded ${getDifficultyColor(scenario.metadata.difficulty)}`}>
                        {scenario.metadata.difficulty}
                      </span>
                    )}
                    <span className="text-xs px-2 py-0.5 rounded bg-slate-600 text-slate-300">
                      {scenario.suite}
                    </span>
                  </div>
                </div>
              </div>
            </button>
          ))
        )}
      </div>

      {/* Footer */}
      <div className="p-4 border-t border-slate-700">
        <button
          onClick={() => createBlankScenario()}
          className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg transition-colors"
        >
          <Plus size={18} />
          New Scenario
        </button>
      </div>
    </div>
  );
}
