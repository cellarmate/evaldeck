import { useEffect, useState } from 'react';
import { MessageSquare, Search, Play, FileCode, Sparkles, Copy, Save, Wrench } from 'lucide-react';
import { PromptPlayground } from './PromptPlayground';
import { useStore } from '../store';
import type { PromptMetadata as StorePromptMetadata } from '../types';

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
  const { tools, updatePrompt, createPromptVariant } = useStore();
  const [prompts, setPrompts] = useState<PromptMetadata[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPrompt, setSelectedPrompt] = useState<PromptMetadata | null>(null);
  const [showPlayground, setShowPlayground] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [editedTools, setEditedTools] = useState<string[]>([]);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [showVariantDialog, setShowVariantDialog] = useState(false);
  const [variantName, setVariantName] = useState('');

  useEffect(() => {
    fetchPrompts();
  }, []);

  useEffect(() => {
    if (selectedPrompt) {
      setEditedTools(selectedPrompt.requiredTools || []);
    }
  }, [selectedPrompt]);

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

  const toggleTool = (toolName: string) => {
    if (editedTools.includes(toolName)) {
      setEditedTools(editedTools.filter(t => t !== toolName));
    } else {
      setEditedTools([...editedTools, toolName]);
    }
  };

  const handleSaveTools = async () => {
    if (!selectedPrompt) return;

    setSaveStatus('saving');
    try {
      const updatedPrompt: StorePromptMetadata = {
        ...selectedPrompt,
        type: selectedPrompt.type as 'template' | 'system' | 'function',
        requiredTools: editedTools,
      };

      await updatePrompt(updatedPrompt);

      // Update local state
      setSelectedPrompt({
        ...selectedPrompt,
        requiredTools: editedTools,
      });

      await fetchPrompts();
      setSaveStatus('saved');
      setEditMode(false);
      setTimeout(() => setSaveStatus('idle'), 2000);
    } catch (error) {
      console.error('Failed to save tools:', error);
      setSaveStatus('idle');
    }
  };

  const handleCreateVariant = async () => {
    if (!selectedPrompt || !variantName.trim()) return;

    try {
      const promptToVariant: StorePromptMetadata = {
        ...selectedPrompt,
        type: selectedPrompt.type as 'template' | 'system' | 'function',
      };

      await createPromptVariant(promptToVariant, variantName);
      setShowVariantDialog(false);
      setVariantName('');
      await fetchPrompts();
    } catch (error) {
      console.error('Failed to create variant:', error);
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
                  <div className="flex gap-2">
                    <button
                      onClick={() => setShowVariantDialog(true)}
                      className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-all font-medium"
                    >
                      <Copy size={18} />
                      Create Variant
                    </button>
                    <button
                      onClick={() => setShowPlayground(true)}
                      className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-violet-600 to-purple-600 text-white rounded-lg hover:shadow-lg hover:shadow-violet-500/50 transition-all font-medium"
                    >
                      <Play size={18} />
                      Test Prompt
                    </button>
                  </div>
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

              {/* Tool Association */}
              <div className="mb-6 p-6 bg-blue-900/10 border border-blue-500/30 rounded-lg">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold text-white flex items-center gap-2">
                    <Wrench size={18} className="text-blue-400" />
                    Associated Tools ({editMode ? editedTools.length : (selectedPrompt.requiredTools?.length || 0)})
                  </h3>
                  <div className="flex gap-2">
                    {editMode ? (
                      <>
                        <button
                          onClick={() => {
                            setEditMode(false);
                            setEditedTools(selectedPrompt.requiredTools || []);
                          }}
                          className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-white rounded text-sm transition-all"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={handleSaveTools}
                          disabled={saveStatus === 'saving'}
                          className="flex items-center gap-2 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-sm transition-all disabled:opacity-50"
                        >
                          <Save size={14} />
                          {saveStatus === 'saving' ? 'Saving...' : saveStatus === 'saved' ? 'Saved!' : 'Save'}
                        </button>
                      </>
                    ) : (
                      <button
                        onClick={() => setEditMode(true)}
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-sm transition-all"
                      >
                        Edit Tools
                      </button>
                    )}
                  </div>
                </div>

                {editMode ? (
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                    {Array.from(new Map(tools.map(tool => [tool.name, tool])).values()).map((tool) => {
                      const isSelected = editedTools.includes(tool.name);
                      return (
                        <label
                          key={tool.name}
                          className={`flex items-center gap-2 px-3 py-2 rounded cursor-pointer transition-all ${
                            isSelected
                              ? 'bg-blue-500/30 border border-blue-500/50 text-blue-200'
                              : 'bg-slate-800/50 border border-slate-600 text-slate-300 hover:bg-slate-700/50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleTool(tool.name)}
                            className="w-4 h-4 rounded border-slate-600"
                          />
                          <span className="text-sm font-mono truncate">{tool.name}</span>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {(selectedPrompt.requiredTools && selectedPrompt.requiredTools.length > 0) ? (
                      selectedPrompt.requiredTools.map((tool, idx) => (
                        <div
                          key={idx}
                          className="px-3 py-1.5 bg-blue-500/20 border border-blue-500/30 rounded-lg text-sm text-blue-300 font-mono"
                        >
                          {tool}
                        </div>
                      ))
                    ) : (
                      <div className="text-sm text-slate-400 italic">No tools associated</div>
                    )}
                  </div>
                )}
              </div>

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

      {/* Create Variant Dialog */}
      {showVariantDialog && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-slate-800 border border-violet-500/30 rounded-lg p-6 max-w-md w-full">
            <h2 className="text-xl font-bold text-white mb-4">Create Prompt Variant</h2>
            <p className="text-sm text-slate-400 mb-4">
              Create a new version of "{selectedPrompt?.contextHints?.exportName}" for testing tweaks.
            </p>
            <input
              type="text"
              value={variantName}
              onChange={(e) => setVariantName(e.target.value)}
              placeholder="Variant name (e.g., 'v2', 'experimental')"
              className="w-full px-4 py-2 bg-slate-900 border border-violet-500/20 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-violet-500/50 mb-4"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && variantName.trim()) {
                  handleCreateVariant();
                }
              }}
            />
            <div className="flex gap-2 justify-end">
              <button
                onClick={() => {
                  setShowVariantDialog(false);
                  setVariantName('');
                }}
                className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-all"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateVariant}
                disabled={!variantName.trim()}
                className="px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Create Variant
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
