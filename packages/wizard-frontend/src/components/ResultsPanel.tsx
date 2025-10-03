import { useStore } from '../store';
import { CheckCircle2, XCircle, Clock } from 'lucide-react';

export function ResultsPanel() {
  const { results } = useStore();

  if (results.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-900">
        <div className="text-center text-slate-400">
          <Clock size={64} className="mx-auto mb-4 opacity-30" />
          <p className="text-lg">No results yet</p>
          <p className="text-sm mt-2">Run scenarios to see results here</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 bg-slate-900 p-6 overflow-y-auto">
      <div className="max-w-6xl mx-auto space-y-6">
        <h2 className="text-2xl font-bold text-white">Recent Results</h2>

        {results.map((result: any, index) => (
          <div key={index} className="bg-slate-800 rounded-lg border border-slate-700 p-6">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h3 className="text-lg font-semibold text-white">{result.run}</h3>
                <p className="text-sm text-slate-400 mt-1">
                  {new Date(result.timestamp).toLocaleString()}
                </p>
              </div>

              <div className="flex gap-4">
                <div className="text-center">
                  <div className="text-2xl font-bold text-green-400">{result.passed}</div>
                  <div className="text-xs text-slate-400">Passed</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-red-400">{result.failed}</div>
                  <div className="text-xs text-slate-400">Failed</div>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-slate-300">{result.totalScenarios}</div>
                  <div className="text-xs text-slate-400">Total</div>
                </div>
              </div>
            </div>

            {/* Pass Rate Bar */}
            <div className="mb-4">
              <div className="flex items-center justify-between text-sm mb-2">
                <span className="text-slate-400">Pass Rate</span>
                <span className="text-white font-medium">
                  {((result.passed / result.totalScenarios) * 100).toFixed(1)}%
                </span>
              </div>
              <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-green-500 to-green-400 transition-all"
                  style={{ width: `${(result.passed / result.totalScenarios) * 100}%` }}
                />
              </div>
            </div>

            {/* Scenario Results */}
            {result.results && (
              <div className="space-y-2">
                <h4 className="text-sm font-medium text-slate-400 mb-3">Scenarios</h4>
                {result.results.map((scenarioResult: any) => (
                  <div
                    key={scenarioResult.scenarioId}
                    className="flex items-center justify-between px-4 py-3 bg-slate-900 rounded-lg"
                  >
                    <div className="flex items-center gap-3">
                      {scenarioResult.passed ? (
                        <CheckCircle2 size={18} className="text-green-400" />
                      ) : (
                        <XCircle size={18} className="text-red-400" />
                      )}
                      <div>
                        <div className="text-sm font-medium text-white">
                          {scenarioResult.scenarioId}
                        </div>
                        <div className="text-xs text-slate-400">
                          {scenarioResult.model} • {scenarioResult.duration}ms
                        </div>
                      </div>
                    </div>

                    {scenarioResult.judgeOutput && (
                      <div className="flex gap-2">
                        {scenarioResult.judgeOutput.perTurn.map((turn: any, i: number) => (
                          <div
                            key={i}
                            className={`w-6 h-6 rounded flex items-center justify-center text-xs ${
                              turn.toolCallSatisfied && turn.expectationSatisfied
                                ? 'bg-green-500/20 text-green-400'
                                : 'bg-red-500/20 text-red-400'
                            }`}
                          >
                            {i + 1}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
