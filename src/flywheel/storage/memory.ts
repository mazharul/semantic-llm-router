import { CandidateAnchor, FlywheelStorage } from './index';

export class MemoryFlywheelStorage implements FlywheelStorage {
    private candidates: Map<string, CandidateAnchor> = new Map();

    async addCandidate(candidate: CandidateAnchor): Promise<void> {
        this.candidates.set(candidate.id, candidate);
    }

    async getCandidates(filter?: { status?: CandidateAnchor['status']; limit?: number }): Promise<CandidateAnchor[]> {
        let result = Array.from(this.candidates.values());

        if (filter?.status) {
            result = result.filter(c => c.status === filter.status);
        }

        result.sort((a, b) => b.timestamp - a.timestamp);

        if (filter?.limit) {
            result = result.slice(0, filter.limit);
        }

        return result;
    }

    async updateCandidate(id: string, updates: Partial<CandidateAnchor>): Promise<void> {
        const existing = this.candidates.get(id);
        if (!existing) return;
        this.candidates.set(id, { ...existing, ...updates });
    }

    async getMetrics(): Promise<Record<string, number>> {
        const metrics: Record<string, number> = {};
        for (const c of this.candidates.values()) {
            metrics[c.status] = (metrics[c.status] || 0) + 1;
        }
        return metrics;
    }
}
