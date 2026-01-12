import {
    BedrockRuntimeClient,
    InvokeModelCommand,
} from '@aws-sdk/client-bedrock-runtime';
import { LlmProvider, LlmClassificationResult, registerLlmProvider } from './index';
import { HybridRouterConfig, Intent } from '../../../types';

export class AwsBedrockLlmProvider implements LlmProvider {
    private client: BedrockRuntimeClient;
    private modelId: string;

    constructor(config: HybridRouterConfig['llm']) {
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
        this.modelId = config.model || 'anthropic.claude-3-haiku-20240307-v1:0';
    }

    async classify(
        query: string,
        intents: Intent[],
        context?: Record<string, unknown>
    ): Promise<LlmClassificationResult> {
        const isClaude = this.modelId.includes('claude');
        const isTitan = this.modelId.includes('titan');
        const isLlama = this.modelId.includes('llama');

        // Prompt construction specifically for JSON output
        const prompt = this.constructPrompt(query, intents, isClaude);

        let result: any;

        if (isClaude) {
            result = await this.invokeClaude(prompt);
        } else if (isTitan) {
            // Placeholder for Titan specific invocation
            throw new Error("Titan LLM implementation pending specific prompt format verification");
        } else if (isLlama) {
            // Placeholder for Llama
            throw new Error("Llama LLM implementation pending specific prompt format verification");
        } else {
            // Fallback or generic invoke
            result = await this.invokeClaude(prompt); // Assume Claude behavior as default for now
        }

        return {
            intent: result.intent,
            confidence: result.confidence,
            explanation: result.explanation,
            usage: result.usage,
        };
    }

    private constructPrompt(query: string, intents: Intent[], isClaude: boolean): string {
        const intentList = intents.map((i) => `- ${i.name}: ${i.anchors.join(', ')}`).join('\n');

        if (isClaude) {
            return `
You are an intent classifier.
Classify the following query into one of these intents:
${intentList}

Query: "${query}"

Respond with valid JSON only, no other text.
Format: { "intent": "string", "confidence": number, "explanation": "string" }
`;
        }

        // Generic prompt
        return `
Classify this query: "${query}"
Intents:
${intentList}

Return JSON: { "intent": "string", "confidence": number, "explanation": "string" }
`;
    }

    private async invokeClaude(prompt: string): Promise<any> {
        const payload = {
            anthropic_version: 'bedrock-2023-05-31',
            max_tokens: 1000,
            messages: [
                {
                    role: 'user',
                    content: [
                        {
                            type: 'text',
                            text: prompt,
                        },
                    ],
                },
            ],
            temperature: 0,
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

        try {
            const textContent = body.content[0].text;
            return JSON.parse(textContent);
        } catch (e) {
            throw new Error(`Failed to parse Bedrock Claude response: ${e}`);
        }
    }
}

// Register
registerLlmProvider('bedrock', (config) => new AwsBedrockLlmProvider(config));
