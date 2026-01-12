import { HybridRouterConfig, Intent } from '../../types';

export interface LlmUrl {
    url: string;
}

export interface LlmClassificationResult {
    intent: string;
    confidence: number;
    explanation?: string; // Reasoning from LLM
    usage?: {
        promptTokens: number;
        completionTokens: number;
        totalTokens: number;
    };
}

export interface LlmProvider {
    /**
     * Classify a query against a list of intents.
     * Implementation should construct the prompt and parse the standard output.
     */
    classify(query: string, intents: Intent[], context?: Record<string, unknown>): Promise<LlmClassificationResult>;
}

export type LlmProviderFactory = (
    config: HybridRouterConfig['llm']
) => LlmProvider;

// Registry to hold provider implementations
const providerRegistry: Record<string, LlmProviderFactory> = {};

export function registerLlmProvider(name: string, factory: LlmProviderFactory) {
    providerRegistry[name] = factory;
}

export function createLlmProvider(config: HybridRouterConfig['llm']): LlmProvider {
    const factory = providerRegistry[config.provider];
    if (!factory) {
        throw new Error(`LLM provider '${config.provider}' not found. Supported providers: ${Object.keys(providerRegistry).join(', ')}`);
    }
    return factory(config);
}

export * from './openai';
export * from './bedrock';
export * from './azure';
