import { describe, it, expect, beforeEach, vi } from 'vitest';
import { HybridRouter } from '../src/router';
import './mocks'; // Shared mocks registry

describe('HybridRouter', () => {
    let router: HybridRouter;
    const v1 = [1, 0, 0];
    const v2 = [0, 1, 0];

    beforeEach(async () => {
        router = new HybridRouter({
            embedding: {
                provider: 'mock',
                predefined: {
                    'hello': v1,
                    'bye': v2,
                    'complex query': [0, 0, 1]
                }
            },
            llm: {
                provider: 'mock',
            },
            defaultThreshold: 0.8
        });

        await router.initialize();
        await router.addIntent('greeting', { anchors: ['hello'] });
        await router.addIntent('farewell', { anchors: ['bye'] });
    });

    it('should route semantically with high confidence', async () => {
        // 'hello' maps to v1, which is exact match for greeting anchor
        const result = await router.route('hello');

        expect(result.intent).toBe('greeting');
        expect(result.source).toBe('semantic');
        expect(result.confidence).toBeGreaterThan(0.99);
    });

    it('should route to fallback intent if semantic match is low and LLM disabled', async () => {
        const routerNoLlm = new HybridRouter({
            embedding: {
                provider: 'mock',
                predefined: {
                    'unknown_query': [0, 0, 1],
                    'hello': [1, 0, 0]
                } // orthogonal to v1, v2
            },
            llm: { provider: 'mock' },
            enableLlmFallback: false,
            fallbackIntent: 'catch_all'
        });
        await routerNoLlm.addIntent('greeting', { anchors: ['hello'] });

        const result = await routerNoLlm.route('unknown_query');
        expect(result.intent).toBe('catch_all');
        expect(result.source).toBe('semantic');
    });

    it('should trigger LLM fallback if semantic match is low', async () => {
        // 'complex' is not in predefined embeddings, so it gets a random vector -> likely low cosine similarity
        // MockLlmProvider handles 'complex' by returning 'complex_intent'
        const result = await router.route('complex query');

        expect(result.source).toBe('llm_fallback');
        // The mock LLM returns 'complex_intent' or 'mock_intent' depending on query
        // "complex query" -> 'complex_intent'
        expect(result.intent).toBe('complex_intent');
    });

    it('should block query if guardrail is triggered', async () => {
        await router.addGuardrail('bad_input', {
            anchors: ['bad'],
            action: 'block',
            threshold: 0.8
        });

        // We need to ensure 'bad' query matches 'bad' anchor
        // Re-init router to inject specific vectors for this test locally or update logic?
        // Easier: Just create a new router with specific mock data for this test
        const guardrailRouter = new HybridRouter({
            embedding: {
                provider: 'mock',
                predefined: {
                    'bad': [1, 1, 1],
                    'bad_query': [1, 1, 1] // exact match
                }
            },
            llm: { provider: 'mock' }
        });
        await guardrailRouter.addGuardrail('integrity', {
            anchors: ['bad'],
            action: 'block'
        });

        const result = await guardrailRouter.route('bad_query');
        expect(result.guardrail?.triggered).toBe(true);
        expect(result.guardrail?.action).toBe('block');
        expect(result.intent).toBe('blocked');
    });

    it('should batch route queries', async () => {
        const results = await router.routeBatch(['hello', 'bye']);
        expect(results).toHaveLength(2);
        expect(results[0].intent).toBe('greeting');
        expect(results[1].intent).toBe('farewell');
    });
});
