import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import fp from 'fastify-plugin';
import { HybridRouter } from '../router';

export interface FastifyPluginConfig {
    router: HybridRouter;
    prefix?: string;
}

const fastifyRouterPlugin: FastifyPluginAsync<FastifyPluginConfig> = async (fastify, config) => {
    const { router, prefix = '/api' } = config;

    fastify.post(`${prefix}/route`, async (request: any, reply) => {
        const { query, context } = request.body || {};
        if (!query) {
            return reply.code(400).send({ error: 'Missing "query" field' });
        }

        const result = await router.route(query, context);

        if (result.guardrail?.action === 'block') {
            return reply.code(403).send(result);
        }

        return result;
    });

    fastify.get(`${prefix}/metrics`, async (request, reply) => {
        if (!router.flywheel) {
            return reply.code(404).send({ error: 'Flywheel not enabled' });
        }
        return router.flywheel.getMetrics();
    });
};

export const fastifyPlugin = fp(fastifyRouterPlugin, {
    name: 'semantic-llm-router-plugin',
});
