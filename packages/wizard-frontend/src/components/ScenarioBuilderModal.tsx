import { useState, useEffect, useRef } from 'react';
import { X, Search, Check, ChevronRight, Sparkles, Plus, Trash2, Code2 } from 'lucide-react';
import type { PromptMetadata, ToolMetadata, Scenario, Turn, Action, FixtureItem } from '../types';

interface ScenarioBuilderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (scenario: Scenario) => Promise<void>;
  editingScenario?: Scenario | null;
}

type BuilderStep =
  | 'prompt-selection'
  | 'tool-selection'
  | 'fixture-selection'
  | 'scenario-details'
  | 'turn-builder';

export function ScenarioBuilderModal({ isOpen, onClose, onSave, editingScenario }: ScenarioBuilderModalProps) {
  const [step, setStep] = useState<BuilderStep>('prompt-selection');
  const [prompts, setPrompts] = useState<PromptMetadata[]>([]);
  const [tools, setTools] = useState<ToolMetadata[]>([]);
  const [fixtures, setFixtures] = useState<FixtureItem[]>([]);

  // Builder state
  const [selectedPrompt, setSelectedPrompt] = useState<PromptMetadata | null>(null);
  const [selectedTools, setSelectedTools] = useState<Set<string>>(new Set());
  const [selectedFixtures, setSelectedFixtures] = useState<Set<string>>(new Set());
  const [fixturesPosition, setFixturesPosition] = useState<'before' | 'after'>('after');

  // Scenario details
  const [scenarioId, setScenarioId] = useState('');
  const [suite, setSuite] = useState('custom');
  const [description, setDescription] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [turns, setTurns] = useState<Turn[]>([]);

  // UI state
  const [promptSearch, setPromptSearch] = useState('');
  const [toolSearch, setToolSearch] = useState('');
  const [logs, setLogs] = useState<string[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const logsRef = useRef<HTMLDivElement>(null);

  // Load data
  useEffect(() => {
    if (isOpen) {
      loadPrompts();
      loadTools();
      loadFixtures();

      // If editing, populate fields
      if (editingScenario) {
        setScenarioId(editingScenario.id);
        setSuite(editingScenario.suite);
        setDescription(editingScenario.description);
        setTags(editingScenario.metadata?.tags || []);
        setTurns(editingScenario.turns);
        setStep('scenario-details');
      } else {
        resetBuilder();
      }
    }
  }, [isOpen, editingScenario]);

  // Auto-scroll logs
  useEffect(() => {
    if (logsRef.current) {
      logsRef.current.scrollTop = logsRef.current.scrollHeight;
    }
  }, [logs]);

  const resetBuilder = () => {
    setStep('prompt-selection');
    setSelectedPrompt(null);
    setSelectedTools(new Set());
    setSelectedFixtures(new Set());
    setFixturesPosition('after');
    setScenarioId('');
    setSuite('custom');
    setDescription('');
    setTags([]);
    setTurns([]);
    setLogs([]);
    setPromptSearch('');
    setToolSearch('');
  };

  const loadPrompts = async () => {
    addLog('📡 Loading prompts from scan results...');
    try {
      const res = await fetch('/api/prompts');
      const data = await res.json();
      setPrompts(data);
      addLog(`✓ Loaded ${data.length} prompts`);
    } catch (error) {
      addLog(`✗ Failed to load prompts: ${error}`);
    }
  };

  const loadTools = async () => {
    addLog('🔧 Loading tools from scan results...');
    try {
      const res = await fetch('/api/tools');
      const data = await res.json();
      setTools(data);
      addLog(`✓ Loaded ${data.length} tools`);
    } catch (error) {
      addLog(`✗ Failed to load tools: ${error}`);
    }
  };

  const loadFixtures = async () => {
    addLog('📦 Loading fixtures...');
    try {
      const res = await fetch('/api/fixtures');
      const data = await res.json();
      setFixtures(data);
      addLog(`✓ Loaded ${data.length} fixtures`);
    } catch (error) {
      addLog(`✗ Failed to load fixtures: ${error}`);
    }
  };

  const addLog = (message: string) => {
    setLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${message}`]);
  };

  const handlePromptSelect = (prompt: PromptMetadata) => {
    setSelectedPrompt(prompt);
    addLog(`✓ Selected prompt: ${prompt.contextHints?.exportName || 'unnamed'}`);

    // Auto-select tools mentioned in prompt if available
    if (prompt.requiredTools && prompt.requiredTools.length > 0) {
      const toolSet = new Set(prompt.requiredTools);
      setSelectedTools(toolSet);
      addLog(`✓ Auto-selected ${toolSet.size} tools mentioned in prompt`);
    }
  };

  const toggleTool = (toolName: string) => {
    const newSet = new Set(selectedTools);
    if (newSet.has(toolName)) {
      newSet.delete(toolName);
      addLog(`- Removed tool: ${toolName}`);
    } else {
      newSet.add(toolName);
      addLog(`+ Added tool: ${toolName}`);
    }
    setSelectedTools(newSet);
  };

  const toggleFixture = (fixtureName: string) => {
    const newSet = new Set(selectedFixtures);
    if (newSet.has(fixtureName)) {
      newSet.delete(fixtureName);
      addLog(`- Removed fixture: ${fixtureName}`);
    } else {
      newSet.add(fixtureName);
      addLog(`+ Added fixture: ${fixtureName}`);
    }
    setSelectedFixtures(newSet);
  };

  const addTurn = () => {
    setTurns([...turns, { role: 'user', content: '' }]);
  };

  const updateTurn = (index: number, turn: Turn) => {
    const newTurns = [...turns];
    newTurns[index] = turn;
    setTurns(newTurns);
  };

  const deleteTurn = (index: number) => {
    setTurns(turns.filter((_, i) => i !== index));
  };

  const handleSave = async () => {
    if (!selectedPrompt) {
      addLog('✗ Error: No prompt selected');
      return;
    }

    addLog('💾 Creating scenario...');
    setIsGenerating(true);

    try {
      const scenario: Scenario = {
        id: scenarioId || `custom_${Date.now()}`,
        suite,
        description,
        metadata: {
          tags,
          promptId: selectedPrompt.contextHints?.exportName || selectedPrompt.path,
          selectedFixtures: Array.from(selectedFixtures),
          fixturesPosition,
          source_files: [selectedPrompt.path],
        },
        turns,
      };

      await onSave(scenario);
      addLog('✓ Scenario created successfully!');
      setTimeout(() => {
        onClose();
        resetBuilder();
      }, 1000);
    } catch (error) {
      addLog(`✗ Failed to save scenario: ${error}`);
    } finally {
      setIsGenerating(false);
    }
  };

  const canProceed = () => {
    switch (step) {
      case 'prompt-selection':
        return selectedPrompt !== null;
      case 'tool-selection':
        return selectedTools.size > 0;
      case 'fixture-selection':
        return true; // Optional step
      case 'scenario-details':
        return scenarioId && suite && description;
      case 'turn-builder':
        return turns.length > 0;
      default:
        return false;
    }
  };

  const filteredPrompts = prompts.filter(p =>
    !promptSearch ||
    p.content.toLowerCase().includes(promptSearch.toLowerCase()) ||
    p.contextHints?.exportName?.toLowerCase().includes(promptSearch.toLowerCase()) ||
    p.path.toLowerCase().includes(promptSearch.toLowerCase())
  );

  const filteredTools = tools.filter(t =>
    !toolSearch ||
    t.name.toLowerCase().includes(toolSearch.toLowerCase()) ||
    t.description?.toLowerCase().includes(toolSearch.toLowerCase())
  );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm">
      <div className="relative w-[95vw] h-[90vh] bg-gradient-to-br from-slate-900 via-slate-900 to-purple-900/20 rounded-2xl border border-violet-500/30 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-violet-500/30 bg-slate-900/50 backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <div className="relative">
              <div className="absolute inset-0 bg-violet-500 blur-xl opacity-50" />
              <Sparkles className="relative text-violet-400" size={24} />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-white">
                {editingScenario ? 'Edit Scenario' : 'Build New Scenario'}
              </h2>
              <p className="text-sm text-slate-400">
                Step {['prompt-selection', 'tool-selection', 'fixture-selection', 'scenario-details', 'turn-builder'].indexOf(step) + 1} of 5
                {' • '}
                {step === 'prompt-selection' && 'Choose a system prompt'}
                {step === 'tool-selection' && 'Select available tools'}
                {step === 'fixture-selection' && 'Pick fixtures for context'}
                {step === 'scenario-details' && 'Configure scenario details'}
                {step === 'turn-builder' && 'Build conversation turns'}
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              onClose();
              resetBuilder();
            }}
            className="p-2 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
          >
            <X size={24} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 flex overflow-hidden">
          {/* Main Builder Area */}
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto p-6">
              {/* STEP 1: Prompt Selection */}
              {step === 'prompt-selection' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-3 mb-6">
                    <div className="p-3 bg-violet-500/20 rounded-lg border border-violet-500/30">
                      <Code2 className="text-violet-400" size={24} />
                    </div>
                    <div>
                      <h3 className="text-xl font-semibold text-white">Select System Prompt</h3>
                      <p className="text-sm text-slate-400">Choose the AI prompt that will guide the conversation</p>
                    </div>
                  </div>

                  <div className="relative">
                    <Search className="absolute left-3 top-3 text-slate-400" size={18} />
                    <input
                      type="text"
                      placeholder="Search prompts by name, content, or file..."
                      value={promptSearch}
                      onChange={(e) => setPromptSearch(e.target.value)}
                      className="w-full pl-10 pr-4 py-3 bg-slate-800/50 border border-violet-500/30 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-violet-500"
                    />
                  </div>

                  <div className="grid gap-3">
                    {filteredPrompts.map((prompt) => (
                      <button
                        key={prompt.path}
                        onClick={() => handlePromptSelect(prompt)}
                        className={`p-4 rounded-lg border-2 transition-all text-left ${
                          selectedPrompt?.path === prompt.path
                            ? 'border-violet-500 bg-violet-500/20'
                            : 'border-slate-700 bg-slate-800/30 hover:border-violet-500/50 hover:bg-slate-800/50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-2">
                              <h4 className="font-semibold text-white truncate">
                                {prompt.contextHints?.exportName || 'Unnamed Prompt'}
                              </h4>
                              {selectedPrompt?.path === prompt.path && (
                                <Check className="text-violet-400 flex-shrink-0" size={18} />
                              )}
                            </div>
                            <p className="text-xs text-slate-400 mb-2">{prompt.path}</p>
                            <p className="text-sm text-slate-300 line-clamp-2">{prompt.content.substring(0, 200)}...</p>
                            {prompt.requiredTools && prompt.requiredTools.length > 0 && (
                              <div className="mt-2 flex items-center gap-2 text-xs">
                                <span className="text-slate-400">Tools:</span>
                                <div className="flex flex-wrap gap-1">
                                  {prompt.requiredTools.map(tool => (
                                    <span key={tool} className="px-2 py-0.5 bg-violet-500/20 text-violet-300 rounded">
                                      {tool}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* STEP 2: Tool Selection */}
              {step === 'tool-selection' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-3 mb-6">
                    <div className="p-3 bg-violet-500/20 rounded-lg border border-violet-500/30">
                      <Check className="text-violet-400" size={24} />
                    </div>
                    <div>
                      <h3 className="text-xl font-semibold text-white">Select Available Tools</h3>
                      <p className="text-sm text-slate-400">Choose which function tools the AI can call</p>
                    </div>
                  </div>

                  <div className="relative">
                    <Search className="absolute left-3 top-3 text-slate-400" size={18} />
                    <input
                      type="text"
                      placeholder="Search tools by name or description..."
                      value={toolSearch}
                      onChange={(e) => setToolSearch(e.target.value)}
                      className="w-full pl-10 pr-4 py-3 bg-slate-800/50 border border-violet-500/30 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-violet-500"
                    />
                  </div>

                  <div className="flex items-center justify-between p-3 bg-slate-800/30 rounded-lg border border-violet-500/20">
                    <span className="text-sm text-slate-400">
                      {selectedTools.size} of {filteredTools.length} tools selected
                    </span>
                    <div className="flex gap-2">
                      <button
                        onClick={() => setSelectedTools(new Set(filteredTools.map(t => t.name)))}
                        className="text-xs px-3 py-1 bg-violet-500/20 text-violet-300 rounded hover:bg-violet-500/30"
                      >
                        Select All
                      </button>
                      <button
                        onClick={() => setSelectedTools(new Set())}
                        className="text-xs px-3 py-1 bg-slate-700/50 text-slate-300 rounded hover:bg-slate-700"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-2">
                    {filteredTools.map((tool) => (
                      <button
                        key={tool.name}
                        onClick={() => toggleTool(tool.name)}
                        className={`p-3 rounded-lg border transition-all text-left ${
                          selectedTools.has(tool.name)
                            ? 'border-violet-500 bg-violet-500/20'
                            : 'border-slate-700 bg-slate-800/30 hover:border-violet-500/50'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <h4 className="font-mono text-sm text-white">{tool.name}</h4>
                              {selectedTools.has(tool.name) && (
                                <Check className="text-violet-400" size={16} />
                              )}
                            </div>
                            {tool.description && (
                              <p className="text-xs text-slate-400 mt-1">{tool.description}</p>
                            )}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* STEP 3: Fixture Selection */}
              {step === 'fixture-selection' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-3 mb-6">
                    <div className="p-3 bg-violet-500/20 rounded-lg border border-violet-500/30">
                      <Check className="text-violet-400" size={24} />
                    </div>
                    <div>
                      <h3 className="text-xl font-semibold text-white">Select Fixtures (Optional)</h3>
                      <p className="text-sm text-slate-400">Choose test data to provide context for the AI</p>
                    </div>
                  </div>

                  <div className="p-4 bg-slate-800/30 rounded-lg border border-violet-500/20 space-y-3">
                    <label className="flex items-center gap-3">
                      <span className="text-sm font-medium text-white">Fixture Injection Position:</span>
                      <select
                        value={fixturesPosition}
                        onChange={(e) => setFixturesPosition(e.target.value as 'before' | 'after')}
                        className="px-3 py-1.5 bg-slate-700 border border-violet-500/30 rounded text-white text-sm"
                      >
                        <option value="after">After system prompt (default)</option>
                        <option value="before">Before system prompt</option>
                      </select>
                    </label>
                    <p className="text-xs text-slate-400">
                      Controls where fixture context appears relative to the system instructions
                    </p>
                  </div>

                  <div className="grid gap-3">
                    {fixtures.map((fixture) => (
                      <button
                        key={fixture.name}
                        onClick={() => toggleFixture(fixture.name)}
                        className={`p-4 rounded-lg border-2 transition-all text-left ${
                          selectedFixtures.has(fixture.name)
                            ? 'border-violet-500 bg-violet-500/20'
                            : 'border-slate-700 bg-slate-800/30 hover:border-violet-500/50'
                        }`}
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-2">
                              <h4 className="font-semibold text-white">{fixture.name}</h4>
                              {selectedFixtures.has(fixture.name) && (
                                <Check className="text-violet-400" size={18} />
                              )}
                            </div>
                            <p className="text-xs text-slate-400 mb-2">{fixture.path}</p>
                            <pre className="text-xs text-slate-300 bg-slate-900/50 p-2 rounded overflow-auto max-h-32">
                              {JSON.stringify(fixture.data, null, 2)}
                            </pre>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* STEP 4: Scenario Details */}
              {step === 'scenario-details' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-3 mb-6">
                    <div className="p-3 bg-violet-500/20 rounded-lg border border-violet-500/30">
                      <Code2 className="text-violet-400" size={24} />
                    </div>
                    <div>
                      <h3 className="text-xl font-semibold text-white">Scenario Configuration</h3>
                      <p className="text-sm text-slate-400">Set up scenario metadata and properties</p>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-white mb-2">Scenario ID *</label>
                      <input
                        type="text"
                        value={scenarioId}
                        onChange={(e) => setScenarioId(e.target.value)}
                        placeholder="e.g., test_wine_query_001"
                        className="w-full px-4 py-3 bg-slate-800/50 border border-violet-500/30 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-violet-500"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-white mb-2">Suite *</label>
                      <input
                        type="text"
                        value={suite}
                        onChange={(e) => setSuite(e.target.value)}
                        placeholder="e.g., wine-management"
                        className="w-full px-4 py-3 bg-slate-800/50 border border-violet-500/30 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-violet-500"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-white mb-2">Description *</label>
                      <textarea
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Describe what this scenario tests..."
                        rows={3}
                        className="w-full px-4 py-3 bg-slate-800/50 border border-violet-500/30 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-violet-500 resize-none"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-white mb-2">Tags (comma-separated)</label>
                      <input
                        type="text"
                        value={tags.join(', ')}
                        onChange={(e) => setTags(e.target.value.split(',').map(t => t.trim()).filter(Boolean))}
                        placeholder="e.g., query, basic, wine"
                        className="w-full px-4 py-3 bg-slate-800/50 border border-violet-500/30 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-violet-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 5: Turn Builder */}
              {step === 'turn-builder' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-3">
                      <div className="p-3 bg-violet-500/20 rounded-lg border border-violet-500/30">
                        <Check className="text-violet-400" size={24} />
                      </div>
                      <div>
                        <h3 className="text-xl font-semibold text-white">Build Conversation Turns</h3>
                        <p className="text-sm text-slate-400">Define the test conversation flow</p>
                      </div>
                    </div>
                    <button
                      onClick={addTurn}
                      className="flex items-center gap-2 px-4 py-2 bg-violet-500 hover:bg-violet-600 text-white rounded-lg transition-colors"
                    >
                      <Plus size={18} />
                      Add Turn
                    </button>
                  </div>

                  <div className="space-y-3">
                    {turns.map((turn, index) => (
                      <TurnEditor
                        key={index}
                        turn={turn}
                        index={index}
                        onChange={(t) => updateTurn(index, t)}
                        onDelete={() => deleteTurn(index)}
                        availableTools={Array.from(selectedTools)}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Navigation Footer */}
            <div className="border-t border-violet-500/30 bg-slate-900/50 px-6 py-4">
              <div className="flex items-center justify-between">
                <button
                  onClick={() => {
                    const steps: BuilderStep[] = ['prompt-selection', 'tool-selection', 'fixture-selection', 'scenario-details', 'turn-builder'];
                    const currentIndex = steps.indexOf(step);
                    if (currentIndex > 0) {
                      setStep(steps[currentIndex - 1]);
                    }
                  }}
                  disabled={step === 'prompt-selection'}
                  className="px-6 py-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Back
                </button>

                <div className="flex gap-2">
                  {step !== 'turn-builder' ? (
                    <button
                      onClick={() => {
                        const steps: BuilderStep[] = ['prompt-selection', 'tool-selection', 'fixture-selection', 'scenario-details', 'turn-builder'];
                        const currentIndex = steps.indexOf(step);
                        setStep(steps[currentIndex + 1]);
                      }}
                      disabled={!canProceed()}
                      className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-violet-500/50"
                    >
                      Next
                      <ChevronRight size={18} />
                    </button>
                  ) : (
                    <button
                      onClick={handleSave}
                      disabled={!canProceed() || isGenerating}
                      className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-green-500/50"
                    >
                      {isGenerating ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          Saving...
                        </>
                      ) : (
                        <>
                          <Check size={18} />
                          {editingScenario ? 'Update Scenario' : 'Create Scenario'}
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Logs Sidebar */}
          <div className="w-96 border-l border-violet-500/30 bg-slate-900/80 flex flex-col">
            <div className="px-4 py-3 border-b border-violet-500/30">
              <h3 className="text-sm font-semibold text-white">Build Log</h3>
              <p className="text-xs text-slate-400">Real-time builder activity</p>
            </div>
            <div
              ref={logsRef}
              className="flex-1 overflow-y-auto p-4 font-mono text-xs text-slate-300 space-y-1"
              style={{ background: 'linear-gradient(180deg, rgba(15,23,42,0.8) 0%, rgba(15,23,42,0.95) 100%)' }}
            >
              {logs.map((log, i) => (
                <div key={i} className="text-green-400 opacity-90">
                  {log}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// Turn Editor Component
interface TurnEditorProps {
  turn: Turn;
  index: number;
  onChange: (turn: Turn) => void;
  onDelete: () => void;
  availableTools: string[];
}

function TurnEditor({ turn, index, onChange, onDelete, availableTools }: TurnEditorProps) {
  if (turn.role === 'user') {
    return (
      <div className="p-4 bg-slate-800/50 border border-violet-500/30 rounded-lg">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-semibold text-white">Turn {index + 1}: User Message</span>
          <button
            onClick={onDelete}
            className="p-1 hover:bg-red-500/20 rounded text-red-400 hover:text-red-300 transition-colors"
          >
            <Trash2 size={16} />
          </button>
        </div>
        <textarea
          value={turn.content}
          onChange={(e) => onChange({ ...turn, content: e.target.value })}
          placeholder="What does the user say?"
          rows={2}
          className="w-full px-3 py-2 bg-slate-900/50 border border-slate-700 rounded text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-violet-500 resize-none"
        />
      </div>
    );
  }

  return (
    <div className="p-4 bg-slate-800/50 border border-violet-500/30 rounded-lg space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-white">Turn {index + 1}: Expected Assistant Actions</span>
        <button
          onClick={onDelete}
          className="p-1 hover:bg-red-500/20 rounded text-red-400 hover:text-red-300 transition-colors"
        >
          <Trash2 size={16} />
        </button>
      </div>

      {/* Actions */}
      {turn.actions && turn.actions.map((action, actionIndex) => (
        <div key={actionIndex} className="p-3 bg-slate-900/50 rounded border border-slate-700">
          {action.type === 'tool_call' ? (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-400">Tool Call</label>
              <select
                value={action.tool}
                onChange={(e) => {
                  const newActions = [...turn.actions];
                  newActions[actionIndex] = { ...action, tool: e.target.value };
                  onChange({ ...turn, actions: newActions });
                }}
                className="w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded text-white text-sm"
              >
                <option value="">Select tool...</option>
                {availableTools.map(tool => (
                  <option key={tool} value={tool}>{tool}</option>
                ))}
              </select>
            </div>
          ) : (
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-400">Expectation</label>
              <textarea
                value={action.expectation}
                onChange={(e) => {
                  const newActions = [...turn.actions];
                  newActions[actionIndex] = { ...action, expectation: e.target.value };
                  onChange({ ...turn, actions: newActions });
                }}
                placeholder="What should the assistant do?"
                rows={2}
                className="w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded text-white text-sm placeholder-slate-500 resize-none"
              />
            </div>
          )}
        </div>
      ))}

      <button
        onClick={() => {
          const newActions = [...(turn.actions || []), { type: 'expectation', expectation: '' } as Action];
          onChange({ ...turn, actions: newActions });
        }}
        className="text-xs px-3 py-1.5 bg-violet-500/20 text-violet-300 rounded hover:bg-violet-500/30"
      >
        + Add Expectation
      </button>
    </div>
  );
}
