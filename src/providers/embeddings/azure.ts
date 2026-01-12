import { AzureOpenAI } from 'openai';
import { EmbeddingProvider, registerEmbeddingProvider } from './index';
import { HybridRouterConfig } from '../../../types';

export class AzureOpenAIEmbeddingProvider implements EmbeddingProvider {
    private client: AzureOpenAI;
    private deploymentName: string;
    private dimensions?: number;

    constructor(config: HybridRouterConfig['embedding']) {
        if (!config.endpoint || !config.deploymentName) {
            throw new Error("Azure OpenAI requires 'endpoint' and 'deploymentName'");
        }

        this.client = new AzureOpenAI({
            apiKey: config.apiKey,
            endpoint: config.endpoint,
            deployment: config.deploymentName,
            apiVersion: config.apiVersion || '2024-02-01',
        });
        this.deploymentName = config.deploymentName;
        this.dimensions = config.dimensions;
    }

    async embedQuery(query: string): Promise<number[]> {
        const response = await this.client.embeddings.create({
            model: this.deploymentName,
            input: query,
            dimensions: this.dimensions,
        });
        return response.data[0].embedding;
    }

    async embedDocuments(documents: string[]): Promise<number[][]> {
        const response = await this.client.embeddings.create({
            model: this.deploymentName,
            input: documents,
            dimensions: this.dimensions,
        });
        return response.data.map((item) => item.embedding);
    }

    getDimensions(): number {
        return this.dimensions || 1536; // Default assumption, though configurable
    }
}

// Register
registerEmbeddingProvider('azure', (config) => new AzureOpenAIEmbeddingProvider(config));
