import { EventEmitter } from 'events';
import { v4 as uuidv4 } from 'uuid';
import * as fs from 'fs';
import {
    HybridRouterConfig,
    Intent,
    RouteResult,
    Guardrail,
} from './types';
import {
    createEmbeddingProvider,
    EmbeddingProvider,
} from './providers/embeddings';
import {
    createLlmProvider,
    LlmProvider,
} from './providers/llm';
import { Flywheel } from './flywheel';
import { cosineSimilarity } from './utils/math';

interface CachedEmbedding {
    text: string;
    vector: number[];
    intent: string;
}

interface RouterMetrics {
    totalQueries: number;
    semanticHits: number;
    llmFallbacks: number;
    errors: number;
    guardrailTriggers: number;
    avgLatency: number;
}

export class HybridRouter extends EventEmitter {
    private config: HybridRouterConfig;
    private embeddingProvider: EmbeddingProvider;
    private llmProvider: LlmProvider;
    public flywheel?: Flywheel;

    private intents: Map<string, Intent> = new Map();
    private intentEmbeddings: CachedEmbedding[] = [];

    private guardrails: Map<string, Guardrail> = new Map();
    private guardrailEmbeddings: { text: string; vector: number[]; guardrail: string }[] = [];

    private metrics: RouterMetrics = {
        totalQueries: 0,
        semanticHits: 0,
        llmFallbacks: 0,
        errors: 0,
        guardrailTriggers: 0,
        avgLatency: 0,
    };
    private totalLatencySum = 0;

    constructor(config: HybridRouterConfig) {
        super();
        this.config = config;
        this.embeddingProvider = createEmbeddingProvider(config.embedding);
        this.llmProvider = createLlmProvider(config.llm);

        if (config.flywheel?.enabled) {
            this.flywheel = new Flywheel(config.flywheel);
        }
    }

    async initialize(): Promise<void> {
        // Warmup or pre-loading can happen here
    }

    /**
     * Load intents from a JSON file.
     */
    async loadIntents(filePath: string): Promise<void> {
        try {
            const data = fs.readFileSync(filePath, 'utf-8');
            const intents: Record<string, Omit<Intent, 'name'>> = JSON.parse(data);

            for (const [name, intent] of Object.entries(intents)) {
                await this.addIntent(name, intent);
            }
        } catch (error) {
            this.emit('error', new Error(`Failed to load intents from ${filePath}: ${error}`));
            throw error;
        }
    }

    async addIntent(name: string, intent: Omit<Intent, 'name'>): Promise<void> {
        this.intents.set(name, { name, ...intent });
        const embeddings = await this.embeddingProvider.embedDocuments(intent.anchors);

        intent.anchors.forEach((anchor, index) => {
            this.intentEmbeddings.push({
                text: anchor,
                vector: embeddings[index],
                intent: name,
            });
        });
    }

    async addGuardrail(name: string, guardrail: Omit<Guardrail, 'name'>): Promise<void> {
        this.guardrails.set(name, { name, ...guardrail });
        const embeddings = await this.embeddingProvider.embedDocuments(guardrail.anchors);

        guardrail.anchors.forEach((anchor, index) => {
            this.guardrailEmbeddings.push({
                text: anchor,
                vector: embeddings[index],
                guardrail: name,
            });
        });
    }

    /**
     * Promote validated candidates from the Flywheel to the running router.
     */
    async promote(): Promise<{ promoted: number }> {
        if (!this.flywheel) {
            throw new Error("Flywheel is not enabled");
        }

        const candidates = await this.flywheel.getValidatedCandidates();
        if (candidates.length === 0) {
            return { promoted: 0 };
        }

        const byIntent: Record<string, string[]> = {};
        const idsToPromote: string[] = [];

        for (const c of candidates) {
            if (!byIntent[c.intent]) {
                byIntent[c.intent] = [];
            }
            byIntent[c.intent].push(c.query);
            idsToPromote.push(c.id);
        }

        for (const [intentName, anchors] of Object.entries(byIntent)) {
            let intent = this.intents.get(intentName);
            if (!intent) {
                intent = { name: intentName, anchors: [] };
                this.intents.set(intentName, intent);
            }

            const embeddings = await this.embeddingProvider.embedDocuments(anchors);

            anchors.forEach((anchor, index) => {
                this.intentEmbeddings.push({
                    text: anchor,
                    vector: embeddings[index],
                    intent: intentName,
                });
                intent?.anchors.push(anchor);
            });
        }

        await this.flywheel.markPromoted(idsToPromote);

        return { promoted: idsToPromote.length };
    }

    /**
     * Route a single query.
     */
    async route(query: string, context?: Record<string, unknown>): Promise<RouteResult> {
        const start = Date.now();
        this.metrics.totalQueries++;

        try {
            const queryEmbedding = await this.embeddingProvider.embedQuery(query);

            // 1. Check Guardrails
            const guardrailResult = await this.checkGuardrails(query, queryEmbedding);
            if (guardrailResult?.action === 'block') {
                this.recordMetrics(Date.now() - start, 'guardrail');
                return {
                    intent: 'blocked',
                    confidence: 1,
                    source: 'semantic', // technically guardrail
                    latency: Date.now() - start,
                    guardrail: guardrailResult,
                    metadata: {},
                };
            }

            // 2. Semantic Routing
            const semanticMatch = this.findBestMatch(queryEmbedding);
            const intentConfig = semanticMatch ? this.intents.get(semanticMatch.intent) : undefined;
            const threshold = intentConfig?.threshold ?? this.config.defaultThreshold ?? 0.8;

            if (semanticMatch && semanticMatch.confidence >= threshold) {
                this.recordMetrics(Date.now() - start, 'semantic');
                return {
                    intent: semanticMatch.intent,
                    confidence: semanticMatch.confidence,
                    source: 'semantic',
                    latency: Date.now() - start,
                    guardrail: guardrailResult || undefined,
                    metadata: intentConfig?.metadata || {},
                };
            }

            // 3. LLM Fallback
            if (this.config.enableLlmFallback !== false) {
                const llmStart = Date.now();
                try {
                    const intentsList = Array.from(this.intents.values());
                    const llmResult = await this.llmProvider.classify(query, intentsList, context);

                    this.emit('llm_fallback', {
                        query,
                        semanticMatch,
                        llmResult,
                        latency: Date.now() - llmStart
                    });

                    if (this.flywheel) {
                        this.flywheel.logCandidate(
                            query,
                            llmResult.intent,
                            llmResult.confidence,
                            semanticMatch ? { intent: semanticMatch.intent, confidence: semanticMatch.confidence } : undefined,
                            { explanation: llmResult.explanation }
                        ).catch(err => console.error('Flywheel log error:', err));
                    }

                    this.recordMetrics(Date.now() - start, 'llm');
                    return {
                        intent: llmResult.intent,
                        confidence: llmResult.confidence,
                        source: 'llm_fallback',
                        latency: Date.now() - start,
                        guardrail: guardrailResult || undefined,
                        metadata: { explanation: llmResult.explanation },
                        semanticCandidate: semanticMatch ? {
                            intent: semanticMatch.intent,
                            confidence: semanticMatch.confidence,
                        } : undefined,
                    };
                } catch (error) {
                    // LLM failed
                    this.emit('error', error);
                    this.metrics.errors++;
                    console.error('LLM Fallback failed:', error);
                }
            }

            // 4. Ultimate Fallback
            this.recordMetrics(Date.now() - start, 'fallback');
            return {
                intent: this.config.fallbackIntent || 'unknown',
                confidence: semanticMatch?.confidence || 0,
                source: 'semantic',
                latency: Date.now() - start,
                guardrail: guardrailResult || undefined,
                metadata: {},
            };

        } catch (error) {
            this.emit('error', error);
            this.metrics.errors++;
            throw error;
        }
    }

    /**
     * Batch route operation.
     */
    async routeBatch(queries: string[]): Promise<RouteResult[]> {
        // Optimized implementation could allow embeddingProvider to take batch directly.
        // Current embeddingProvider interface supports embedDocuments, so we can use that!
        const start = Date.now();

        // Use Promise.all for simple parallelization if provider doesn't support true batching internally,
        // but embedDocuments is designed for batching.
        // However, route() logic is complex (guardrails, LLM fallback), so for now we map parallel calls.

        // TODO: True optimization would involve batching embeddings first, then processing logic.
        // For simplicity in this iteration, we parallelize the route calls.
        return Promise.all(queries.map(q => this.route(q)));
    }

    getMetrics(): RouterMetrics {
        return { ...this.metrics };
    }

    private recordMetrics(latency: number, type: 'semantic' | 'llm' | 'guardrail' | 'fallback') {
        this.totalLatencySum += latency;
        this.metrics.avgLatency = this.totalLatencySum / this.metrics.totalQueries;

        if (type === 'semantic') this.metrics.semanticHits++;
        if (type === 'llm') this.metrics.llmFallbacks++;
        if (type === 'guardrail') this.metrics.guardrailTriggers++;
    }

    private findBestMatch(embedding: number[]): { intent: string, confidence: number } | null {
        let bestScore = -1;
        let bestIntent = null;

        for (const item of this.intentEmbeddings) {
            const score = cosineSimilarity(embedding, item.vector);
            if (score > bestScore) {
                bestScore = score;
                bestIntent = item.intent;
            }
        }

        if (bestIntent) {
            return { intent: bestIntent, confidence: bestScore };
        }
        return null;
    }

    private async checkGuardrails(query: string, embedding: number[]) {
        for (const item of this.guardrailEmbeddings) {
            const score = cosineSimilarity(embedding, item.vector);
            const guardrail = this.guardrails.get(item.guardrail);
            const threshold = guardrail?.threshold ?? 0.8;

            if (score >= threshold && guardrail) {
                this.emit('guardrail_triggered', {
                    guardrail: guardrail.name,
                    query,
                    score,
                });
                return {
                    triggered: true,
                    name: guardrail.name,
                    action: guardrail.action,
                    response: guardrail.response || null,
                };
            }
        }
        return null;
    }
}
