import { useState } from 'react';
import { Play, X, Sparkles, Check, Loader2 } from 'lucide-react';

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

interface Props {
  prompt: PromptMetadata;
  onClose: () => void;
}

export function PromptPlayground({ prompt, onClose }: Props) {
  const [mockData, setMockData] = useState<Record<string, any>>(() => {
    const initial: Record<string, any> = {};
    prompt.variables?.forEach((variable) => {
      const key = variable.variablePath || variable.code || variable.placeholder;
      initial[key] = variable.defaultMock || '';
    });
    return initial;
  });

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const renderPromptWithMocks = () => {
    let rendered = prompt.content;

    // Replace each variable placeholder with its mock value
    prompt.variables?.forEach((variable) => {
      const key = variable.variablePath || variable.code || variable.placeholder;
      const value = mockData[key] || variable.defaultMock || '[undefined]';

      // Simple replacement - in production, you'd want more sophisticated template rendering
      rendered = rendered.replace(variable.placeholder, String(value));
    });

    return rendered;
  };

  const handleTest = async () => {
    setTesting(true);
    setError(null);
    setTestResult(null);

    try {
      const response = await fetch('/api/prompts/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: renderPromptWithMocks(),
          mockData,
          tools: prompt.requiredTools || [],
        }),
      });

      if (!response.ok) {
        throw new Error('Test failed');
      }

      const result = await response.json();
      setTestResult(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Test failed');
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-8">
      <div className="bg-slate-900 border border-violet-500/30 rounded-xl shadow-2xl shadow-violet-500/20 max-w-6xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-violet-500/20">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-violet-500/20 rounded-lg">
              <Sparkles className="text-violet-400" size={24} />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-white">Prompt Playground</h2>
              <p className="text-sm text-slate-400">
                {prompt.contextHints?.exportName || 'Unnamed Prompt'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-slate-800 rounded-lg transition-colors"
          >
            <X className="text-slate-400" size={24} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-2 gap-6">
            {/* Left: Mock Data Editor */}
            <div>
              <h3 className="text-lg font-semibold text-white mb-4">Mock Variables</h3>

              {prompt.variables && prompt.variables.length > 0 ? (
                <div className="space-y-4">
                  {prompt.variables.map((variable, idx) => {
                    const key = variable.variablePath || variable.code || variable.placeholder;

                    return (
                      <div key={idx} className="p-4 bg-slate-800/50 border border-violet-500/20 rounded-lg">
                        <label className="block mb-2">
                          <div className="text-sm font-mono text-amber-300 mb-1">
                            {variable.code || variable.variablePath || variable.placeholder}
                          </div>
                          <div className="text-xs text-slate-400 mb-2">
                            Type: {variable.type}
                          </div>
                          <input
                            type="text"
                            value={mockData[key] || ''}
                            onChange={(e) => setMockData({ ...mockData, [key]: e.target.value })}
                            className="w-full px-3 py-2 bg-slate-900/50 border border-violet-500/20 rounded text-white text-sm focus:outline-none focus:border-violet-500/50 focus:ring-2 focus:ring-violet-500/20"
                            placeholder={variable.defaultMock ? String(variable.defaultMock) : 'Enter value...'}
                          />
                        </label>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-8 text-center text-slate-400 bg-slate-800/30 rounded-lg border border-violet-500/10">
                  <Sparkles size={48} className="mx-auto mb-4 opacity-30" />
                  <p>No dynamic variables in this prompt</p>
                  <p className="text-sm mt-2">This prompt uses static content only</p>
                </div>
              )}
            </div>

            {/* Right: Rendered Preview */}
            <div>
              <h3 className="text-lg font-semibold text-white mb-4">Rendered Prompt</h3>
              <div className="p-4 bg-slate-950/50 border border-violet-500/20 rounded-lg">
                <pre className="text-sm text-slate-300 whitespace-pre-wrap font-mono leading-relaxed max-h-[500px] overflow-y-auto">
                  {renderPromptWithMocks()}
                </pre>
              </div>

              {/* Stats */}
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="p-3 bg-slate-800/50 border border-violet-500/20 rounded-lg">
                  <div className="text-xs text-slate-400">Rendered Length</div>
                  <div className="text-lg font-bold text-white">
                    {renderPromptWithMocks().length.toLocaleString()}
                  </div>
                </div>
                <div className="p-3 bg-slate-800/50 border border-violet-500/20 rounded-lg">
                  <div className="text-xs text-slate-400">Required Tools</div>
                  <div className="text-lg font-bold text-white">
                    {prompt.requiredTools?.length || 0}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Test Button */}
          <div className="mt-6 flex items-center justify-center">
            <button
              onClick={handleTest}
              disabled={testing}
              className="flex items-center gap-3 px-8 py-3 bg-gradient-to-r from-violet-600 to-purple-600 text-white rounded-lg hover:shadow-lg hover:shadow-violet-500/50 transition-all font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {testing ? (
                <>
                  <Loader2 size={20} className="animate-spin" />
                  Testing Prompt...
                </>
              ) : (
                <>
                  <Play size={20} />
                  Test with LLM
                </>
              )}
            </button>
          </div>

          {/* Test Result */}
          {testResult && (
            <div className="mt-6 p-6 bg-green-500/10 border border-green-500/30 rounded-lg">
              <div className="flex items-center gap-2 mb-3">
                <Check className="text-green-400" size={20} />
                <h4 className="font-semibold text-green-300">Test Successful</h4>
              </div>
              <div className="text-sm text-slate-300 whitespace-pre-wrap font-mono leading-relaxed">
                {testResult.response?.content}
              </div>
              {testResult.usage && (
                <div className="mt-4 text-xs text-slate-400">
                  Tokens — Prompt: {testResult.usage.prompt_tokens}, Completion: {testResult.usage.completion_tokens}
                </div>
              )}
            </div>
          )}

          {/* Error */}
          {error && (
            <div className="mt-6 p-6 bg-red-500/10 border border-red-500/30 rounded-lg">
              <div className="flex items-center gap-2 mb-3">
                <X className="text-red-400" size={20} />
                <h4 className="font-semibold text-red-300">Test Failed</h4>
              </div>
              <p className="text-sm text-slate-300">{error}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
