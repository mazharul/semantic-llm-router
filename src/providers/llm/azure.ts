import { AzureOpenAI } from 'openai';
import { LlmProvider, LlmClassificationResult, registerLlmProvider } from './index';
import { HybridRouterConfig, Intent } from '../../../types';

export class AzureOpenAILlmProvider implements LlmProvider {
    private client: AzureOpenAI;
    private deploymentName: string;

    constructor(config: HybridRouterConfig['llm']) {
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
            model: this.deploymentName, // In Azure SDK, this is often ignored if deployment is set in client, but good to have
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

// Register
registerLlmProvider('azure', (config) => new AzureOpenAILlmProvider(config));
