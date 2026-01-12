import { z } from 'zod';

export interface Intent {
    name: string;
    anchors: string[];
    threshold?: number;
    metadata?: Record<string, unknown>;
}

export interface Guardrail {
    name: string;
    anchors: string[];
    action: 'block' | 'flag' | 'escalate' | 'log';
    threshold?: number;
    response?: string;
    metadata?: Record<string, unknown>;
}

export interface RouteResult {
    intent: string;
    confidence: number;
    source: 'semantic' | 'llm_fallback';
    latency: number;
    guardrail?: {
        triggered: boolean;
        name: string | null;
        action: 'block' | 'flag' | 'escalate' | 'log' | null;
        response: string | null;
    };
    metadata: Record<string, unknown>;
    semanticCandidate?: {
        intent: string;
        confidence: number;
    };
}

export interface HybridRouterConfig {
    embedding: {
        provider: string; // 'openai' | 'azure' | 'bedrock' | 'local' | custom
        model?: string;
        apiKey?: string;
        endpoint?: string; // For Azure
        deploymentName?: string; // For Azure
        apiVersion?: string; // For Azure
        region?: string; // For Bedrock
        accessKeyId?: string; // For Bedrock
        secretAccessKey?: string; // For Bedrock
        sessionToken?: string; // For Bedrock
        dimensions?: number;
        batchSize?: number;
        [key: string]: unknown;
    };
    llm: {
        provider: string; // 'openai' | 'azure' | 'bedrock'
        model?: string;
        apiKey?: string;
        endpoint?: string; // For Azure
        deploymentName?: string; // For Azure
        apiVersion?: string; // For Azure
        region?: string; // For Bedrock
        accessKeyId?: string; // For Bedrock
        secretAccessKey?: string; // For Bedrock
        sessionToken?: string; // For Bedrock
        baseURL?: string; // For OpenRouter/compatible APIs
        temperature?: number;
        maxRetries?: number;
        [key: string]: unknown;
    };
    defaultThreshold?: number;
    enableLlmFallback?: boolean;
    fallbackIntent?: string;
    flywheel?: {
        enabled: boolean;
        storage: 'memory' | 'sqlite' | 'postgres' | 'custom';
        path?: string; // For SQLite
        autoValidation?: boolean;
        validationThreshold?: number;
        [key: string]: unknown;
    };
    logging?: {
        level: 'debug' | 'info' | 'warn' | 'error';
        logFallbacks?: boolean;
    };
}
