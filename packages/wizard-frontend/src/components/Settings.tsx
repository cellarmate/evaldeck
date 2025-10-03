import { useStore, PROVIDER_MODELS, type JudgeProvider } from '../store';
import { Settings as SettingsIcon, Brain, Sparkles, Check } from 'lucide-react';

export function Settings() {
  const {
    judgeProvider,
    judgeModel,
    conversationModel,
    setJudgeProvider,
    setJudgeModel,
    setConversationModel,
  } = useStore();

  const providerInfo: Record<JudgeProvider, { name: string; icon: string; color: string }> = {
    openai: { name: 'OpenAI', icon: '🤖', color: 'from-green-500/20 to-emerald-500/20 border-green-500/30' },
    anthropic: { name: 'Anthropic', icon: '🧠', color: 'from-orange-500/20 to-amber-500/20 border-orange-500/30' },
    google: { name: 'Google', icon: '✨', color: 'from-blue-500/20 to-cyan-500/20 border-blue-500/30' },
  };

  return (
    <div className="flex-1 bg-gradient-to-br from-slate-950 via-purple-950/10 to-slate-950 overflow-y-auto p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center gap-3 mb-8">
          <div className="relative">
            <div className="absolute inset-0 bg-violet-500 blur-xl opacity-50" />
            <SettingsIcon size={32} className="relative text-violet-400" />
          </div>
          <div>
            <h1 className="text-3xl font-bold bg-gradient-to-r from-violet-400 via-purple-400 to-pink-400 bg-clip-text text-transparent">
              Settings
            </h1>
            <p className="text-slate-400 text-sm mt-1">Configure evaluation and judge providers</p>
          </div>
        </div>

        {/* Judge Provider Selection */}
        <div className="bg-slate-900/50 backdrop-blur border border-violet-500/20 rounded-xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <Brain size={20} className="text-violet-400" />
            <h2 className="text-xl font-semibold text-white">Judge Provider</h2>
          </div>
          <p className="text-slate-400 text-sm mb-6">
            Select which LLM provider to use for evaluating scenario expectations
          </p>

          <div className="grid grid-cols-3 gap-4">
            {(Object.keys(providerInfo) as JudgeProvider[]).map((provider) => (
              <button
                key={provider}
                onClick={() => setJudgeProvider(provider)}
                className={`relative bg-gradient-to-br ${providerInfo[provider].color} backdrop-blur border rounded-xl p-6 transition-all hover:scale-105 ${
                  judgeProvider === provider ? 'ring-2 ring-violet-500' : ''
                }`}
              >
                {judgeProvider === provider && (
                  <div className="absolute top-3 right-3 bg-violet-600 rounded-full p-1">
                    <Check size={14} className="text-white" />
                  </div>
                )}
                <div className="text-4xl mb-3">{providerInfo[provider].icon}</div>
                <div className="font-semibold text-white text-lg">{providerInfo[provider].name}</div>
                <div className="text-xs text-slate-400 mt-1">
                  {PROVIDER_MODELS[provider].length} models
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Judge Model Selection */}
        <div className="bg-slate-900/50 backdrop-blur border border-violet-500/20 rounded-xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <Brain size={20} className="text-purple-400" />
            <h2 className="text-xl font-semibold text-white">Judge Model</h2>
          </div>
          <p className="text-slate-400 text-sm mb-4">
            Choose the specific model for evaluating expectations
          </p>

          <select
            value={judgeModel}
            onChange={(e) => setJudgeModel(e.target.value)}
            className="w-full px-4 py-3 bg-slate-950/50 border border-violet-500/30 rounded-lg text-white focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20"
          >
            {PROVIDER_MODELS[judgeProvider].map((model) => (
              <option key={model} value={model}>
                {model}
              </option>
            ))}
          </select>
        </div>

        {/* Conversation Model Selection */}
        <div className="bg-slate-900/50 backdrop-blur border border-violet-500/20 rounded-xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <Sparkles size={20} className="text-pink-400" />
            <h2 className="text-xl font-semibold text-white">Conversation Model</h2>
          </div>
          <p className="text-slate-400 text-sm mb-4">
            Choose the model to use when running scenario conversations
          </p>

          <select
            value={conversationModel}
            onChange={(e) => setConversationModel(e.target.value)}
            className="w-full px-4 py-3 bg-slate-950/50 border border-violet-500/30 rounded-lg text-white focus:outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20"
          >
            {PROVIDER_MODELS[judgeProvider].map((model) => (
              <option key={model} value={model}>
                {model}
              </option>
            ))}
          </select>
        </div>

        {/* Info Panel */}
        <div className="bg-violet-500/10 border border-violet-500/30 rounded-lg p-4">
          <h3 className="font-semibold text-violet-400 mb-2">How It Works</h3>
          <ul className="text-sm text-slate-300 space-y-2">
            <li>• <strong>Judge Provider:</strong> Evaluates whether assistant responses meet expectations</li>
            <li>• <strong>Judge Model:</strong> Specific model used for strict evaluation (recommend most capable)</li>
            <li>• <strong>Conversation Model:</strong> Model being tested in scenarios (can be faster/cheaper)</li>
          </ul>
        </div>

        {/* API Keys Notice */}
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-4">
          <h3 className="font-semibold text-amber-400 mb-2">API Keys Required</h3>
          <p className="text-sm text-slate-300">
            Make sure you've set the appropriate API keys in your environment:
          </p>
          <ul className="text-sm text-slate-400 space-y-1 mt-2 font-mono">
            <li>• OPENAI_API_KEY</li>
            <li>• ANTHROPIC_API_KEY</li>
            <li>• GOOGLE_API_KEY</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
