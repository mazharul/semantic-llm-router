import { describe, it, expect, beforeEach } from 'vitest';
import { Flywheel } from '../src/flywheel';
import { MemoryFlywheelStorage } from '../src/flywheel/storage/memory';

describe('Flywheel', () => {
    let flywheel: Flywheel;

    beforeEach(() => {
        flywheel = new Flywheel({
            enabled: true,
            storage: 'memory',
            autoValidation: true,
            validationThreshold: 0.9
        });
    });

    it('should log a candidate', async () => {
        await flywheel.logCandidate('query', 'intentA', 0.8);
        const candidates = await flywheel.getCandidates();
        expect(candidates).toHaveLength(1);
        expect(candidates[0].query).toBe('query');
        expect(candidates[0].status).toBe('pending');
    });

    it('should auto-validate high confidence candidates', async () => {
        // threshold is 0.9
        await flywheel.logCandidate('perfect', 'intentA', 0.95);
        const candidates = await flywheel.getValidatedCandidates();
        expect(candidates).toHaveLength(1);
        expect(candidates[0].status).toBe('approved');
        expect(candidates[0].validatedBy).toBe('auto-validation');
    });

    it('should respect semantic agreement for auto-validation', async () => {
        // If LLM has high conf but semantics disagrees -> should NOT auto validate (unless logic says otherwise)
        // Current logic: 
        // if (llmConfidence >= threshold) {
        //    if (!semanticCandidate || agreesWithSemantic) { approve }
        // }

        await flywheel.logCandidate(
            'conflict',
            'intentLLM',
            0.95,
            { intent: 'intentSemantic', confidence: 0.5 } // Disagreement
        );

        const candidates = await flywheel.getCandidates();
        const pending = candidates.find(c => c.query === 'conflict');
        expect(pending?.status).toBe('pending');
    });

    it('should allow manual validation', async () => {
        await flywheel.logCandidate('manual', 'intentA', 0.5);
        let candidates = await flywheel.getCandidates();
        const id = candidates[0].id;

        await flywheel.validateCandidate(id, true, 'human');
        candidates = await flywheel.getCandidates();

        expect(candidates[0].status).toBe('approved');
        expect(candidates[0].validatedBy).toBe('human');
    });

    it('should mark promoted', async () => {
        await flywheel.logCandidate('promo', 'intentA', 0.95); // Auto-approved
        const validated = await flywheel.getValidatedCandidates();
        const id = validated[0].id;

        await flywheel.markPromoted([id]);

        const candidates = await flywheel.getCandidates();
        expect(candidates[0].status).toBe('promoted');
    });
});
