import { EmbeddingProvider } from '../src/providers/embeddings';
import { LlmProvider, LlmClassificationResult } from '../src/providers/llm';
import { registerEmbeddingProvider, registerLlmProvider } from '../src/index';

export class MockEmbeddingProvider implements EmbeddingProvider {
    private predefined: Record<string, number[]> = {};
    private dimensions: number = 1536;

    constructor(config: any) {
        if (config.predefined) {
            this.predefined = config.predefined;
            // Infer dimensions from first predefined vector
            const firstKey = Object.keys(this.predefined)[0];
            if (firstKey) {
                this.dimensions = this.predefined[firstKey].length;
            }
        }
        if (config.dimensions) {
            this.dimensions = config.dimensions;
        }
    }

    async embedQuery(query: string): Promise<number[]> {
        return this.predefined[query] || new Array(this.dimensions).fill(0).map(() => Math.random());
    }

    async embedDocuments(documents: string[]): Promise<number[][]> {
        return documents.map(doc => this.predefined[doc] || new Array(this.dimensions).fill(0).map(() => Math.random()));
    }

    getDimensions(): number {
        return this.dimensions;
    }
}

export class MockLlmProvider implements LlmProvider {
    constructor(config: any) { }

    async classify(query: string, intents: any[]): Promise<LlmClassificationResult> {
        // specific behavior for "complex" query
        if (query.includes('complex')) {
            return {
                intent: 'complex_intent',
                confidence: 0.95,
                explanation: 'Mocked LLM reasoning',
                usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 }
            };
        }

        return {
            intent: 'mock_intent',
            confidence: 0.9,
            explanation: 'Mocked LLM reasoning',
            usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 }
        };
    }
}

// Register them
registerEmbeddingProvider('mock', (config) => new MockEmbeddingProvider(config));
registerLlmProvider('mock', (config) => new MockLlmProvider(config));
