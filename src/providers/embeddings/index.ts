import { HybridRouterConfig } from '../../types';

export interface EmbeddingResult {
    data: number[][]; // Batch embeddings
    usage?: {
        totalTokens: number;
        promptTokens?: number; // Optional as not all providers return it
    };
}

export interface EmbeddingProvider {
    /**
     * Embed a single query string.
     */
    embedQuery(query: string): Promise<number[]>;

    /**
     * Embed a batch of documents/anchors.
     */
    embedDocuments(documents: string[]): Promise<number[][]>;

    /**
     * Return the dimension size of the embeddings.
     */
    getDimensions(): number;
}

export type EmbeddingProviderFactory = (
    config: HybridRouterConfig['embedding']
) => EmbeddingProvider;

// Registry to hold provider implementations
const providerRegistry: Record<string, EmbeddingProviderFactory> = {};

export function registerEmbeddingProvider(name: string, factory: EmbeddingProviderFactory) {
    providerRegistry[name] = factory;
}

export function createEmbeddingProvider(config: HybridRouterConfig['embedding']): EmbeddingProvider {
    const factory = providerRegistry[config.provider];
    if (!factory) {
        throw new Error(`Embedding provider '${config.provider}' not found. Supported providers: ${Object.keys(providerRegistry).join(', ')}`);
    }
    return factory(config);
}

export * from './openai';
export * from './bedrock';
export * from './openai';
export * from './bedrock';
export * from './azure';
export * from './local';
