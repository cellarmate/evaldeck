import { useEffect, useState } from 'react';
import { Wrench, Search, FileCode, Tag, CheckCircle2, XCircle } from 'lucide-react';

interface ToolMetadata {
  name: string;
  description?: string;
  path: string;
  exportContext?: string;
  hasSchema?: boolean;
  usedInPrompts?: string[];
}

export function ToolLibrary() {
  const [tools, setTools] = useState<ToolMetadata[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTool, setSelectedTool] = useState<ToolMetadata | null>(null);
  const [filterContext, setFilterContext] = useState<string>('all');

  useEffect(() => {
    fetchTools();
  }, []);

  const fetchTools = async () => {
    try {
      const response = await fetch('/api/tools');
      const data = await response.json();
      setTools(data);
    } catch (error) {
      console.error('Failed to fetch tools:', error);
    } finally {
      setLoading(false);
    }
  };

  // Group tools by name
  const toolsByName = tools.reduce((acc, tool) => {
    if (!acc[tool.name]) {
      acc[tool.name] = [];
    }
    acc[tool.name].push(tool);
    return acc;
  }, {} as Record<string, ToolMetadata[]>);

  // Get unique export contexts
  const contexts = Array.from(new Set(tools.map((t) => t.exportContext).filter(Boolean))) as string[];

  const filteredTools = Object.entries(toolsByName).filter(([name, toolGroup]) => {
    const matchesSearch =
      name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      toolGroup.some((t) => t.description?.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesContext =
      filterContext === 'all' ||
      toolGroup.some((t) => t.exportContext === filterContext);

    return matchesSearch && matchesContext;
  });

  return (
    <div className="flex-1 flex overflow-hidden">
      {/* Tool List */}
      <div className="w-1/3 border-r border-violet-500/20 bg-slate-900/50 flex flex-col">
        <div className="p-6 border-b border-violet-500/20">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-blue-500/20 rounded-lg">
              <Wrench className="text-blue-400" size={24} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">Tool Library</h2>
              <p className="text-sm text-slate-400">
                {Object.keys(toolsByName).length} unique tools ({tools.length} total)
              </p>
            </div>
          </div>

          <div className="relative mb-3">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input
              type="text"
              placeholder="Search tools..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-slate-800/50 border border-violet-500/20 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-violet-500/50 focus:ring-2 focus:ring-violet-500/20"
            />
          </div>

          {/* Context Filter */}
          <div className="flex gap-2 overflow-x-auto pb-2">
            <button
              onClick={() => setFilterContext('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                filterContext === 'all'
                  ? 'bg-violet-500/30 text-violet-300 border border-violet-500/50'
                  : 'bg-slate-800/50 text-slate-400 border border-violet-500/10 hover:border-violet-500/30'
              }`}
            >
              All
            </button>
            {contexts.map((context) => (
              <button
                key={context}
                onClick={() => setFilterContext(context)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                  filterContext === context
                    ? 'bg-violet-500/30 text-violet-300 border border-violet-500/50'
                    : 'bg-slate-800/50 text-slate-400 border border-violet-500/10 hover:border-violet-500/30'
                }`}
              >
                {context}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-slate-400">Loading tools...</div>
            </div>
          ) : filteredTools.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-slate-400 p-8">
              <Wrench size={48} className="mb-4 opacity-50" />
              <p className="text-center">No tools found</p>
              <p className="text-sm text-center mt-2">Run evaldeck scan to discover tools</p>
            </div>
          ) : (
            <div className="p-4 space-y-3">
              {filteredTools.map(([name, toolGroup]) => {
                const primaryTool = toolGroup[0];
                const hasMultiple = toolGroup.length > 1;

                return (
                  <button
                    key={name}
                    onClick={() => setSelectedTool(primaryTool)}
                    className={`w-full text-left p-4 rounded-lg border transition-all ${
                      selectedTool?.name === name
                        ? 'bg-blue-500/20 border-blue-500/50 shadow-lg shadow-blue-500/20'
                        : 'bg-slate-800/30 border-violet-500/10 hover:bg-slate-800/50 hover:border-violet-500/30'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div className="flex-1">
                        <div className="font-semibold text-white mb-1 font-mono text-sm">
                          {name}
                        </div>
                        {hasMultiple && (
                          <div className="text-xs text-blue-400 mb-1">
                            {toolGroup.length} implementations
                          </div>
                        )}
                      </div>
                      {primaryTool.hasSchema ? (
                        <CheckCircle2 size={18} className="text-green-400 flex-shrink-0" />
                      ) : (
                        <XCircle size={18} className="text-slate-500 flex-shrink-0" />
                      )}
                    </div>

                    <div className="text-sm text-slate-300 line-clamp-2 mb-3">
                      {primaryTool.description || 'No description available'}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {primaryTool.exportContext && (
                        <div className="flex items-center gap-1 px-2 py-1 bg-violet-500/20 border border-violet-500/30 rounded text-xs text-violet-300">
                          {primaryTool.exportContext}
                        </div>
                      )}
                      {primaryTool.usedInPrompts && primaryTool.usedInPrompts.length > 0 && (
                        <div className="flex items-center gap-1 px-2 py-1 bg-amber-500/20 border border-amber-500/30 rounded text-xs text-amber-300">
                          {primaryTool.usedInPrompts.length} prompts
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Tool Detail */}
      <div className="flex-1 bg-slate-900/30 overflow-y-auto">
        {selectedTool ? (
          <div className="p-8">
            <div className="max-w-4xl mx-auto">
              {/* Header */}
              <div className="mb-6">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center gap-3">
                    <h1 className="text-3xl font-bold text-white font-mono">
                      {selectedTool.name}
                    </h1>
                    {selectedTool.hasSchema ? (
                      <div className="flex items-center gap-1 px-3 py-1 bg-green-500/20 border border-green-500/30 rounded-lg text-sm text-green-300">
                        <CheckCircle2 size={16} />
                        Has Schema
                      </div>
                    ) : (
                      <div className="flex items-center gap-1 px-3 py-1 bg-slate-700/30 border border-slate-600/30 rounded-lg text-sm text-slate-400">
                        <XCircle size={16} />
                        No Schema
                      </div>
                    )}
                  </div>
                </div>

                {selectedTool.description && (
                  <p className="text-lg text-slate-300 mb-4">{selectedTool.description}</p>
                )}

                <div className="flex items-center gap-2 text-sm text-slate-400">
                  <FileCode size={16} />
                  {selectedTool.path}
                </div>
              </div>

              {/* Export Context */}
              {selectedTool.exportContext && (
                <div className="mb-6 p-4 bg-violet-500/10 border border-violet-500/30 rounded-lg">
                  <div className="text-sm text-violet-400 mb-1">Export Context</div>
                  <div className="text-xl font-bold text-violet-300 font-mono">
                    {selectedTool.exportContext}
                  </div>
                </div>
              )}

              {/* Used in Prompts */}
              {selectedTool.usedInPrompts && selectedTool.usedInPrompts.length > 0 && (
                <div className="mb-6">
                  <h3 className="font-semibold text-white mb-3 flex items-center gap-2">
                    <Tag size={18} className="text-amber-400" />
                    Used in Prompts ({selectedTool.usedInPrompts.length})
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {selectedTool.usedInPrompts.map((prompt, idx) => (
                      <div
                        key={idx}
                        className="px-3 py-1.5 bg-amber-500/20 border border-amber-500/30 rounded-lg text-sm text-amber-300"
                      >
                        {prompt}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* All Implementations */}
              {toolsByName[selectedTool.name] && toolsByName[selectedTool.name].length > 1 && (
                <div>
                  <h3 className="font-semibold text-white mb-3">
                    All Implementations ({toolsByName[selectedTool.name].length})
                  </h3>
                  <div className="space-y-3">
                    {toolsByName[selectedTool.name].map((impl, idx) => (
                      <div
                        key={idx}
                        className="p-4 bg-slate-800/50 border border-violet-500/20 rounded-lg"
                      >
                        <div className="flex items-start justify-between mb-2">
                          <div className="flex-1">
                            <div className="font-mono text-sm text-violet-300 mb-1">
                              {impl.exportContext || 'Unknown Context'}
                            </div>
                            <div className="text-xs text-slate-400">{impl.path}</div>
                          </div>
                          {impl.hasSchema && (
                            <CheckCircle2 size={16} className="text-green-400 flex-shrink-0" />
                          )}
                        </div>
                        {impl.description && (
                          <div className="text-sm text-slate-300 mt-2">
                            {impl.description}
                          </div>
                        )}
                        {impl.usedInPrompts && impl.usedInPrompts.length > 0 && (
                          <div className="mt-2 text-xs text-amber-400">
                            Used in {impl.usedInPrompts.length} prompts
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center h-full text-slate-400">
            <div className="text-center">
              <Wrench size={48} className="mx-auto mb-4 opacity-50" />
              <p>Select a tool to view details</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
