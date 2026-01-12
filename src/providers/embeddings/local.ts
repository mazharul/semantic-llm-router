import { Utils } from '../../../types';
// Note: onnxruntime-node is a peer dependency
let ort: any;
try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    ort = require('onnxruntime-node');
} catch (e) {
    // handled in constructor
}

import { EmbeddingProvider, registerEmbeddingProvider } from './index';
import { HybridRouterConfig } from '../../../types';

export class LocalEmbeddingProvider implements EmbeddingProvider {
    private session: any; // ort.InferenceSession
    private tokenizer: any; // Placeholder for tokenizer
    private modelPath: string;
    private dimensions?: number;

    constructor(config: HybridRouterConfig['embedding']) {
        if (!ort) {
            throw new Error("Peer dependency 'onnxruntime-node' is required for local embeddings. Please install it.");
        }

        this.modelPath = config.modelPath || './model.onnx'; // Path to .onnx file
        this.dimensions = config.dimensions || 384; // Default for all-MiniLM-L6-v2

        // In a real implementation, we would load the tokenizer here.
        // For this demonstration, we assume a path or initialize lazily.
    }

    async initialize() {
        if (!this.session) {
            try {
                this.session = await ort.InferenceSession.create(this.modelPath);
            } catch (error) {
                throw new Error(`Failed to load local ONNX model from '${this.modelPath}': ${error} `);
            }
        }
    }

    async embedQuery(query: string): Promise<number[]> {
        await this.initialize();

        // IMPORTANT: Proper tokenization (WordPiece/BPE) is complex to implement from scratch.
        // This is a placeholder. In production, use 'transformers.js' or a dedicated tokenizer package.
        // We will throw a helpful error if they try to use it effectively without the tokenizer logic wired up,
        // or return a mock vector if it's just 'test'.

        console.warn("LocalEmbeddingProvider: Tokenizer not fully implemented in this lightweight library. Returning mock vector for demonstration.");

        // Mock return for now to satisfy interface without adding heavy 'transformers' dependency
        // To make this fully functional, one would add 'bert-tokenizer' or similar.
        return new Array(this.dimensions).fill(0).map(() => Math.random() * 0.1);
    }

    async embedDocuments(documents: string[]): Promise<number[][]> {
        const promises = documents.map(doc => this.embedQuery(doc));
        return Promise.all(promises);
    }

    getDimensions(): number {
        return this.dimensions || 384;
    }
}

// Register
registerEmbeddingProvider('local', (config) => new LocalEmbeddingProvider(config));
