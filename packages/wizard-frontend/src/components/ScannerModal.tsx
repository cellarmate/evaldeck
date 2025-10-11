import { useState, useEffect, useRef } from 'react';
import { X, Play, Terminal, Loader2, CheckCircle, AlertCircle, Folder, FileText, Check } from 'lucide-react';
import type { PromptMetadata } from '../types';

const ensureSelectionIds = (prompts: PromptMetadata[]): PromptMetadata[] => {
  const perPathCounters = new Map<string, number>();

  return prompts.map(prompt => {
    if (prompt.selectionId) {
      return prompt;
    }

    const nameHint = prompt.contextHints?.variableName || prompt.contextHints?.exportName;

    if (nameHint && nameHint.trim().length > 0) {
      return {
        ...prompt,
        selectionId: `${prompt.path}::${nameHint}`,
      };
    }

    const indexForPath = perPathCounters.get(prompt.path) ?? 0;
    perPathCounters.set(prompt.path, indexForPath + 1);

    return {
      ...prompt,
      selectionId: `${prompt.path}::idx-${indexForPath}`,
    };
  });
};

interface ScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onComplete: () => void;
}

type ScanPhase = 'config' | 'scanning' | 'prompt-selection' | 'completing' | 'done';

export function ScannerModal({ isOpen, onClose, onComplete }: ScannerModalProps) {
  const [projectPath, setProjectPath] = useState('');
  const [outputDir, setOutputDir] = useState('./evaldeck');
  const [includePatterns, setIncludePatterns] = useState('src/**/*.ts,src/**/*.tsx');
  const [excludePatterns, setExcludePatterns] = useState('**/*.test.ts,**/*.spec.ts,**/node_modules/**');
  const [generateFixtures, setGenerateFixtures] = useState(true);
  const [aiEnhancement, setAiEnhancement] = useState(true);

  const [phase, setPhase] = useState<ScanPhase>('config');
  const [logs, setLogs] = useState<string[]>([]);

  // Prompt selection state
  const [discoveredPrompts, setDiscoveredPrompts] = useState<PromptMetadata[]>([]);
  const [selectedPrompts, setSelectedPrompts] = useState<Set<string>>(new Set());
  const [scanSessionId, setScanSessionId] = useState<string>('');

  // Helper to create unique ID for each prompt
  const getPromptId = (prompt: PromptMetadata) => {
    if (prompt.selectionId) {
      return prompt.selectionId;
    }

    const name = prompt.contextHints?.variableName || prompt.contextHints?.exportName;
    if (name && name.trim().length > 0) {
      return `${prompt.path}::${name}`;
    }

    return `${prompt.path}::idx-0`;
  };

  const logsRef = useRef<HTMLDivElement>(null);

  // Auto-scroll logs
  useEffect(() => {
    if (logsRef.current) {
      logsRef.current.scrollTop = logsRef.current.scrollHeight;
    }
  }, [logs]);

  // Reset state when modal opens
  useEffect(() => {
    if (isOpen) {
      setLogs([]);
      setPhase('config');
      setDiscoveredPrompts([]);
      setSelectedPrompts(new Set());
      setScanSessionId('');
    }
  }, [isOpen]);

  const addLog = (message: string) => {
    setLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${message}`]);
  };

  const handleStartScan = async () => {
    setPhase('scanning');
    setLogs([]);

    addLog('🔍 Starting project scan...');
    addLog(`Project path: ${projectPath || '(current directory)'}`);
    addLog(`Output directory: ${outputDir}`);
    addLog(`Include patterns: ${includePatterns}`);
    addLog(`Exclude patterns: ${excludePatterns}`);
    addLog(`Generate fixtures: ${generateFixtures ? 'Yes' : 'No'}`);
    addLog(`AI enhancement: ${aiEnhancement ? 'Yes' : 'No'}`);
    addLog('');

    try {
      const response = await fetch('/api/scan/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectPath: projectPath || undefined,
          outputDir,
          includePatterns: includePatterns.split(',').map(p => p.trim()),
          excludePatterns: excludePatterns.split(',').map(p => p.trim()),
          generateFixtures,
          aiEnhancement,
        }),
      });

      if (!response.ok) {
        throw new Error(`Scan failed: ${response.statusText}`);
      }

      // Stream logs from the response
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const text = decoder.decode(value);
          const lines = text.split('\n').filter(line => line.trim());

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const data = line.slice(6);

              if (data.startsWith('[PROMPTS]')) {
                // Parse discovered prompts
                const promptsJson = data.slice(9);
                const parsedPrompts: PromptMetadata[] = JSON.parse(promptsJson);
                const promptsWithIds = ensureSelectionIds(parsedPrompts);
                setDiscoveredPrompts(promptsWithIds);

                addLog('');
                addLog(`✨ Discovered ${promptsWithIds.length} prompts!`);
                addLog('Please select which prompts to include in your evaluation suite...');

                // Move to prompt selection phase
                setPhase('prompt-selection');

                // Auto-select all by default
                setSelectedPrompts(new Set(promptsWithIds.map((prompt: PromptMetadata) => getPromptId(prompt))));
              } else if (data.startsWith('[SESSION]')) {
                // Store session ID for continuing scan
                const sessionId = data.slice(9);
                setScanSessionId(sessionId);
              } else if (data === '[DONE]') {
                addLog('');
                addLog('✅ Scan completed successfully!');
                setPhase('done');
                setTimeout(() => {
                  onComplete();
                }, 1500);
              } else if (data.startsWith('[ERROR]')) {
                addLog(`❌ ${data.slice(7)}`);
                setPhase('config');
              } else {
                addLog(data);
              }
            }
          }
        }
      }
    } catch (error) {
      addLog('');
      addLog(`❌ Error: ${error}`);
      setPhase('config');
    }
  };

  const handleContinueScan = async () => {
    setPhase('completing');

    addLog('');
    addLog('🚀 Continuing scan with selected prompts...');
    addLog(`Selected ${selectedPrompts.size} of ${discoveredPrompts.length} prompts`);
    addLog('');

    const selectedIds = Array.from(selectedPrompts);
    const selectedPaths = selectedIds.map(promptId => promptId.split('::')[0]);

    try {
      const response = await fetch('/api/scan/continue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: scanSessionId,
          selectedPromptIds: selectedIds,
          selectedPrompts: selectedPaths,
        }),
      });

      if (!response.ok) {
        throw new Error(`Continue scan failed: ${response.statusText}`);
      }

      // Stream remaining logs
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const text = decoder.decode(value);
          const lines = text.split('\n').filter(line => line.trim());

          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const data = line.slice(6);

              if (data === '[DONE]') {
                addLog('');
                addLog('✅ Scan completed successfully!');
                setPhase('done');
                setTimeout(() => {
                  onComplete();
                }, 1500);
              } else if (data.startsWith('[ERROR]')) {
                addLog(`❌ ${data.slice(7)}`);
                setPhase('prompt-selection');
              } else {
                addLog(data);
              }
            }
          }
        }
      }
    } catch (error) {
      addLog('');
      addLog(`❌ Error: ${error}`);
      setPhase('prompt-selection');
    }
  };

  const togglePrompt = (promptId: string) => {
    setSelectedPrompts(prev => {
      const newSet = new Set(prev);
      if (newSet.has(promptId)) {
        newSet.delete(promptId);
      } else {
        newSet.add(promptId);
      }
      return newSet;
    });
  };

  const toggleAll = () => {
    if (selectedPrompts.size === discoveredPrompts.length) {
      setSelectedPrompts(new Set());
    } else {
      setSelectedPrompts(new Set(discoveredPrompts.map(p => getPromptId(p))));
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-slate-900 rounded-xl shadow-2xl border border-violet-500/30 w-full max-w-7xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-slate-700">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-gradient-to-br from-violet-500 to-purple-600 rounded-lg">
              <Terminal size={24} className="text-white" />
            </div>
            <div>
              <h2 className="text-2xl font-bold bg-gradient-to-r from-violet-400 to-purple-400 bg-clip-text text-transparent">
                Project Scanner
              </h2>
              <p className="text-sm text-slate-400">
                {phase === 'config' && 'Configure and start your project scan'}
                {phase === 'scanning' && 'Discovering prompts and tools...'}
                {phase === 'prompt-selection' && 'Select prompts to include'}
                {phase === 'completing' && 'Completing scan...'}
                {phase === 'done' && 'Scan complete!'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={phase === 'scanning' || phase === 'completing'}
            className="p-2 hover:bg-slate-800 rounded-lg transition-colors disabled:opacity-50"
          >
            <X size={24} className="text-slate-400" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-hidden flex">
          {/* Left Panel - Config or Prompt Selection */}
          <div className="w-1/2 p-6 overflow-y-auto border-r border-slate-700">
            {phase === 'config' && (
              <div className="space-y-4">
                <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                  <Folder size={18} className="text-violet-400" />
                  Scan Configuration
                </h3>

                {/* Project Path */}
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Project Path (optional)
                  </label>
                  <input
                    type="text"
                    value={projectPath}
                    onChange={e => setProjectPath(e.target.value)}
                    placeholder="Leave empty for current directory"
                    className="w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
                  />
                  <p className="text-xs text-slate-500 mt-1">Absolute path to your project directory</p>
                </div>

                {/* Output Directory */}
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Output Directory
                  </label>
                  <input
                    type="text"
                    value={outputDir}
                    onChange={e => setOutputDir(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
                  />
                  <p className="text-xs text-slate-500 mt-1">Where to save discovered scenarios and metadata</p>
                </div>

                {/* Include Patterns */}
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Include Patterns (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={includePatterns}
                    onChange={e => setIncludePatterns(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
                  />
                  <p className="text-xs text-slate-500 mt-1">File patterns to scan (glob syntax)</p>
                </div>

                {/* Exclude Patterns */}
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Exclude Patterns (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={excludePatterns}
                    onChange={e => setExcludePatterns(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-800 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
                  />
                  <p className="text-xs text-slate-500 mt-1">File patterns to ignore</p>
                </div>

                {/* Options */}
                <div className="space-y-3 pt-2">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={generateFixtures}
                      onChange={e => setGenerateFixtures(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-600 bg-slate-800 text-violet-600 focus:ring-violet-500 focus:ring-offset-slate-900"
                    />
                    <div>
                      <span className="text-sm font-medium text-white">Generate Fixtures</span>
                      <p className="text-xs text-slate-500">Create sample data fixtures for testing</p>
                    </div>
                  </label>

                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={aiEnhancement}
                      onChange={e => setAiEnhancement(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-600 bg-slate-800 text-violet-600 focus:ring-violet-500 focus:ring-offset-slate-900"
                    />
                    <div>
                      <span className="text-sm font-medium text-white">AI-Powered Tool Mapping</span>
                      <p className="text-xs text-slate-500">Use AI to intelligently map tools to prompts</p>
                    </div>
                  </label>
                </div>
              </div>
            )}

            {(phase === 'prompt-selection' || phase === 'completing' || phase === 'done') && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                    <FileText size={18} className="text-violet-400" />
                    Select Prompts ({selectedPrompts.size}/{discoveredPrompts.length})
                  </h3>
                  <button
                    onClick={toggleAll}
                    disabled={phase !== 'prompt-selection'}
                    className="text-sm text-violet-400 hover:text-violet-300 transition-colors disabled:opacity-50"
                  >
                    {selectedPrompts.size === discoveredPrompts.length ? 'Deselect All' : 'Select All'}
                  </button>
                </div>

                <p className="text-sm text-slate-400">
                  Choose which prompts to include in your evaluation suite. Selected prompts will have test scenarios generated.
                </p>

                <div className="space-y-2 max-h-[500px] overflow-y-auto">
                  {discoveredPrompts.map((prompt) => {
                    const promptId = getPromptId(prompt);
                    return (
                      <label
                        key={promptId}
                        className={`block w-full text-left p-3 rounded-lg border transition-all cursor-pointer ${
                          phase !== 'prompt-selection' ? 'opacity-75 cursor-not-allowed' : ''
                        } ${
                          selectedPrompts.has(promptId)
                            ? 'bg-violet-500/10 border-violet-500/50 hover:bg-violet-500/20'
                            : 'bg-slate-800/50 border-slate-700 hover:bg-slate-800'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div className="mt-0.5">
                            <input
                              type="checkbox"
                              checked={selectedPrompts.has(promptId)}
                              onChange={() => togglePrompt(promptId)}
                              disabled={phase !== 'prompt-selection'}
                              className="w-[18px] h-[18px] rounded border-2 border-slate-600 bg-slate-800 text-violet-600 focus:ring-violet-500 focus:ring-offset-slate-900 cursor-pointer disabled:cursor-not-allowed"
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            {/* Display name from context hints or path */}
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-medium text-white">
                                {prompt.contextHints?.variableName ||
                                 prompt.contextHints?.exportName ||
                                 prompt.path.split('/').pop()?.replace(/\.(ts|js|tsx|jsx)$/, '') ||
                                 prompt.path}
                              </p>
                              <span className="text-xs text-slate-500">
                                {prompt.type}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5 font-mono">{prompt.path}</p>
                            {prompt.content && (
                              <p className="text-xs text-slate-400 mt-2 line-clamp-2">{prompt.content.slice(0, 150)}...</p>
                            )}
                            {prompt.requiredTools && prompt.requiredTools.length > 0 && (
                              <div className="flex gap-1 mt-2 flex-wrap">
                                {prompt.requiredTools.slice(0, 5).map(tool => (
                                  <span key={tool} className="text-xs px-2 py-0.5 rounded bg-slate-700 text-slate-300">
                                    {tool}
                                  </span>
                                ))}
                                {prompt.requiredTools.length > 5 && (
                                  <span className="text-xs px-2 py-0.5 text-slate-500">
                                    +{prompt.requiredTools.length - 5} more
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {phase === 'scanning' && (
              <div className="flex flex-col items-center justify-center h-full text-center space-y-4">
                <Loader2 size={48} className="text-violet-400 animate-spin" />
                <div>
                  <p className="text-lg font-medium text-white">Scanning your project...</p>
                  <p className="text-sm text-slate-400 mt-2">Discovering prompts and tools</p>
                </div>
              </div>
            )}
          </div>

          {/* Right Panel - Logs */}
          <div className="w-1/2 flex flex-col bg-slate-950">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-400 flex items-center gap-2">
                <FileText size={16} />
                Scan Output
              </h3>
              {phase === 'scanning' && (
                <div className="flex items-center gap-2 text-violet-400">
                  <Loader2 size={16} className="animate-spin" />
                  <span className="text-xs">Scanning...</span>
                </div>
              )}
              {phase === 'prompt-selection' && (
                <div className="flex items-center gap-2 text-yellow-400">
                  <AlertCircle size={16} />
                  <span className="text-xs">Awaiting Selection</span>
                </div>
              )}
              {phase === 'completing' && (
                <div className="flex items-center gap-2 text-violet-400">
                  <Loader2 size={16} className="animate-spin" />
                  <span className="text-xs">Completing...</span>
                </div>
              )}
              {phase === 'done' && (
                <div className="flex items-center gap-2 text-green-400">
                  <CheckCircle size={16} />
                  <span className="text-xs">Complete</span>
                </div>
              )}
            </div>
            <div
              ref={logsRef}
              className="flex-1 p-4 overflow-y-auto font-mono text-xs text-slate-300 space-y-1"
            >
              {logs.length === 0 ? (
                <div className="text-slate-600 text-center py-8">
                  Click "Start Scan" to begin...
                </div>
              ) : (
                logs.map((log, i) => (
                  <div key={i} className="whitespace-pre-wrap">
                    {log}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-slate-700 flex justify-between items-center">
          <button
            onClick={onClose}
            disabled={phase === 'scanning' || phase === 'completing'}
            className="px-4 py-2 text-slate-400 hover:text-white transition-colors disabled:opacity-50"
          >
            {phase === 'done' ? 'Close' : 'Cancel'}
          </button>

          {phase === 'config' && (
            <button
              onClick={handleStartScan}
              className="flex items-center gap-2 px-6 py-2 bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white rounded-lg transition-all shadow-lg shadow-violet-500/50 font-medium"
            >
              <Play size={18} />
              Start Scan
            </button>
          )}

          {phase === 'prompt-selection' && (
            <button
              onClick={handleContinueScan}
              disabled={selectedPrompts.size === 0}
              className="flex items-center gap-2 px-6 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-lg transition-all shadow-lg shadow-emerald-500/50 font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Check size={18} />
              Continue with {selectedPrompts.size} Prompt{selectedPrompts.size !== 1 ? 's' : ''}
            </button>
          )}

          {(phase === 'scanning' || phase === 'completing') && (
            <button
              disabled
              className="flex items-center gap-2 px-6 py-2 bg-slate-700 text-slate-400 rounded-lg font-medium cursor-not-allowed"
            >
              <Loader2 size={18} className="animate-spin" />
              {phase === 'scanning' ? 'Scanning...' : 'Completing...'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
