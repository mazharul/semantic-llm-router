import Database from 'better-sqlite3';
import { CandidateAnchor, FlywheelStorage } from './index';

export class SqliteFlywheelStorage implements FlywheelStorage {
    private db: Database.Database;

    constructor(path: string) {
        this.db = new Database(path);
        this.initialize();
    }

    private initialize() {
        this.db.exec(`
      CREATE TABLE IF NOT EXISTS candidates (
        id TEXT PRIMARY KEY,
        query TEXT NOT NULL,
        intent TEXT NOT NULL,
        confidence REAL NOT NULL,
        semantic_intent TEXT,
        semantic_confidence REAL,
        timestamp INTEGER NOT NULL,
        status TEXT NOT NULL,
        validated_by TEXT,
        notes TEXT
      )
    `);
    }

    async addCandidate(candidate: CandidateAnchor): Promise<void> {
        const stmt = this.db.prepare(`
      INSERT INTO candidates (
        id, query, intent, confidence, 
        semantic_intent, semantic_confidence, 
        timestamp, status, validated_by, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

        stmt.run(
            candidate.id,
            candidate.query,
            candidate.intent,
            candidate.confidence,
            candidate.semanticCandidate?.intent || null,
            candidate.semanticCandidate?.confidence || null,
            candidate.timestamp,
            candidate.status,
            candidate.validatedBy || null,
            candidate.notes || null
        );
    }

    async getCandidates(filter?: { status?: CandidateAnchor['status']; limit?: number }): Promise<CandidateAnchor[]> {
        let query = 'SELECT * FROM candidates';
        const params: (string | number)[] = [];

        if (filter?.status) {
            query += ' WHERE status = ?';
            params.push(filter.status);
        }

        query += ' ORDER BY timestamp DESC';

        if (filter?.limit) {
            query += ' LIMIT ?';
            params.push(filter.limit);
        }

        const stmt = this.db.prepare(query);
        const rows = stmt.all(...params) as any[];

        return rows.map(row => ({
            id: row.id,
            query: row.query,
            intent: row.intent,
            confidence: row.confidence,
            semanticCandidate: row.semantic_intent ? {
                intent: row.semantic_intent,
                confidence: row.semantic_confidence,
            } : undefined,
            timestamp: row.timestamp,
            status: row.status,
            validatedBy: row.validated_by,
            notes: row.notes,
        }));
    }

    async updateCandidate(id: string, updates: Partial<CandidateAnchor>): Promise<void> {
        const sets: string[] = [];
        const params: any[] = [];

        if (updates.status) { sets.push('status = ?'); params.push(updates.status); }
        if (updates.validatedBy) { sets.push('validated_by = ?'); params.push(updates.validatedBy); }
        if (updates.notes) { sets.push('notes = ?'); params.push(updates.notes); }
        // Add other fields as needed

        if (sets.length === 0) return;

        params.push(id);
        const stmt = this.db.prepare(`UPDATE candidates SET ${sets.join(', ')} WHERE id = ?`);
        stmt.run(...params);
    }

    async getMetrics(): Promise<Record<string, number>> {
        const stmt = this.db.prepare('SELECT status, COUNT(*) as count FROM candidates GROUP BY status');
        const rows = stmt.all() as { status: string; count: number }[];

        const metrics: Record<string, number> = {};
        rows.forEach(row => {
            metrics[row.status] = row.count;
        });

        return metrics;
    }
}
