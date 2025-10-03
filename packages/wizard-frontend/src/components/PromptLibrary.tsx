import { useEffect, useState } from 'react';
import { MessageSquare, Search, Play, FileCode, Tag, Sparkles } from 'lucide-react';
import { PromptPlayground } from './PromptPlayground';

interface DynamicVariable {
  placeholder: string;
  type: string;
  code?: string;
  variablePath?: string;
  defaultMock?: any;
}

interface PromptMetadata {
  path: string;
  type: string;
  content: string;
  variables?: DynamicVariable[];
  requiredTools?: string[];
  contextHints?: {
    fileName?: string;
    exportName?: string;
    variableName?: string;
    relatedPrompts?: string[];
  };
  charCount?: number;
}

export function PromptLibrary() {
  const [prompts, setPrompts] = useState<PromptMetadata[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPrompt, setSelectedPrompt] = useState<PromptMetadata | null>(null);
  const [showPlayground, setShowPlayground] = useState(false);

  useEffect(() => {
    fetchPrompts();
  }, []);

  const fetchPrompts = async () => {
    try {
      const response = await fetch('/api/prompts');
      const data = await response.json();
      setPrompts(data);
    } catch (error) {
      console.error('Failed to fetch prompts:', error);
    } finally {
      setLoading(false);
    }
  };

  const filteredPrompts = prompts.filter(
    (p) =>
      p.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.contextHints?.exportName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.path.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="flex-1 flex overflow-hidden">
      {/* Prompt List */}
      <div className="w-1/3 border-r border-violet-500/20 bg-slate-900/50 flex flex-col">
        <div className="p-6 border-b border-violet-500/20">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-2 bg-violet-500/20 rounded-lg">
              <MessageSquare className="text-violet-400" size={24} />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">Prompt Library</h2>
              <p className="text-sm text-slate-400">{prompts.length} prompts found</p>
            </div>
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input
              type="text"
              placeholder="Search prompts..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-slate-800/50 border border-violet-500/20 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-violet-500/50 focus:ring-2 focus:ring-violet-500/20"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <div className="text-slate-400">Loading prompts...</div>
            </div>
          ) : filteredPrompts.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-slate-400 p-8">
              <MessageSquare size={48} className="mb-4 opacity-50" />
              <p className="text-center">No prompts found</p>
              <p className="text-sm text-center mt-2">Run evaldeck scan to discover prompts</p>
            </div>
          ) : (
            <div className="p-4 space-y-3">
              {filteredPrompts.map((prompt, idx) => (
                <button
                  key={idx}
                  onClick={() => setSelectedPrompt(prompt)}
                  className={`w-full text-left p-4 rounded-lg border transition-all ${
                    selectedPrompt === prompt
                      ? 'bg-violet-500/20 border-violet-500/50 shadow-lg shadow-violet-500/20'
                      : 'bg-slate-800/30 border-violet-500/10 hover:bg-slate-800/50 hover:border-violet-500/30'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="flex-1">
                      <div className="font-semibold text-white mb-1">
                        {prompt.contextHints?.exportName || 'Unnamed Prompt'}
                      </div>
                      <div className="text-xs text-slate-400 truncate">
                        {prompt.contextHints?.fileName || prompt.path.split('/').pop()}
                      </div>
                    </div>
                    {prompt.variables && prompt.variables.length > 0 && (
                      <div className="flex items-center gap-1 px-2 py-1 bg-amber-500/20 border border-amber-500/30 rounded text-xs text-amber-300">
                        <Sparkles size={12} />
                        {prompt.variables.length}
                      </div>
                    )}
                  </div>

                  <div className="text-sm text-slate-300 line-clamp-2 mb-3">
                    {prompt.content.substring(0, 120)}...
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="flex items-center gap-1 px-2 py-1 bg-slate-700/30 rounded text-xs text-slate-400">
                      <FileCode size={12} />
                      {prompt.charCount?.toLocaleString()} chars
                    </div>
                    {prompt.requiredTools && prompt.requiredTools.length > 0 && (
                      <div className="flex items-center gap-1 px-2 py-1 bg-blue-500/20 border border-blue-500/30 rounded text-xs text-blue-300">
                        {prompt.requiredTools.length} tools
                      </div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Prompt Detail */}
      <div className="flex-1 bg-slate-900/30 overflow-y-auto">
        {selectedPrompt ? (
          <div className="p-8">
            <div className="max-w-4xl mx-auto">
              {/* Header */}
              <div className="mb-6">
                <div className="flex items-start justify-between mb-2">
                  <h1 className="text-3xl font-bold text-white">
                    {selectedPrompt.contextHints?.exportName || 'Prompt'}
                  </h1>
                  <button
                    onClick={() => setShowPlayground(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-violet-600 to-purple-600 text-white rounded-lg hover:shadow-lg hover:shadow-violet-500/50 transition-all font-medium"
                  >
                    <Play size={18} />
                    Test Prompt
                  </button>
                </div>
                <div className="flex items-center gap-2 text-sm text-slate-400">
                  <FileCode size={16} />
                  {selectedPrompt.path}
                </div>
              </div>

              {/* Stats */}
              <div className="grid grid-cols-3 gap-4 mb-6">
                <div className="p-4 bg-slate-800/50 border border-violet-500/20 rounded-lg">
                  <div className="text-sm text-slate-400 mb-1">Character Count</div>
                  <div className="text-2xl font-bold text-white">
                    {selectedPrompt.charCount?.toLocaleString()}
                  </div>
                </div>
                <div className="p-4 bg-slate-800/50 border border-violet-500/20 rounded-lg">
                  <div className="text-sm text-slate-400 mb-1">Dynamic Variables</div>
                  <div className="text-2xl font-bold text-white">
                    {selectedPrompt.variables?.length || 0}
                  </div>
                </div>
                <div className="p-4 bg-slate-800/50 border border-violet-500/20 rounded-lg">
                  <div className="text-sm text-slate-400 mb-1">Required Tools</div>
                  <div className="text-2xl font-bold text-white">
                    {selectedPrompt.requiredTools?.length || 0}
                  </div>
                </div>
              </div>

              {/* Dynamic Variables */}
              {selectedPrompt.variables && selectedPrompt.variables.length > 0 && (
                <div className="mb-6 p-4 bg-amber-500/10 border border-amber-500/30 rounded-lg">
                  <div className="flex items-center gap-2 mb-3">
                    <Sparkles className="text-amber-400" size={20} />
                    <h3 className="font-semibold text-amber-300">Dynamic Variables</h3>
                  </div>
                  <div className="space-y-2">
                    {selectedPrompt.variables.map((variable, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between p-3 bg-slate-800/50 rounded border border-amber-500/20"
                      >
                        <div>
                          <div className="text-sm font-mono text-amber-200">
                            {variable.code || variable.variablePath || variable.placeholder}
                          </div>
                          <div className="text-xs text-slate-400 mt-1">
                            Type: {variable.type}
                          </div>
                        </div>
                        {variable.defaultMock && (
                          <div className="text-xs text-slate-400 font-mono">
                            {JSON.stringify(variable.defaultMock)}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Required Tools */}
              {selectedPrompt.requiredTools && selectedPrompt.requiredTools.length > 0 && (
                <div className="mb-6">
                  <h3 className="font-semibold text-white mb-3 flex items-center gap-2">
                    <Tag size={18} className="text-blue-400" />
                    Required Tools ({selectedPrompt.requiredTools.length})
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {selectedPrompt.requiredTools.map((tool, idx) => (
                      <div
                        key={idx}
                        className="px-3 py-1.5 bg-blue-500/20 border border-blue-500/30 rounded-lg text-sm text-blue-300 font-mono"
                      >
                        {tool}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Prompt Content */}
              <div className="mb-6">
                <h3 className="font-semibold text-white mb-3">Prompt Content</h3>
                <div className="p-4 bg-slate-800/50 border border-violet-500/20 rounded-lg">
                  <pre className="text-sm text-slate-300 whitespace-pre-wrap font-mono leading-relaxed">
                    {selectedPrompt.content}
                  </pre>
                </div>
              </div>

              {/* Related Prompts */}
              {selectedPrompt.contextHints?.relatedPrompts &&
                selectedPrompt.contextHints.relatedPrompts.length > 0 && (
                  <div>
                    <h3 className="font-semibold text-white mb-3">
                      Related Prompts ({selectedPrompt.contextHints.relatedPrompts.length})
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {selectedPrompt.contextHints.relatedPrompts.map((related, idx) => (
                        <div
                          key={idx}
                          className="px-3 py-1.5 bg-violet-500/20 border border-violet-500/30 rounded-lg text-sm text-violet-300"
                        >
                          {related}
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
              <MessageSquare size={48} className="mx-auto mb-4 opacity-50" />
              <p>Select a prompt to view details</p>
            </div>
          </div>
        )}
      </div>

      {/* Prompt Playground Modal */}
      {showPlayground && selectedPrompt && (
        <PromptPlayground
          prompt={selectedPrompt}
          onClose={() => setShowPlayground(false)}
        />
      )}
    </div>
  );
}
