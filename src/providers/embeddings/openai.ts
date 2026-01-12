import OpenAI from 'openai';
import { EmbeddingProvider, EmbeddingResult, registerEmbeddingProvider } from './index';
import { HybridRouterConfig } from '../../../types';

export class OpenAIEmbeddingProvider implements EmbeddingProvider {
    private client: OpenAI;
    private model: string;
    private dimensions?: number;

    constructor(config: HybridRouterConfig['embedding']) {
        this.client = new OpenAI({
            apiKey: config.apiKey,
            baseURL: config.baseURL, // Support for custom endpoints
        });
        this.model = config.model || 'text-embedding-3-small';
        this.dimensions = config.dimensions;
    }

    async embedQuery(query: string): Promise<number[]> {
        const response = await this.client.embeddings.create({
            model: this.model,
            input: query,
            dimensions: this.dimensions,
        });
        return response.data[0].embedding;
    }

    async embedDocuments(documents: string[]): Promise<number[][]> {
        const response = await this.client.embeddings.create({
            model: this.model,
            input: documents,
            dimensions: this.dimensions,
        });
        return response.data.map((item) => item.embedding);
    }

    getDimensions(): number {
        return this.dimensions || 1536; // Default for text-embedding-3-small
    }
}

// Register the provider
registerEmbeddingProvider('openai', (config) => new OpenAIEmbeddingProvider(config));
