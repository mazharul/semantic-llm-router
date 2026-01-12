import OpenAI from 'openai';
import { LlmProvider, LlmClassificationResult, registerLlmProvider } from './index';
import { HybridRouterConfig, Intent } from '../../../types';

export class OpenAILlmProvider implements LlmProvider {
    private client: OpenAI;
    private model: string;

    constructor(config: HybridRouterConfig['llm']) {
        this.client = new OpenAI({
            apiKey: config.apiKey,
            baseURL: config.baseURL, // vital for OpenRouter support
        });
        this.model = config.model || 'gpt-4o-mini';
    }

    async classify(query: string, intents: Intent[]): Promise<LlmClassificationResult> {
        const prompt = `
You are an intent classifier.
Classify the following query into one of these intents:
${intents.map((i) => `- ${i.name}: ${i.anchors.join(', ')}`).join('\n')}

Query: "${query}"

Return JSON only: { "intent": "string", "confidence": number, "explanation": "string" }
`;

        const response = await this.client.chat.completions.create({
            model: this.model,
            messages: [{ role: 'user', content: prompt }],
            response_format: { type: 'json_object' },
            temperature: 0,
        });

        const content = response.choices[0].message.content;
        if (!content) {
            throw new Error('LLM returned empty response');
        }

        const result = JSON.parse(content);
        return {
            intent: result.intent,
            confidence: result.confidence,
            explanation: result.explanation,
            usage: {
                promptTokens: response.usage?.prompt_tokens || 0,
                completionTokens: response.usage?.completion_tokens || 0,
                totalTokens: response.usage?.total_tokens || 0,
            },
        };
    }
}

// Register the provider
registerLlmProvider('openai', (config) => new OpenAILlmProvider(config));
