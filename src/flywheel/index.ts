import { v4 as uuidv4 } from 'uuid';
import { FlywheelStorage, CandidateAnchor } from './storage';
import { SqliteFlywheelStorage } from './storage/sqlite';
import { MemoryFlywheelStorage } from './storage/memory';
import { HybridRouterConfig } from '../types';

export * from './storage';

export class Flywheel {
    private storage: FlywheelStorage;
    private config: HybridRouterConfig['flywheel'];

    constructor(config: HybridRouterConfig['flywheel']) {
        this.config = config;
        if (config?.storage === 'sqlite') {
            this.storage = new SqliteFlywheelStorage(config.path || './flywheel.db');
        } else if (config?.storage === 'memory') {
            this.storage = new MemoryFlywheelStorage();
        } else {
            // Fallback or custom
            this.storage = new MemoryFlywheelStorage();
        }
    }

    async logCandidate(
        query: string,
        llmIntent: string,
        llmConfidence: number,
        semanticCandidate?: { intent: string; confidence: number },
        metadata?: Record<string, unknown>
    ): Promise<void> {
        if (!this.config?.enabled) return;

        const candidate: CandidateAnchor = {
            id: uuidv4(),
            query,
            intent: llmIntent,
            confidence: llmConfidence,
            semanticCandidate,
            timestamp: Date.now(),
            status: 'pending',
            notes: metadata?.explanation ? String(metadata.explanation) : undefined,
        };

        // Auto-validation logic
        if (this.config.autoValidation) {
            const threshold = this.config.validationThreshold || 0.9;

            // Case 1: High confidence LLM and agrees with semantic (if semantic existed but was below threshold)
            const agreesWithSemantic = semanticCandidate && semanticCandidate.intent === llmIntent;

            // Case 2: Very high confidence LLM
            if (llmConfidence >= threshold) {
                if (!semanticCandidate || agreesWithSemantic) {
                    candidate.status = 'approved';
                    candidate.validatedBy = 'auto-validation';
                }
            }
        }

        await this.storage.addCandidate(candidate);
    }

    async getCandidates(filter?: { status?: CandidateAnchor['status']; limit?: number }) {
        return this.storage.getCandidates(filter);
    }

    async validateCandidate(id: string, approved: boolean, validatedBy: string, notes?: string) {
        await this.storage.updateCandidate(id, {
            status: approved ? 'approved' : 'rejected',
            validatedBy,
            notes,
        });
    }

    async getMetrics() {
        return this.storage.getMetrics();
    }

    async getValidatedCandidates(): Promise<CandidateAnchor[]> {
        return this.storage.getCandidates({ status: 'approved' });
    }

    async markPromoted(ids: string[]): Promise<void> {
        const promises = ids.map(id =>
            this.storage.updateCandidate(id, { status: 'promoted' })
        );
        await Promise.all(promises);
    }
}
