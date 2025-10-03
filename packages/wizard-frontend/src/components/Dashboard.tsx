import { useState, useEffect } from 'react';
import { useStore } from '../store';
import {
  TrendingUp,
  TrendingDown,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Clock,
  Play,
  Download,
  Search,
  Filter,
  ChevronRight,
  Sparkles,
  Zap,
  Target,
  RefreshCw,
  ChevronDown,
} from 'lucide-react';
import type { ScenarioResult, ValidationResult } from '../types';

export function Dashboard() {
  const { results, fetchResults, runScenario } = useStore();
  const [selectedRunIndex, setSelectedRunIndex] = useState(0);
  const [selectedScenario, setSelectedScenario] = useState<ScenarioResult | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'passed' | 'failed'>('all');
  const [filterTool, setFilterTool] = useState<string>('all');
  const [selectedScenarioIds, setSelectedScenarioIds] = useState<Set<string>>(new Set());
  const [batchRunning, setBatchRunning] = useState(false);

  // Auto-refresh results every 5 seconds
  useEffect(() => {
    fetchResults();
    const interval = setInterval(() => {
      fetchResults();
    }, 5000);
    return () => clearInterval(interval);
  }, [fetchResults]);

  const currentRun = results[selectedRunIndex];
  const previousRun = results[selectedRunIndex + 1];

  if (!currentRun || !currentRun.results || currentRun.results.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center bg-gradient-to-br from-slate-950 via-purple-950/20 to-slate-950">
        <div className="text-center">
          <div className="relative">
            <div className="absolute inset-0 bg-violet-500/20 blur-3xl rounded-full" />
            <Sparkles size={64} className="relative mx-auto mb-6 text-violet-400 animate-pulse" />
          </div>
          <h2 className="text-2xl font-bold text-white mb-2">No Evaluation Runs Yet</h2>
          <p className="text-slate-400 mb-6">Run your first eval to see results here</p>
          <button className="px-6 py-3 bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-500 hover:to-purple-500 text-white rounded-lg font-medium transition-all shadow-lg shadow-violet-500/50 hover:shadow-violet-500/70">
            <Play className="inline mr-2" size={18} />
            Run Evaluation
          </button>
        </div>
      </div>
    );
  }

  const scenarios = currentRun.results || [];
  const totalScenarios = scenarios.length;
  const passed = scenarios.filter((s: ScenarioResult) => s.passed).length;
  const failed = totalScenarios - passed;
  const passRate = totalScenarios > 0 ? (passed / totalScenarios) * 100 : 0;
  const previousPassRate = previousRun && previousRun.totalScenarios
    ? (previousRun.results.filter((r) => r.passed).length / previousRun.totalScenarios) * 100
    : undefined;
  const passRateDelta = previousPassRate !== undefined ? passRate - previousPassRate : undefined;

  // Extract all unique tools from scenarios for filtering
  const allTools = Array.from(
    new Set(
      scenarios.flatMap((s: ScenarioResult) =>
        s.validations
          ?.find(v => v.validator === 'tool-presence')
          ?.details?.expected || []
      )
    )
  ).filter(Boolean);

  // Batch run handler
  const handleBatchRun = async () => {
    if (selectedScenarioIds.size === 0) return;

    setBatchRunning(true);
    try {
      for (const scenarioId of Array.from(selectedScenarioIds)) {
        await runScenario(scenarioId);
      }
      setSelectedScenarioIds(new Set());
      await fetchResults();
    } catch (error) {
      console.error('Batch run failed:', error);
    } finally {
      setBatchRunning(false);
    }
  };

  // Toggle scenario selection
  const toggleScenarioSelection = (scenarioId: string) => {
    const newSet = new Set(selectedScenarioIds);
    if (newSet.has(scenarioId)) {
      newSet.delete(scenarioId);
    } else {
      newSet.add(scenarioId);
    }
    setSelectedScenarioIds(newSet);
  };

  // Filter scenarios
  const filteredScenarios = scenarios.filter((s: ScenarioResult) => {
    const matchesSearch = s.scenarioId.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesStatus =
      filterStatus === 'all' ||
      (filterStatus === 'passed' && s.passed) ||
      (filterStatus === 'failed' && !s.passed);

    const toolValidation = s.validations?.find(v => v.validator === 'tool-presence');
    const expectedTools = toolValidation?.details?.expected || [];
    const matchesTool = filterTool === 'all' || expectedTools.includes(filterTool);

    return matchesSearch && matchesStatus && matchesTool;
  });

  // Sort: failed first
  const sortedScenarios = [...filteredScenarios].sort((a, b) => {
    if (a.passed === b.passed) return 0;
    return a.passed ? 1 : -1;
  });

  // Failure breakdown
  const failureReasons = scenarios
    .filter((s: ScenarioResult) => !s.passed)
    .reduce((acc: Record<string, number>, s: ScenarioResult) => {
      s.validations?.forEach((v: ValidationResult) => {
        if (!v.passed) {
          acc[v.validator] = (acc[v.validator] || 0) + 1;
        }
      });
      return acc;
    }, {} as Record<string, number>);

  return (
    <div className="flex-1 flex flex-col bg-gradient-to-br from-slate-950 via-purple-950/10 to-slate-950 overflow-hidden">
      {/* Header */}
      <div className="bg-slate-900/80 backdrop-blur-xl border-b border-violet-500/20 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <div className="relative">
                  <div className="absolute inset-0 bg-violet-500 blur-xl opacity-50" />
                  <Zap size={24} className="relative text-violet-400" />
                </div>
                <h1 className="text-2xl font-bold bg-gradient-to-r from-violet-400 via-purple-400 to-pink-400 bg-clip-text text-transparent">
                  Evaluation Dashboard
                </h1>
              </div>
              <div className="flex items-center gap-4 text-sm">
                <span className="text-slate-400">
                  {new Date(currentRun.timestamp).toLocaleString()}
                </span>
              </div>
            </div>

            {/* Run Selector */}
            {results.length > 1 && (
              <div className="relative">
                <select
                  value={selectedRunIndex}
                  onChange={(e) => setSelectedRunIndex(Number(e.target.value))}
                  className="px-4 py-2 bg-slate-800 border border-violet-500/30 rounded-lg text-white text-sm focus:outline-none focus:border-violet-500 appearance-none pr-10"
                >
                  {results.map((run, idx) => (
                    <option key={idx} value={idx}>
                      Run {results.length - idx} - {new Date(run.timestamp).toLocaleTimeString()}
                    </option>
                  ))}
                </select>
                <ChevronDown size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              </div>
            )}
          </div>

          <div className="flex items-center gap-3">
            {selectedScenarioIds.size > 0 && (
              <button
                onClick={handleBatchRun}
                disabled={batchRunning}
                className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-purple-600 to-violet-600 hover:from-purple-500 hover:to-violet-500 text-white rounded-lg font-medium transition-all shadow-lg shadow-purple-500/30 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Play size={16} />
                {batchRunning ? 'Running...' : `Run ${selectedScenarioIds.size} Selected`}
              </button>
            )}

            <button
              onClick={() => fetchResults()}
              className="px-3 py-2 bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors"
              title="Refresh results"
            >
              <RefreshCw size={16} className="text-slate-300" />
            </button>

            <div
              className={`px-4 py-2 rounded-full font-semibold text-sm ${
                failed === 0
                  ? 'bg-green-500/20 text-green-400 border border-green-500/50'
                  : 'bg-red-500/20 text-red-400 border border-red-500/50'
              }`}
            >
              {failed === 0 ? '✓ ALL PASSED' : `⚠ ${failed} FAILED`}
            </div>
          </div>
        </div>
      </div>

      {/* Overview Cards */}
      <div className="px-6 py-6 grid grid-cols-4 gap-4">
        <OverviewCard
          icon={Target}
          label="Total Scenarios"
          value={totalScenarios.toString()}
          trend="neutral"
        />
        <OverviewCard
          icon={CheckCircle2}
          label="Pass Rate"
          value={`${passRate.toFixed(1)}%`}
          trend={passRate >= 80 ? 'up' : passRate >= 50 ? 'neutral' : 'down'}
          color="green"
          hint={
            passRateDelta !== undefined
              ? `${passRateDelta >= 0 ? '+' : ''}${passRateDelta.toFixed(1)} pts vs. previous`
              : undefined
          }
        />
        <OverviewCard
          icon={XCircle}
          label="Failures"
          value={failed.toString()}
          trend={failed === 0 ? 'up' : 'down'}
          color="red"
        />
        <OverviewCard
          icon={Clock}
          label="Duration"
          value={`${(currentRun.duration / 1000).toFixed(1)}s`}
          trend="neutral"
          color="violet"
        />
      </div>

      {/* Failure Breakdown */}
      {failed > 0 && (
        <div className="px-6 pb-6">
          <div className="bg-slate-900/50 backdrop-blur border border-red-500/20 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-3">
              <AlertCircle size={18} className="text-red-400" />
              <h3 className="font-semibold text-white">Failure Breakdown</h3>
            </div>
            <div className="flex gap-3">
              {Object.entries(failureReasons).map(([reason, count]) => (
                <div key={reason} className="px-3 py-1.5 bg-red-500/10 border border-red-500/30 rounded-lg">
                  <span className="text-xs font-medium text-red-400">
                    {reason}: {count}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex gap-6 px-6 pb-6 overflow-hidden">
        {/* Scenario List */}
        <div className="w-96 flex flex-col bg-slate-900/30 backdrop-blur border border-violet-500/20 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-violet-500/20">
            <div className="relative mb-3">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search scenarios..."
                className="w-full pl-10 pr-4 py-2 bg-slate-950/50 border border-violet-500/20 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-violet-500/50 focus:ring-2 focus:ring-violet-500/20"
              />
            </div>

            <div className="space-y-2">
              <div className="flex gap-2">
                {(['all', 'failed', 'passed'] as const).map((status) => (
                  <button
                    key={status}
                    onClick={() => setFilterStatus(status)}
                    className={`flex-1 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      filterStatus === status
                        ? 'bg-violet-600 text-white'
                        : 'bg-slate-800/50 text-slate-400 hover:bg-slate-800'
                    }`}
                  >
                    {status.charAt(0).toUpperCase() + status.slice(1)}
                  </button>
                ))}
              </div>

              {allTools.length > 0 && (
                <select
                  value={filterTool}
                  onChange={(e) => setFilterTool(e.target.value)}
                  className="w-full px-3 py-1.5 bg-slate-800/50 border border-violet-500/20 rounded-lg text-xs text-slate-300 focus:outline-none focus:border-violet-500"
                >
                  <option value="all">All Tools</option>
                  {allTools.map((tool) => (
                    <option key={tool} value={tool}>
                      {tool}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            {sortedScenarios.length === 0 ? (
              <div className="p-8 text-center text-slate-500">No scenarios match your filters</div>
            ) : (
              sortedScenarios.map((scenario) => (
                <div
                  key={scenario.scenarioId}
                  className={`flex items-start gap-3 p-4 border-b border-violet-500/10 hover:bg-violet-500/5 transition-all ${
                    selectedScenario?.scenarioId === scenario.scenarioId ? 'bg-violet-500/10' : ''
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={selectedScenarioIds.has(scenario.scenarioId)}
                    onChange={(e) => {
                      e.stopPropagation();
                      toggleScenarioSelection(scenario.scenarioId);
                    }}
                    className="mt-1 w-4 h-4 rounded border-violet-500/50 bg-slate-800 text-violet-600 focus:ring-violet-500 focus:ring-2 cursor-pointer"
                  />
                  <button
                    onClick={() => setSelectedScenario(scenario)}
                    className="flex-1 text-left"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-2">
                          {scenario.passed ? (
                            <CheckCircle2 size={16} className="text-green-400 flex-shrink-0" />
                          ) : (
                            <XCircle size={16} className="text-red-400 flex-shrink-0" />
                          )}
                          <span className="font-medium text-white truncate">{scenario.scenarioId}</span>
                        </div>

                      <div className="flex flex-wrap gap-1.5 mb-2">
                        <span className="px-2 py-0.5 bg-violet-500/20 text-violet-300 text-xs rounded">
                          {scenario.suite}
                        </span>
                        {!scenario.passed && scenario.validations && (
                          <span className="px-2 py-0.5 bg-red-500/20 text-red-300 text-xs rounded">
                            {scenario.validations.filter((v: ValidationResult) => !v.passed).length} issues
                          </span>
                        )}
                      </div>

                        <div className="text-xs text-slate-500">
                          {scenario.duration}ms
                        </div>
                      </div>

                      <ChevronRight size={16} className="text-slate-600 flex-shrink-0 mt-1" />
                    </div>
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Detail Pane */}
        <DetailPane scenario={selectedScenario} />
      </div>
    </div>
  );
}

function OverviewCard({
  icon: Icon,
  label,
  value,
  trend,
  color = 'violet',
  hint,
}: {
  icon: any;
  label: string;
  value: string;
  trend: 'up' | 'down' | 'neutral';
  color?: 'green' | 'red' | 'violet';
  hint?: string;
}) {
  const colorClasses = {
    green: 'from-green-500/20 to-emerald-500/20 border-green-500/30',
    red: 'from-red-500/20 to-rose-500/20 border-red-500/30',
    violet: 'from-violet-500/20 to-purple-500/20 border-violet-500/30',
  };

  const iconColor = {
    green: 'text-green-400',
    red: 'text-red-400',
    violet: 'text-violet-400',
  };

  return (
    <div
      className={`bg-gradient-to-br ${colorClasses[color]} backdrop-blur border rounded-xl p-5 relative overflow-hidden group`}
    >
      <div className="absolute inset-0 bg-gradient-shimmer opacity-0 group-hover:opacity-100 transition-opacity" />
      <div className="relative">
        <div className="flex items-center justify-between mb-3">
          <Icon size={24} className={iconColor[color]} />
          {trend !== 'neutral' && (
            <div className={trend === 'up' ? 'text-green-400' : 'text-red-400'}>
              {trend === 'up' ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
            </div>
          )}
        </div>
        <div className="text-3xl font-bold text-white mb-1">{value}</div>
        <div className="text-sm text-slate-400">{label}</div>
        {hint && <div className="text-xs text-slate-500 mt-1">{hint}</div>}
      </div>
    </div>
  );
}

function DetailPane({ scenario }: { scenario: ScenarioResult | null }) {
  const [activeTab, setActiveTab] = useState<'summary' | 'conversation' | 'expectations' | 'artifacts'>('summary');

  if (!scenario) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-900/30 backdrop-blur border border-violet-500/20 rounded-xl">
        <div className="text-center text-slate-500">
          <Filter size={48} className="mx-auto mb-4 opacity-30" />
          <p>Select a scenario to view details</p>
        </div>
      </div>
    );
  }

  const tabs = [
    { id: 'summary', label: 'Summary' },
    { id: 'conversation', label: 'Conversation' },
    { id: 'expectations', label: 'Expectations' },
    { id: 'artifacts', label: 'Artifacts' },
  ] as const;

  return (
    <div className="flex-1 flex flex-col bg-slate-900/30 backdrop-blur border border-violet-500/20 rounded-xl overflow-hidden">
      {/* Tabs */}
      <div className="flex border-b border-violet-500/20 bg-slate-950/50">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-6 py-3 font-medium transition-all relative ${
              activeTab === tab.id
                ? 'text-violet-400'
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            {tab.label}
            {activeTab === tab.id && (
              <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-violet-500 to-purple-500" />
            )}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-6">
        {activeTab === 'summary' && <SummaryTab scenario={scenario} />}
        {activeTab === 'conversation' && <ConversationTab scenario={scenario} />}
        {activeTab === 'expectations' && <ExpectationsTab scenario={scenario} />}
        {activeTab === 'artifacts' && <ArtifactsTab scenario={scenario} />}
      </div>
    </div>
  );
}

function SummaryTab({ scenario }: { scenario: ScenarioResult }) {
  return (
    <div className="space-y-6">
      {/* Status Header */}
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white mb-2">{scenario.scenarioId}</h2>
          <div className="flex items-center gap-3 text-sm">
            <span className="text-slate-400">
              Suite: <span className="text-violet-400">{scenario.suite}</span>
            </span>
            <span className="text-slate-600">•</span>
            <span className="text-slate-400">
              Model: <span className="text-violet-400">{scenario.model}</span>
            </span>
            <span className="text-slate-600">•</span>
            <span className="text-slate-400">{scenario.duration}ms</span>
          </div>
        </div>

        <div
          className={`px-6 py-3 rounded-xl font-bold text-lg ${
            scenario.passed
              ? 'bg-green-500/20 text-green-400 border border-green-500/50'
              : 'bg-red-500/20 text-red-400 border border-red-500/50'
          }`}
        >
          {scenario.passed ? '✓ PASSED' : '✗ FAILED'}
        </div>
      </div>

      {/* Validations */}
      <div className="space-y-3">
        <h3 className="text-lg font-semibold text-white">Validations</h3>
        {scenario.validations?.map((validation, i) => (
          <div
            key={i}
            className={`p-4 rounded-lg border ${
              validation.passed
                ? 'bg-green-500/10 border-green-500/30'
                : 'bg-red-500/10 border-red-500/30'
            }`}
          >
            <div className="flex items-start gap-3">
              {validation.passed ? (
                <CheckCircle2 size={20} className="text-green-400 flex-shrink-0 mt-0.5" />
              ) : (
                <XCircle size={20} className="text-red-400 flex-shrink-0 mt-0.5" />
              )}
              <div className="flex-1">
                <div className="font-medium text-white mb-1 capitalize">{validation.validator}</div>
                {validation.message && (
                  <div className="text-sm text-slate-400">{validation.message}</div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Judge Overall Justification */}
      {scenario.judgeOutput && (
        <div className="bg-violet-500/10 border border-violet-500/30 rounded-lg p-4">
          <h3 className="text-lg font-semibold text-violet-400 mb-3">Judge Justification</h3>
          <p className="text-slate-300 leading-relaxed">{scenario.judgeOutput.justification}</p>
        </div>
      )}
    </div>
  );
}

function ConversationTab({ scenario }: { scenario: ScenarioResult }) {
  if (!scenario.trace) {
    return <div className="text-slate-500">No conversation trace available</div>;
  }

  if (!scenario.trace || !scenario.trace.conversation) {
    return <div className="text-slate-500">No conversation data available</div>;
  }

  return (
    <div className="space-y-6">
      {scenario.trace.conversation.map((turn, i) => (
        <div key={i} className="space-y-4">
          {/* User Message */}
          <div className="flex gap-3">
            <div className="w-8 h-8 rounded-full bg-blue-500/20 border border-blue-500/50 flex items-center justify-center flex-shrink-0">
              <span className="text-blue-400 text-xs font-bold">U</span>
            </div>
            <div className="flex-1 bg-blue-500/10 border border-blue-500/20 rounded-lg p-4">
              <div className="text-sm text-blue-400 font-medium mb-2">User</div>
              <div className="text-white">{turn.user}</div>
            </div>
          </div>

          {/* Assistant Message */}
          <div className="flex gap-3">
            <div className="w-8 h-8 rounded-full bg-violet-500/20 border border-violet-500/50 flex items-center justify-center flex-shrink-0">
              <span className="text-violet-400 text-xs font-bold">A</span>
            </div>
            <div className="flex-1 space-y-3">
              <div className="bg-violet-500/10 border border-violet-500/20 rounded-lg p-4">
                <div className="text-sm text-violet-400 font-medium mb-2">Assistant</div>
                <div className="text-white">{turn.assistant.content}</div>
              </div>

              {/* Tool Calls */}
              {turn.toolCalls && turn.toolCalls.length > 0 && (
                <div className="space-y-2">
                  {turn.toolCalls.map((tc, j) => (
                    <div key={j} className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-3">
                      <div className="flex items-center gap-2 mb-2">
                        <Zap size={16} className="text-amber-400" />
                        <span className="text-sm font-semibold text-amber-400">{tc.name}</span>
                      </div>
                      <pre className="text-xs text-slate-300 font-mono overflow-x-auto">
                        {JSON.stringify(tc.arguments, null, 2)}
                      </pre>
                    </div>
                  ))}
                </div>
              )}

              {/* Judge Chips */}
              {scenario.judgeOutput?.perTurn && scenario.judgeOutput.perTurn[i] && (
                <div className="flex gap-2">
                  <div
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                      scenario.judgeOutput.perTurn[i].toolCallSatisfied
                        ? 'bg-green-500/20 text-green-400'
                        : 'bg-red-500/20 text-red-400'
                    }`}
                  >
                    Tools {scenario.judgeOutput.perTurn[i].toolCallSatisfied ? '✓' : '✗'}
                  </div>
                  <div
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                      scenario.judgeOutput.perTurn[i].expectationSatisfied
                        ? 'bg-green-500/20 text-green-400'
                        : 'bg-red-500/20 text-red-400'
                    }`}
                  >
                    Expectation {scenario.judgeOutput.perTurn[i].expectationSatisfied ? '✓' : '✗'}
                  </div>
                </div>
              )}
            </div>
          </div>

          {i < (scenario.trace?.conversation.length || 0) - 1 && (
            <div className="border-t border-violet-500/10 my-4" />
          )}
        </div>
      ))}
    </div>
  );
}

function ExpectationsTab({ scenario }: { scenario: ScenarioResult }) {
  if (!scenario.judgeOutput?.perTurn) {
    return <div className="text-slate-500">No expectations data available</div>;
  }

  return (
    <div className="space-y-4">
      {scenario.judgeOutput.perTurn.map((turn, i) => (
        <div key={i} className="bg-slate-950/50 border border-violet-500/20 rounded-lg p-5">
          <div className="flex items-start justify-between mb-4">
            <h3 className="font-semibold text-white">Turn {turn.turnIndex + 1}</h3>
            <div className="flex gap-2">
              <div
                className={`px-3 py-1 rounded-full text-xs font-medium ${
                  turn.toolCallSatisfied && turn.expectationSatisfied
                    ? 'bg-green-500/20 text-green-400'
                    : 'bg-red-500/20 text-red-400'
                }`}
              >
                {turn.toolCallSatisfied && turn.expectationSatisfied ? 'Satisfied' : 'Failed'}
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <div className="text-sm text-violet-400 font-medium mb-1">Expected Behavior</div>
              <div className="text-slate-300">{turn.expectation}</div>
            </div>

            <div>
              <div className="text-sm text-violet-400 font-medium mb-1">Judge Notes</div>
              <div className="text-slate-400 text-sm">{turn.notes}</div>
            </div>

            <div className="flex gap-4 pt-2 text-sm">
              <div className="flex items-center gap-2">
                <div
                  className={`w-3 h-3 rounded-full ${
                    turn.toolCallSatisfied ? 'bg-green-400' : 'bg-red-400'
                  }`}
                />
                <span className="text-slate-400">Tool Calls</span>
              </div>
              <div className="flex items-center gap-2">
                <div
                  className={`w-3 h-3 rounded-full ${
                    turn.expectationSatisfied ? 'bg-green-400' : 'bg-red-400'
                  }`}
                />
                <span className="text-slate-400">Expectation</span>
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function ArtifactsTab({ scenario }: { scenario: ScenarioResult }) {
  const artifacts = [
    { name: 'Scenario Result', file: `${scenario.scenarioId}.json`, data: scenario },
    { name: 'Trace', file: 'trace.json', data: scenario.trace },
    { name: 'Judge Output', file: 'judge.json', data: scenario.judgeOutput },
  ];

  const downloadArtifact = (data: any, filename: string) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3">
      {artifacts.map((artifact, i) => (
        <div
          key={i}
          className="flex items-center justify-between p-4 bg-slate-950/50 border border-violet-500/20 rounded-lg hover:border-violet-500/40 transition-all group"
        >
          <div>
            <div className="font-medium text-white mb-1">{artifact.name}</div>
            <div className="text-sm text-slate-500 font-mono">{artifact.file}</div>
          </div>
          <button
            onClick={() => downloadArtifact(artifact.data, artifact.file)}
            className="px-4 py-2 bg-violet-600 hover:bg-violet-500 text-white rounded-lg transition-all flex items-center gap-2"
          >
            <Download size={16} />
            Download
          </button>
        </div>
      ))}
    </div>
  );
}
