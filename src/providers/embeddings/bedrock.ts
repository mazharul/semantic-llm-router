import {
    BedrockRuntimeClient,
    InvokeModelCommand,
} from '@aws-sdk/client-bedrock-runtime';
import { EmbeddingProvider, registerEmbeddingProvider } from './index';
import { HybridRouterConfig } from '../../../types';

export class AwsBedrockEmbeddingProvider implements EmbeddingProvider {
    private client: BedrockRuntimeClient;
    private modelId: string;
    private dimensions?: number;

    constructor(config: HybridRouterConfig['embedding']) {
        this.client = new BedrockRuntimeClient({
            region: config.region || process.env.AWS_REGION,
            credentials:
                config.accessKeyId && config.secretAccessKey
                    ? {
                        accessKeyId: config.accessKeyId,
                        secretAccessKey: config.secretAccessKey,
                        sessionToken: config.sessionToken,
                    }
                    : undefined,
        });
        this.modelId = config.model || 'amazon.titan-embed-text-v1';
        this.dimensions = config.dimensions;
    }

    async embedQuery(query: string): Promise<number[]> {
        const response = await this.invokeModel(query);
        return response.embedding;
    }

    async embedDocuments(documents: string[]): Promise<number[][]> {
        // Bedrock implementation varies by model. Titan supports batching? 
        // Usually it's one by one or batched in specific formats.
        // For simplicity and compatibility, we'll parallelize basic requests here.
        const promises = documents.map((doc) => this.embedQuery(doc));
        return Promise.all(promises);
    }

    getDimensions(): number {
        return this.dimensions || 1536; // Titan v1 is 1536 by default
    }

    private async invokeModel(text: string): Promise<{ embedding: number[] }> {
        const payload = {
            inputText: text,
        };

        const command = new InvokeModelCommand({
            modelId: this.modelId,
            contentType: 'application/json',
            accept: 'application/json',
            body: JSON.stringify(payload),
        });

        const response = await this.client.send(command);
        const bodyString = new TextDecoder().decode(response.body);
        const body = JSON.parse(bodyString);
        return body;
    }
}

// Register
registerEmbeddingProvider('bedrock', (config) => new AwsBedrockEmbeddingProvider(config));
