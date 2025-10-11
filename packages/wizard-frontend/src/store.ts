import { create } from 'zustand';
import type { Scenario, RunSummary, PromptMetadata, ToolMetadata, FixtureItem } from './types';

export type JudgeProvider = 'openai' | 'anthropic' | 'google';

interface AppState {
  scenarios: Scenario[];
  selectedScenario: Scenario | null;
  selectedScenarioOriginalId: string | null;
  selectedScenarioOriginalSuite: string | null;
  results: RunSummary[];
  loading: boolean;

  // Prompts, Tools, and Fixtures
  prompts: PromptMetadata[];
  tools: ToolMetadata[];
  fixtures: FixtureItem[];

  // Settings
  judgeProvider: JudgeProvider;
  judgeModel: string;
  conversationModel: string;

  // Actions
  fetchScenarios: () => Promise<void>;
  selectScenario: (id: string) => void;
  updateScenario: (scenario: Scenario) => Promise<void>;
  createScenario: (scenario: Scenario) => Promise<Scenario | null>;
  createBlankScenario: () => Promise<void>;
  fetchResults: () => Promise<void>;
  runScenario: (scenarioId: string, options?: { model?: string; provider?: JudgeProvider }) => Promise<void>;

  // Fetch prompts, tools, and fixtures
  fetchPrompts: () => Promise<void>;
  fetchTools: () => Promise<void>;
  fetchFixtures: () => Promise<void>;

  // Prompt management
  updatePrompt: (prompt: PromptMetadata) => Promise<void>;
  createPromptVariant: (originalPrompt: PromptMetadata, variantName: string) => Promise<PromptMetadata | null>;

  // Settings actions
  setJudgeProvider: (provider: JudgeProvider) => void;
  setJudgeModel: (model: string) => void;
  setConversationModel: (model: string) => void;
}

const PROVIDER_MODELS = {
  openai: ['gpt-4o', 'gpt-4o-mini', 'gpt-4-turbo', 'gpt-3.5-turbo'],
  anthropic: ['claude-3-5-sonnet-20241022', 'claude-3-opus-20240229', 'claude-3-sonnet-20240229', 'claude-3-haiku-20240307'],
  google: ['gemini-2.0-flash-exp', 'gemini-1.5-pro', 'gemini-1.5-flash'],
};

export const useStore = create<AppState>((set, get) => ({
  scenarios: [],
  selectedScenario: null,
  selectedScenarioOriginalId: null,
  selectedScenarioOriginalSuite: null,
  results: [],
  loading: false,

  // Prompts, Tools, and Fixtures
  prompts: [],
  tools: [],
  fixtures: [],

  // Default settings
  judgeProvider: 'openai',
  judgeModel: 'gpt-4o',
  conversationModel: 'gpt-4o-mini',

  fetchScenarios: async () => {
    set({ loading: true });
    try {
      const res = await fetch('/api/scenarios');
      const scenarios = (await res.json()) as Scenario[];
      set(state => {
        const selected = state.selectedScenarioOriginalId
          ? scenarios.find(s => s.id === state.selectedScenarioOriginalId) || null
          : null;

        return {
          scenarios,
          loading: false,
          selectedScenario: selected ?? state.selectedScenario,
          selectedScenarioOriginalId: selected ? selected.id : state.selectedScenarioOriginalId,
          selectedScenarioOriginalSuite: selected ? selected.suite : state.selectedScenarioOriginalSuite,
        };
      });
    } catch (error) {
      console.error('Failed to fetch scenarios:', error);
      set({ loading: false });
    }
  },

  selectScenario: (id: string) => {
    const scenario = get().scenarios.find(s => s.id === id);
    set({
      selectedScenario: scenario || null,
      selectedScenarioOriginalId: scenario?.id ?? null,
      selectedScenarioOriginalSuite: scenario?.suite ?? null,
    });
  },

  updateScenario: async (scenario: Scenario) => {
    const { selectedScenarioOriginalId } = get();
    const originalId = selectedScenarioOriginalId ?? scenario.id;

    try {
      const response = await fetch(`/api/scenarios/${originalId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(scenario),
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error || 'Failed to update scenario');
      }

      const payload = await response.json();
      const savedScenario: Scenario = payload.scenario ?? scenario;

      set(state => {
        const withoutOriginal = state.scenarios.filter(s => s.id !== originalId);
        const existingIndex = withoutOriginal.findIndex(s => s.id === savedScenario.id);

        if (existingIndex >= 0) {
          withoutOriginal[existingIndex] = savedScenario;
        } else {
          withoutOriginal.push(savedScenario);
        }

        return {
          scenarios: withoutOriginal,
          selectedScenario: savedScenario,
          selectedScenarioOriginalId: savedScenario.id,
          selectedScenarioOriginalSuite: savedScenario.suite,
        };
      });
    } catch (error) {
      console.error('Failed to update scenario:', error);
      throw error;
    }
  },

  createScenario: async (scenario: Scenario) => {
    try {
      const response = await fetch('/api/scenarios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(scenario),
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error || 'Failed to create scenario');
      }

      const payload = await response.json();
      const savedScenario: Scenario = payload.scenario ?? scenario;

      set(state => ({
        scenarios: [...state.scenarios, savedScenario],
        selectedScenario: savedScenario,
        selectedScenarioOriginalId: savedScenario.id,
        selectedScenarioOriginalSuite: savedScenario.suite,
      }));

      return savedScenario;
    } catch (error) {
      console.error('Failed to create scenario:', error);
      throw error;
    }

    return null;
  },

  createBlankScenario: async () => {
    const timestamp = Date.now();
    const draftScenario: Scenario = {
      id: `scenario_${timestamp}`,
      suite: 'custom',
      description: 'New scenario',
      turns: [],
      metadata: {
        tags: ['draft'],
      },
    };

    await get().createScenario(draftScenario);
  },

  fetchResults: async () => {
    try {
      const res = await fetch('/api/results');
      const results = await res.json();
      set({ results });
    } catch (error) {
      console.error('Failed to fetch results:', error);
    }
  },

  runScenario: async (scenarioId: string, options = {}) => {
    const { judgeProvider, judgeModel, conversationModel } = get();

    try {
      const res = await fetch('/api/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scenarioIds: [scenarioId],
          model: options.model || conversationModel,
          judgeProvider: options.provider || judgeProvider,
          judgeModel,
        }),
      });

      if (!res.ok) {
        throw new Error('Failed to run scenario');
      }

      // Refresh results after run
      await get().fetchResults();
    } catch (error) {
      console.error('Failed to run scenario:', error);
      throw error;
    }
  },

  setJudgeProvider: (provider: JudgeProvider) => {
    // Update model to first available for this provider
    const model = PROVIDER_MODELS[provider][0];
    set({ judgeProvider: provider, judgeModel: model });
  },

  setJudgeModel: (model: string) => {
    set({ judgeModel: model });
  },

  setConversationModel: (model: string) => {
    set({ conversationModel: model });
  },

  fetchPrompts: async () => {
    try {
      const res = await fetch('/api/prompts');
      const prompts = (await res.json()) as PromptMetadata[];
      set({ prompts });
    } catch (error) {
      console.error('Failed to fetch prompts:', error);
    }
  },

  fetchTools: async () => {
    try {
      const res = await fetch('/api/tools');
      const tools = (await res.json()) as ToolMetadata[];
      set({ tools });
    } catch (error) {
      console.error('Failed to fetch tools:', error);
    }
  },

  fetchFixtures: async () => {
    try {
      const res = await fetch('/api/fixtures');
      const fixtures = (await res.json()) as FixtureItem[];
      set({ fixtures });
    } catch (error) {
      console.error('Failed to fetch fixtures:', error);
    }
  },

  updatePrompt: async (prompt: PromptMetadata) => {
    try {
      const response = await fetch('/api/prompts', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(prompt),
      });

      if (!response.ok) {
        throw new Error('Failed to update prompt');
      }

      // Refresh prompts list
      await get().fetchPrompts();
    } catch (error) {
      console.error('Failed to update prompt:', error);
      throw error;
    }
  },

  createPromptVariant: async (originalPrompt: PromptMetadata, variantName: string) => {
    try {
      const timestamp = Date.now();
      const variant: PromptMetadata = {
        ...originalPrompt,
        path: originalPrompt.path.replace(/\.(ts|js)$/, `.${variantName}_${timestamp}.$1`),
        contextHints: {
          ...originalPrompt.contextHints,
          exportName: `${originalPrompt.contextHints?.exportName || 'Prompt'}_${variantName}`,
        },
      };

      const response = await fetch('/api/prompts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(variant),
      });

      if (!response.ok) {
        throw new Error('Failed to create prompt variant');
      }

      const savedVariant = await response.json();

      // Refresh prompts list
      await get().fetchPrompts();

      return savedVariant;
    } catch (error) {
      console.error('Failed to create prompt variant:', error);
      throw error;
    }
  },
}));

export { PROVIDER_MODELS };
