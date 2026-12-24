/**
 * job-queue.ts — Wiki Job Queue Interface
 *
 * Abstracts job lifecycle management for wiki ingest operations.
 * Current implementation is in-memory; future implementations may
 * use Redis, Bull, or other queue systems.
 */

// ─── Types ────────────────────────────────────────────────────

export interface JobState {
    status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
    progress: string;
    progressNum?: string;
    newPages?: string[];
    updatedPages?: string[];
    error?: string;
}

// ─── Interface ────────────────────────────────────────────────

export interface WikiJobQueue {
    /** Create a new job, initial status: pending. `owner` records the creator's email for later authorization. */
    create(jobId: string, owner?: string): void;

    /** Mark a job as cancelled. Returns false when the job does not exist or the owner does not match. */
    cancel(jobId: string, owner?: string): boolean;

    /** Check if a job has been cancelled (internal, no ownership check — used by the background worker). */
    isCancelled(jobId: string): boolean;

    /** Update job state (progress, status, etc.) */
    updateStatus(jobId: string, state: Partial<JobState>): void;

    /**
     * Get current job state. When `owner` is provided it must match the
     * creator; mismatches and legacy-ownerless jobs queried WITH an owner
     * both return null so the caller can answer 404 without leaking
     * job existence.
     */
    getStatus(jobId: string, owner?: string): JobState | null;

    /** Remove a job from the queue (cleanup) */
    remove(jobId: string): void;
}

// ─── In-Memory Implementation ─────────────────────────────────

/** Terminal states keep their record for this long, then lazily evicted. */
const JOB_TTL_MS = 30 * 60 * 1000;
/** Sweep expired jobs at most once per interval to keep getStatus cheap. */
const SWEEP_INTERVAL_MS = 10 * 1000;

function isTerminal(status: JobState['status']): boolean {
    return status === 'completed' || status === 'failed' || status === 'cancelled';
}

export class MemoryJobQueue implements WikiJobQueue {
    private jobs = new Map<string, {
        cancelled: boolean;
        state: JobState;
        owner?: string;
        createdAt: number;
        updatedAt: number;
    }>();
    private lastSweepAt = 0;

    private sweep(force = false): void {
        const now = Date.now();
        if (!force && now - this.lastSweepAt < SWEEP_INTERVAL_MS) return;
        this.lastSweepAt = now;
        for (const [jobId, job] of this.jobs) {
            if (isTerminal(job.state.status) && now - job.updatedAt > JOB_TTL_MS) {
                this.jobs.delete(jobId);
                console.log(`[wiki:job] TTL evicted job: ${jobId}`);
            }
        }
    }

    create(jobId: string, owner?: string): void {
        this.sweep();
        this.jobs.set(jobId, {
            cancelled: false,
            state: { status: 'pending', progress: 'Preparing...' },
            owner: owner || undefined,
            createdAt: Date.now(),
            updatedAt: Date.now(),
        });
        console.log(`[wiki:job] Created job: ${jobId}${owner ? ` owner=${owner}` : ''}`);
    }

    cancel(jobId: string, owner?: string): boolean {
        const job = this.jobs.get(jobId);
        if (!job) {
            console.log(`[wiki:job] Cancel ignored — job not found: ${jobId}`);
            return false;
        }
        if (job.owner && owner && job.owner !== owner) {
            console.log(`[wiki:job] Cancel denied — owner mismatch for job: ${jobId}`);
            return false;
        }
        job.cancelled = true;
        // Do NOT immediately set status to 'cancelled' here.
        // The background process will set the final status after
        // finishing the current file to avoid premature UI cleanup.
        console.log(`[wiki:job] Cancel requested for job: ${jobId}`);
        return true;
    }

    isCancelled(jobId: string): boolean {
        const job = this.jobs.get(jobId);
        return job ? job.cancelled : false;
    }

    updateStatus(jobId: string, state: Partial<JobState>): void {
        const job = this.jobs.get(jobId);
        if (job) {
            Object.assign(job.state, state);
            job.updatedAt = Date.now();
            console.log(`[wiki:job] Status update ${jobId}: status=${job.state.status} progress="${job.state.progress}"`);
        } else {
            console.log(`[wiki:job] Status update ignored — job not found: ${jobId}`);
        }
    }

    getStatus(jobId: string, owner?: string): JobState | null {
        this.sweep();
        const job = this.jobs.get(jobId);
        if (!job) return null;
        // Ownership check: jobs created by someone else are invisible.
        // Ownerless (legacy) jobs queried WITH an owner are also hidden —
        // we cannot verify the requester, so fail closed.
        if (owner && job.owner && job.owner !== owner) return null;
        if (owner && !job.owner) return null;
        const result = { ...job.state };
        console.log(`[wiki:job] Status read ${jobId}: status=${result.status} progress="${result.progress}"`);
        return result;
    }

    remove(jobId: string): void {
        const existed = this.jobs.has(jobId);
        this.jobs.delete(jobId);
        if (existed) {
            console.log(`[wiki:job] Removed job: ${jobId}`);
        }
    }
}

// ─── Singleton ────────────────────────────────────────────────

export const wikiJobQueue: WikiJobQueue = new MemoryJobQueue();
