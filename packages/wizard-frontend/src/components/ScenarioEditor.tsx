import { useStore } from '../store';
import { useState, useEffect, useMemo } from 'react';
import { Save, PlayCircle, Plus, Trash2, MessageSquare, Settings, CheckCircle2, AlertCircle, Database } from 'lucide-react';
import type { Turn, UserTurn, AssistantExpectedTurn, Action, ToolMetadata, ScanResult } from '../types';

// Comprehensive model list - Updated with 2025 models
const AI_MODELS = [
  // OpenAI
  { value: 'gpt-5', label: 'GPT-5', provider: 'OpenAI' },
  { value: 'gpt-5-mini', label: 'GPT-5 Mini', provider: 'OpenAI' },
  { value: 'gpt-5-nano', label: 'GPT-5 Nano', provider: 'OpenAI' },
  { value: 'gpt-4-1', label: 'GPT-4.1', provider: 'OpenAI' },
  { value: 'gpt-4-1-mini', label: 'GPT-4.1 Mini', provider: 'OpenAI' },
  { value: 'gpt-4o', label: 'GPT-4o', provider: 'OpenAI' },
  { value: 'gpt-4o-mini', label: 'GPT-4o Mini', provider: 'OpenAI' },
  { value: 'o3', label: 'o3', provider: 'OpenAI' },
  { value: 'o3-mini', label: 'o3 Mini', provider: 'OpenAI' },
  { value: 'o3-pro', label: 'o3 Pro', provider: 'OpenAI' },
  { value: 'o1', label: 'o1', provider: 'OpenAI' },
  { value: 'o1-mini', label: 'o1 Mini', provider: 'OpenAI' },
  { value: 'o1-pro', label: 'o1 Pro', provider: 'OpenAI' },

  // Anthropic
  { value: 'claude-sonnet-4-5-20250929', label: 'Claude Sonnet 4.5', provider: 'Anthropic' },
  { value: 'claude-sonnet-4-20250514', label: 'Claude Sonnet 4', provider: 'Anthropic' },
  { value: 'claude-opus-4-1-20250805', label: 'Claude Opus 4.1', provider: 'Anthropic' },
  { value: 'claude-3-7-sonnet-20250219', label: 'Claude 3.7 Sonnet', provider: 'Anthropic' },
  { value: 'claude-3-5-sonnet-20241022', label: 'Claude 3.5 Sonnet', provider: 'Anthropic' },
  { value: 'claude-3-5-haiku-20241022', label: 'Claude 3.5 Haiku', provider: 'Anthropic' },

  // Google
  { value: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', provider: 'Google' },
  { value: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', provider: 'Google' },
  { value: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash', provider: 'Google' },
  { value: 'gemini-1.5-pro', label: 'Gemini 1.5 Pro', provider: 'Google' },
  { value: 'gemini-1.5-flash', label: 'Gemini 1.5 Flash', provider: 'Google' },
];

export function ScenarioEditor() {
  const { selectedScenario, scenarios, results, updateScenario, runScenario, fixtures } = useStore();
  const [editedScenario, setEditedScenario] = useState(selectedScenario);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [runStatus, setRunStatus] = useState<'idle' | 'running' | 'complete'>('idle');
  const [scanResults, setScanResults] = useState<ScanResult | null>(null);
  const [selectedPromptId, setSelectedPromptId] = useState<string | null>(null);
  const suiteOptions = Array.from(new Set(scenarios.map(s => s.suite))).sort();

  const latestJudge = useMemo(() => {
    if (!selectedScenario) return null;
    for (const run of results) {
      const match = run.results?.find((r) => r.scenarioId === selectedScenario.id);
      if (match?.judgeOutput) {
        return match.judgeOutput;
      }
    }
    return null;
  }, [results, selectedScenario]);

  // Load scan results on mount
  useEffect(() => {
    const loadScanResults = async () => {
      try {
        const res = await fetch('/api/scan-results');
        const data = await res.json();
        setScanResults(data);
      } catch (error) {
        console.error('Failed to load scan results:', error);
      }
    };
    loadScanResults();
  }, []);

  // Helper to create unique prompt ID
  const getPromptId = (prompt: any) => {
    const exportName = prompt.contextHints?.exportName || prompt.contextHints?.variableName || '';
    return `${prompt.path}::${exportName}`;
  };

  // Helper to find prompt by ID
  const findPromptById = (id: string) => {
    if (!scanResults) return null;
    return scanResults.prompts.find(p => getPromptId(p) === id);
  };

  // Get available tools based on selected prompt (sorted alphabetically)
  const availableTools = useMemo(() => {
    if (!scanResults) return [];

    let tools = scanResults.tools;

    // If a prompt is selected, filter tools to those associated with it
    if (selectedPromptId) {
      const prompt = findPromptById(selectedPromptId);
      if (prompt && prompt.requiredTools && prompt.requiredTools.length > 0) {
        tools = scanResults.tools.filter(t => prompt.requiredTools!.includes(t.name));
      }
    }

    // Sort alphabetically by name
    return tools.sort((a, b) => a.name.localeCompare(b.name));
  }, [scanResults, selectedPromptId]);

  // Sync editedScenario when selectedScenario changes
  useEffect(() => {
    if (selectedScenario) {
      // Default all fixtures to selected if none are set
      const defaultFixtures = selectedScenario.metadata?.selectedFixtures || fixtures.map(f => f.name);

      setEditedScenario({
        ...selectedScenario,
        suite: selectedScenario.suite || 'custom',
        metadata: {
          ...selectedScenario.metadata,
          testModel: selectedScenario.metadata?.testModel || 'gpt-4o',
          selectedFixtures: defaultFixtures,
          fixturesPosition: selectedScenario.metadata?.fixturesPosition || 'before',
        },
      });
      // Set selected prompt from scenario metadata
      setSelectedPromptId(selectedScenario.metadata?.promptId || null);
    } else {
      setEditedScenario(null);
      setSelectedPromptId(null);
    }
    setSaveStatus('idle');
  }, [selectedScenario, fixtures]);

  const handlePromptChange = (promptId: string) => {
    setSelectedPromptId(promptId || null);
    if (editedScenario) {
      setEditedScenario({
        ...editedScenario,
        metadata: {
          ...editedScenario.metadata,
          promptId: promptId,
        },
      });
    }
  };

  if (!selectedScenario) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-900">
        <div className="text-center text-slate-400">
          <Settings size={64} className="mx-auto mb-4 opacity-30" />
          <p className="text-lg">Select a scenario to edit</p>
        </div>
      </div>
    );
  }

  const handleSave = async () => {
    if (!editedScenario) return;
    if (!editedScenario.id?.trim()) {
      setSaveStatus('error');
      return;
    }

    setSaveStatus('saving');
    try {
      await updateScenario(editedScenario);
      setSaveStatus('saved');
      setTimeout(() => setSaveStatus('idle'), 2000);
    } catch (error) {
      console.error('Failed to save:', error);
      setSaveStatus('error');
      setTimeout(() => setSaveStatus('idle'), 3000);
    }
  };

  const handleRun = async () => {
    if (!editedScenario) return;

    // Use the test model from metadata
    const model = editedScenario.metadata?.testModel || 'gpt-4o';

    setRunStatus('running');
    try {
      await runScenario(editedScenario.id, { model });
      setRunStatus('complete');
      setTimeout(() => setRunStatus('idle'), 3000);
    } catch (error) {
      console.error('Failed to run scenario:', error);
      setRunStatus('idle');
    }
  };

  const addUserTurn = () => {
    if (!editedScenario) return;

    const newTurn: UserTurn = {
      role: 'user',
      content: '',
    };

    setEditedScenario({
      ...editedScenario,
      turns: [...editedScenario.turns, newTurn],
    });
  };

  const addAssistantTurn = () => {
    if (!editedScenario) return;

    const newTurn: AssistantExpectedTurn = {
      role: 'assistant_expected',
      actions: [],
    };

    setEditedScenario({
      ...editedScenario,
      turns: [...editedScenario.turns, newTurn],
    });
  };

  const updateTurn = (index: number, turn: Turn) => {
    if (!editedScenario) return;

    const newTurns = [...editedScenario.turns];
    newTurns[index] = turn;

    setEditedScenario({
      ...editedScenario,
      turns: newTurns,
    });
  };

  const deleteTurn = (index: number) => {
    if (!editedScenario) return;

    setEditedScenario({
      ...editedScenario,
      turns: editedScenario.turns.filter((_, i) => i !== index),
    });
  };

  const toggleFixture = (fixtureName: string) => {
    if (!editedScenario) return;

    const selectedFixtures = editedScenario.metadata?.selectedFixtures || [];
    const newFixtures = selectedFixtures.includes(fixtureName)
      ? selectedFixtures.filter(f => f !== fixtureName)
      : [...selectedFixtures, fixtureName];

    setEditedScenario({
      ...editedScenario,
      metadata: {
        ...editedScenario.metadata,
        selectedFixtures: newFixtures,
      },
    });
  };

  return (
    <div className="flex-1 flex flex-col bg-slate-900">
      {/* Editor Header */}
      <div className="bg-slate-800 border-b border-slate-700 px-6 py-4">
        <div className="flex items-start justify-between gap-6">
          {/* Left Side - Config */}
          <div className="flex flex-col gap-3 flex-1 max-w-2xl">
            {/* Scenario ID and Suite */}
            <div className="flex gap-2">
              <input
                className="flex-1 px-3 py-2 bg-slate-900 border border-slate-600 rounded-lg text-white text-sm focus:outline-none focus:border-violet-500"
                value={editedScenario?.id ?? ''}
                onChange={(e) =>
                  editedScenario && setEditedScenario({ ...editedScenario, id: e.target.value.trim() })
                }
                placeholder="scenario_id"
              />
              <select
                className="px-3 py-2 bg-slate-900 border border-slate-600 rounded-lg text-white text-sm focus:outline-none focus:border-violet-500"
                value={editedScenario?.suite ?? 'custom'}
                onChange={(e) =>
                  editedScenario && setEditedScenario({ ...editedScenario, suite: e.target.value })
                }
              >
                {[editedScenario?.suite, ...suiteOptions]
                  .filter(Boolean)
                  .filter((value, index, arr) => arr.indexOf(value) === index)
                  .map(option => (
                    <option key={option} value={option as string}>
                      {option}
                    </option>
                  ))}
                <option value="custom">custom</option>
              </select>
            </div>

            {/* Description */}
            <textarea
              className="w-full px-3 py-2 bg-slate-900 border border-slate-600 rounded-lg text-white text-sm focus:outline-none focus:border-violet-500"
              value={editedScenario?.description ?? ''}
              onChange={(e) =>
                editedScenario && setEditedScenario({ ...editedScenario, description: e.target.value })
              }
              placeholder="Scenario description"
              rows={2}
            />

            {/* Tags */}
            <input
              className="px-3 py-2 bg-slate-900 border border-slate-600 rounded-lg text-white text-sm focus:outline-none focus:border-violet-500"
              value={(editedScenario?.metadata?.tags ?? []).join(', ')}
              onChange={(e) =>
                editedScenario &&
                  setEditedScenario({
                    ...editedScenario,
                    metadata: {
                      ...editedScenario.metadata,
                      tags: e.target.value
                        .split(',')
                        .map(tag => tag.trim())
                        .filter(Boolean),
                    },
                  })
              }
              placeholder="tags (comma separated)"
            />

            {/* Prompt Selection */}
            <div className="bg-violet-900/20 border border-violet-500/30 rounded-lg p-3">
              <label className="block text-xs font-medium text-violet-300 mb-2">
                Test Prompt
                {selectedPromptId && scanResults && (
                  <span className="ml-2 text-slate-400">
                    ({availableTools.length} tool{availableTools.length !== 1 ? 's' : ''} available)
                  </span>
                )}
              </label>
              <select
                className="w-full px-3 py-2 bg-slate-900 border border-slate-600 rounded-lg text-white text-sm focus:outline-none focus:border-violet-500"
                value={selectedPromptId || ''}
                onChange={(e) => handlePromptChange(e.target.value)}
              >
                <option value="">No prompt selected (all tools available)</option>
                {scanResults?.prompts.map((prompt) => {
                  const promptId = getPromptId(prompt);
                  const displayName = prompt.contextHints?.exportName || prompt.contextHints?.variableName || 'Unnamed';
                  const fileName = prompt.contextHints?.fileName || prompt.path.split('/').pop();
                  const toolCount = prompt.requiredTools?.length || 0;
                  return (
                    <option key={promptId} value={promptId}>
                      {displayName} — {fileName} ({toolCount} tool{toolCount !== 1 ? 's' : ''})
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Fixtures */}
            {fixtures.length > 0 && (
              <div className="bg-emerald-900/20 border border-emerald-500/30 rounded-lg p-3">
                <div className="flex items-center justify-between mb-2">
                  <label className="flex items-center gap-2 text-xs font-medium text-emerald-300">
                    <Database size={14} />
                    Fixtures ({editedScenario?.metadata?.selectedFixtures?.length || 0} selected)
                  </label>
                  <select
                    className="px-2 py-1 bg-slate-900 border border-slate-600 rounded text-xs text-white focus:outline-none focus:border-emerald-500"
                    value={editedScenario?.metadata?.fixturesPosition || 'before'}
                    onChange={(e) =>
                      editedScenario &&
                        setEditedScenario({
                          ...editedScenario,
                          metadata: {
                            ...editedScenario.metadata,
                            fixturesPosition: e.target.value as 'before' | 'after',
                          },
                        })
                    }
                  >
                    <option value="before">Attach Before Prompt</option>
                    <option value="after">Attach After Prompt</option>
                  </select>
                </div>
                <div className="flex flex-wrap gap-2 max-h-24 overflow-y-auto">
                  {fixtures.map(fixture => {
                    const isSelected = editedScenario?.metadata?.selectedFixtures?.includes(fixture.name) || false;
                    return (
                      <label
                        key={fixture.name}
                        className={`flex items-center gap-1.5 px-2 py-1 rounded text-xs cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-emerald-500/30 text-emerald-200 border border-emerald-500/50'
                            : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleFixture(fixture.name)}
                          className="w-3 h-3"
                        />
                        {fixture.name}
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {latestJudge && (
              <div className="px-3 py-2 bg-slate-900 border border-violet-500/40 rounded-lg text-xs text-slate-300 flex items-center justify-between">
                <span>Last judge verdict: {latestJudge.passed ? '✅ pass' : '❌ fail'}</span>
                <span className="text-slate-500">{latestJudge.model}</span>
              </div>
            )}
          </div>

          {/* Right Side - Actions */}
          <div className="flex flex-col gap-3">
            {/* Test Model */}
            <div className="bg-violet-900/20 border border-violet-500/30 rounded-lg p-3">
              <label className="block text-xs font-medium text-violet-300 mb-2">
                Test Model
              </label>
              <select
                className="w-full px-3 py-2 bg-slate-900 border border-slate-600 rounded-lg text-white text-sm focus:outline-none focus:border-violet-500"
                value={editedScenario?.metadata?.testModel || 'gpt-4o'}
                onChange={(e) =>
                  editedScenario &&
                    setEditedScenario({
                      ...editedScenario,
                      metadata: {
                        ...editedScenario.metadata,
                        testModel: e.target.value,
                      },
                    })
                }
              >
                {AI_MODELS.map(model => (
                  <option key={model.value} value={model.value}>
                    {model.label} ({model.provider})
                  </option>
                ))}
              </select>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-2">
              <button
                onClick={handleSave}
                disabled={saveStatus === 'saving'}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all ${
                  saveStatus === 'saved'
                    ? 'bg-green-600 text-white'
                    : saveStatus === 'error'
                    ? 'bg-red-600 text-white'
                    : 'bg-violet-600 hover:bg-violet-700 text-white'
                } disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                {saveStatus === 'saved' ? (
                  <>
                    <CheckCircle2 size={18} />
                    Saved!
                  </>
                ) : saveStatus === 'error' ? (
                  <>
                    <AlertCircle size={18} />
                    Error
                  </>
                ) : (
                  <>
                    <Save size={18} />
                    {saveStatus === 'saving' ? 'Saving...' : 'Save'}
                  </>
                )}
              </button>
              <button
                onClick={handleRun}
                disabled={runStatus === 'running'}
                className="flex items-center gap-2 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <PlayCircle size={18} />
                {runStatus === 'running' ? 'Running...' : runStatus === 'complete' ? 'Complete!' : 'Run'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Turns Editor */}
      <div className="flex-1 overflow-y-auto p-6 space-y-4">
        {editedScenario?.turns.map((turn, index) => (
          <div key={index} className="relative">
            {turn.role === 'user' ? (
              <UserTurnEditor
                turn={turn}
                onChange={(updated) => updateTurn(index, updated)}
                onDelete={() => deleteTurn(index)}
              />
            ) : (
              <AssistantTurnEditor
                turn={turn}
                onChange={(updated) => updateTurn(index, updated)}
                onDelete={() => deleteTurn(index)}
                availableTools={availableTools}
              />
            )}
          </div>
        ))}

        {/* Add Turn Buttons */}
        <div className="flex gap-3 pt-4">
          <button
            onClick={addUserTurn}
            className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors"
          >
            <Plus size={18} />
            Add User Turn
          </button>
          <button
            onClick={addAssistantTurn}
            className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors"
          >
            <Plus size={18} />
            Add Assistant Turn
          </button>
        </div>
      </div>
    </div>
  );
}

function UserTurnEditor({
  turn,
  onChange,
  onDelete,
}: {
  turn: UserTurn;
  onChange: (turn: UserTurn) => void;
  onDelete: () => void;
}) {
  return (
    <div className="bg-slate-800 rounded-lg border border-slate-700 p-4">
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2">
          <MessageSquare size={18} className="text-blue-400" />
          <span className="font-medium text-blue-400">User</span>
        </div>
        <button
          onClick={onDelete}
          className="text-slate-400 hover:text-red-400 transition-colors"
        >
          <Trash2 size={16} />
        </button>
      </div>

      <textarea
        value={turn.content}
        onChange={(e) => onChange({ ...turn, content: e.target.value })}
        className="w-full px-4 py-2 bg-slate-900 border border-slate-600 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-primary-500 min-h-[100px]"
        placeholder="User message..."
      />
    </div>
  );
}

function AssistantTurnEditor({
  turn,
  onChange,
  onDelete,
  availableTools,
}: {
  turn: AssistantExpectedTurn;
  onChange: (turn: AssistantExpectedTurn) => void;
  onDelete: () => void;
  availableTools: ToolMetadata[];
}) {
  const addAction = (type: 'tool_call' | 'expectation') => {
    const newAction: Action =
      type === 'tool_call'
        ? { type: 'tool_call', tool: '', arguments: {}, description: '' }
        : { type: 'expectation', expectation: '', description: '' };

    onChange({
      ...turn,
      actions: [...turn.actions, newAction],
    });
  };

  const updateAction = (index: number, action: Action) => {
    const newActions = [...turn.actions];
    newActions[index] = action;
    onChange({ ...turn, actions: newActions });
  };

  const deleteAction = (index: number) => {
    onChange({
      ...turn,
      actions: turn.actions.filter((_, i) => i !== index),
    });
  };

  return (
    <div className="bg-slate-800 rounded-lg border border-slate-700 p-4">
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2">
          <Settings size={18} className="text-green-400" />
          <span className="font-medium text-green-400">Assistant Expected</span>
        </div>
        <button
          onClick={onDelete}
          className="text-slate-400 hover:text-red-400 transition-colors"
        >
          <Trash2 size={16} />
        </button>
      </div>

      <div className="space-y-3">
        {turn.actions.map((action, index) => (
          <div key={index} className="bg-slate-900 rounded-lg p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-400 uppercase">
                {action.type === 'tool_call' ? '🔧 Tool Call' : '✨ Expectation'}
              </span>
              <button
                onClick={() => deleteAction(index)}
                className="text-slate-500 hover:text-red-400 transition-colors"
              >
                <Trash2 size={14} />
              </button>
            </div>

            {action.type === 'tool_call' ? (
              <div className="space-y-2">
                <select
                  value={action.tool}
                  onChange={(e) =>
                    updateAction(index, { ...action, tool: e.target.value })
                  }
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded text-sm text-white focus:outline-none focus:border-violet-500"
                >
                  <option value="">Select a tool...</option>
                  {availableTools.map((tool) => (
                    <option key={tool.name} value={tool.name}>
                      {tool.name}
                    </option>
                  ))}
                </select>
                {action.tool && availableTools.find(t => t.name === action.tool)?.description && (
                  <div className="text-xs text-slate-400 px-3">
                    {availableTools.find(t => t.name === action.tool)?.description}
                  </div>
                )}
                <input
                  type="text"
                  value={action.description || ''}
                  onChange={(e) =>
                    updateAction(index, { ...action, description: e.target.value })
                  }
                  placeholder="Description (optional)"
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded text-sm text-white placeholder-slate-400 focus:outline-none focus:border-violet-500"
                />
                <textarea
                  value={JSON.stringify(action.arguments, null, 2)}
                  onChange={(e) => {
                    try {
                      const args = JSON.parse(e.target.value);
                      updateAction(index, { ...action, arguments: args });
                    } catch {
                      // Invalid JSON, ignore
                    }
                  }}
                  placeholder='{"key": "value"}'
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded text-sm text-white font-mono placeholder-slate-400 focus:outline-none focus:border-primary-500"
                  rows={3}
                />
              </div>
            ) : (
              <div className="space-y-2">
                <input
                  type="text"
                  value={action.description || ''}
                  onChange={(e) =>
                    updateAction(index, { ...action, description: e.target.value })
                  }
                  placeholder="Description (optional)"
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded text-sm text-white placeholder-slate-400 focus:outline-none focus:border-violet-500"
                />
                <textarea
                  value={action.expectation}
                  onChange={(e) =>
                    updateAction(index, { ...action, expectation: e.target.value })
                  }
                  placeholder="What should the assistant say or do?"
                  className="w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded text-sm text-white placeholder-slate-400 focus:outline-none focus:border-primary-500"
                  rows={3}
                />
              </div>
            )}
          </div>
        ))}

        <div className="flex gap-2">
          <button
            onClick={() => addAction('tool_call')}
            className="text-xs px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-white rounded transition-colors"
          >
            + Tool Call
          </button>
          <button
            onClick={() => addAction('expectation')}
            className="text-xs px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-white rounded transition-colors"
          >
            + Expectation
          </button>
        </div>
      </div>
    </div>
  );
}
