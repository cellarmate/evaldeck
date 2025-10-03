import { useEffect, useState } from 'react';
import { Database, Search, ChevronDown, ChevronRight } from 'lucide-react';

interface Fixture {
  name: string;
  path: string;
  data: any;
}

export function FixturesLibrary() {
  const [fixtures, setFixtures] = useState<Fixture[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFixture, setSelectedFixture] = useState<Fixture | null>(null);

  useEffect(() => {
    fetchFixtures();
  }, []);

  const fetchFixtures = async () => {
    try {
      const response = await fetch('/api/fixtures');
      const data = await response.json();
      setFixtures(data);

      // Auto-select first fixture
      if (data.length > 0) {
        setSelectedFixture(data[0]);
      }
    } catch (error) {
      console.error('Failed to fetch fixtures:', error);
    } finally {
      setLoading(false);
    }
  };

  const filteredFixtures = fixtures.filter(
    (f) =>
      f.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="flex-1 flex overflow-hidden">
      {/* Fixture List */}
      <div className="w-1/4 border-r border-violet-500/20 bg-slate-900/50 flex flex-col">
        <div className="p-6 border-b border-violet-500/20">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-violet-500/20 rounded-lg">
              <Database className="text-violet-400" size={24} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">Fixtures</h2>
              <p className="text-sm text-slate-400">{fixtures.length} fixtures available</p>
            </div>
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input
              type="text"
              placeholder="Search fixtures..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-slate-800/50 border border-violet-500/20 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-violet-500/50 focus:ring-2 focus:ring-violet-500/20"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-slate-400">Loading fixtures...</div>
            </div>
          ) : filteredFixtures.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-slate-400 p-8">
              <Database size={48} className="mb-4 opacity-50" />
              <p className="text-center">No fixtures found</p>
              <p className="text-sm text-center mt-2">Generate fixtures to see them here</p>
            </div>
          ) : (
            <div className="p-4 space-y-2">
              {filteredFixtures.map((fixture, idx) => (
                <button
                  key={idx}
                  onClick={() => setSelectedFixture(fixture)}
                  className={`w-full text-left p-4 rounded-lg border transition-all ${
                    selectedFixture === fixture
                      ? 'bg-violet-500/20 border-violet-500/50 shadow-lg shadow-violet-500/20'
                      : 'bg-slate-800/30 border-violet-500/10 hover:bg-slate-800/50 hover:border-violet-500/30'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Database size={16} className="text-violet-400" />
                    <span className="font-semibold text-white capitalize">{fixture.name}</span>
                  </div>
                  <div className="text-xs text-slate-400 mt-1 truncate">
                    {fixture.path.split('/').pop()}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Fixture Detail */}
      <div className="flex-1 bg-slate-900/30 overflow-y-auto">
        {selectedFixture ? (
          <div className="p-8">
            <div className="max-w-5xl mx-auto">
              {/* Header */}
              <div className="mb-6">
                <h1 className="text-3xl font-bold text-white capitalize mb-2">
                  {selectedFixture.name}
                </h1>
                <div className="flex items-center gap-2 text-sm text-slate-400">
                  <Database size={16} />
                  {selectedFixture.path}
                </div>
              </div>

              {/* Stats */}
              <div className="grid grid-cols-3 gap-4 mb-6">
                <div className="p-4 bg-slate-800/50 border border-violet-500/20 rounded-lg">
                  <div className="text-sm text-slate-400 mb-1">Type</div>
                  <div className="text-xl font-bold text-white capitalize">
                    {selectedFixture.name}
                  </div>
                </div>
                <div className="p-4 bg-slate-800/50 border border-violet-500/20 rounded-lg">
                  <div className="text-sm text-slate-400 mb-1">Keys</div>
                  <div className="text-xl font-bold text-white">
                    {Object.keys(selectedFixture.data).length}
                  </div>
                </div>
                <div className="p-4 bg-slate-800/50 border border-violet-500/20 rounded-lg">
                  <div className="text-sm text-slate-400 mb-1">Size</div>
                  <div className="text-xl font-bold text-white">
                    {(JSON.stringify(selectedFixture.data).length / 1024).toFixed(1)} KB
                  </div>
                </div>
              </div>

              {/* JSON Viewer */}
              <div className="mb-6">
                <h3 className="font-semibold text-white mb-3 flex items-center gap-2">
                  Data Preview
                </h3>
                <div className="bg-slate-800/50 border border-violet-500/20 rounded-lg overflow-hidden">
                  <JsonTree data={selectedFixture.data} level={0} />
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center h-full text-slate-400">
            <div className="text-center">
              <Database size={48} className="mx-auto mb-4 opacity-50" />
              <p>Select a fixture to view details</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Recursive JSON Tree Component with expand/collapse
function JsonTree({ data, level = 0 }: { data: any; level: number }) {
  const [expanded, setExpanded] = useState(level < 2); // Auto-expand first 2 levels

  if (data === null) {
    return <span className="text-slate-500">null</span>;
  }

  if (data === undefined) {
    return <span className="text-slate-500">undefined</span>;
  }

  if (typeof data === 'string') {
    return <span className="text-green-400">"{data}"</span>;
  }

  if (typeof data === 'number') {
    return <span className="text-blue-400">{data}</span>;
  }

  if (typeof data === 'boolean') {
    return <span className="text-purple-400">{data.toString()}</span>;
  }

  if (Array.isArray(data)) {
    if (data.length === 0) {
      return <span className="text-slate-400">[]</span>;
    }

    return (
      <div>
        <button
          onClick={() => setExpanded(!expanded)}
          className="inline-flex items-center gap-1 text-slate-300 hover:text-white transition-colors"
        >
          {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          <span className="text-slate-400">[{data.length} items]</span>
        </button>
        {expanded && (
          <div className="ml-4 border-l border-violet-500/20 pl-4 mt-1">
            {data.map((item, idx) => (
              <div key={idx} className="py-1">
                <span className="text-slate-500 mr-2">{idx}:</span>
                <JsonTree data={item} level={level + 1} />
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (typeof data === 'object') {
    const keys = Object.keys(data);
    if (keys.length === 0) {
      return <span className="text-slate-400">{'{}'}</span>;
    }

    return (
      <div>
        <button
          onClick={() => setExpanded(!expanded)}
          className="inline-flex items-center gap-1 text-slate-300 hover:text-white transition-colors"
        >
          {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          <span className="text-slate-400">{'{'}{keys.length} keys{'}'}</span>
        </button>
        {expanded && (
          <div className="ml-4 border-l border-violet-500/20 pl-4 mt-1">
            {keys.map((key) => (
              <div key={key} className="py-1">
                <span className="text-violet-300 mr-2">"{key}":</span>
                <JsonTree data={data[key]} level={level + 1} />
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return <span className="text-slate-400">{String(data)}</span>;
}
