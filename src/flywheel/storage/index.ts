export interface CandidateAnchor {
    id: string;
    query: string;
    intent: string; // The intent assigned (by LLM)
    confidence: number;
    semanticCandidate?: {
        intent: string;
        confidence: number;
    };
    timestamp: number;
    status: 'pending' | 'approved' | 'rejected' | 'promoted';
    validatedBy?: string;
    notes?: string;
}

export interface FlywheelStorage {
    addCandidate(candidate: CandidateAnchor): Promise<void>;
    getCandidates(filter?: { status?: CandidateAnchor['status']; limit?: number }): Promise<CandidateAnchor[]>;
    updateCandidate(id: string, updates: Partial<CandidateAnchor>): Promise<void>;
    getMetrics(): Promise<Record<string, number>>;
}
