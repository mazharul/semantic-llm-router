import { describe, it, expect, vi, beforeEach } from 'vitest';
import { expressMiddleware } from '../src/middleware/express';
import { HybridRouter } from '../src/router';
import './mocks';

// Mock Express req/res/next
function createReqRes() {
    const req: any = {
        body: {},
        query: {},
        ip: '127.0.0.1',
        get: vi.fn().mockReturnValue('UserAgent')
    };
    const res: any = {
        status: vi.fn().mockReturnThis(),
        json: vi.fn()
    };
    const next = vi.fn();
    return { req, res, next };
}

describe('Express Middleware', () => {
    let router: HybridRouter;

    beforeEach(async () => {
        router = new HybridRouter({
            embedding: { provider: 'mock' },
            llm: { provider: 'mock' }
        });
        await router.initialize();
        // Mock route method to strictly control output
        // @ts-expect-error - Mocking read-only/private property if needed
        router.route = vi.fn().mockResolvedValue({
            intent: 'test_intent',
            confidence: 1.0,
            source: 'semantic',
            latency: 10,
            metadata: {}
        });
    });

    it('should route request and attach result', async () => {
        const handler = expressMiddleware(router);
        const { req, res, next } = createReqRes();
        req.body.message = 'hello';

        await handler(req, res, next);

        expect(router.route).toHaveBeenCalledWith('hello', expect.anything());
        expect(req.routeResult).toBeDefined();
        expect(req.routeResult.intent).toBe('test_intent');
        expect(next).toHaveBeenCalled();
    });

    it('should block if guardrail triggers and abortOnBlock is true', async () => {
        // @ts-expect-error - Mocking read-only/private property if needed
        router.route = vi.fn().mockResolvedValue({
            intent: 'blocked',
            confidence: 1,
            source: 'semantic',
            guardrail: { action: 'block', response: 'No.' },
            metadata: {}
        });

        const handler = expressMiddleware(router, { abortOnBlock: true });
        const { req, res, next } = createReqRes();
        req.body.message = 'bad';

        await handler(req, res, next);

        expect(res.status).toHaveBeenCalledWith(403);
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ error: 'Blocked' }));
        expect(next).not.toHaveBeenCalled();
    });
});
