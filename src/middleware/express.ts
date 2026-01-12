import type { Request, Response, NextFunction } from 'express';
import { HybridRouter } from '../router';

export interface ExpressMiddlewareConfig {
    queryField?: string; // Field in req.body or req.query (default: 'message')
    attachResult?: boolean; // Attach to req.routeResult (default: true)
    abortOnBlock?: boolean; // Send 403 immediately if blocked (default: true)
}

declare global {
    namespace Express {
        interface Request {
            routeResult?: any;
        }
    }
}

export function expressMiddleware(router: HybridRouter, config: ExpressMiddlewareConfig = {}) {
    const queryField = config.queryField || 'message';
    const attachResult = config.attachResult !== false;
    const abortOnBlock = config.abortOnBlock !== false;

    return async (req: Request, res: Response, next: NextFunction) => {
        try {
            // Look in body, then query
            const query = req.body?.[queryField] || req.query?.[queryField];

            if (!query || typeof query !== 'string') {
                // Did not find query, skip or error? 
                // Typically we allow continuing if it's not a chat route?
                // But if this middleware is mounted, we expect a query.
                // We'll call next() to be safe, maybe unrelated request.
                return next();
            }

            const result = await router.route(query, {
                ip: req.ip,
                userAgent: req.get('User-Agent'),
            });

            if (abortOnBlock && result.guardrail?.action === 'block') {
                res.status(403).json({
                    error: 'Blocked',
                    message: result.guardrail.response || 'Request blocked by safety guardrails.',
                });
                return;
            }

            if (attachResult) {
                req.routeResult = result;
            }

            next();
        } catch (error) {
            next(error);
        }
    };
}
