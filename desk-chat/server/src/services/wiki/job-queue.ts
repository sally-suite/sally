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
    /** Create a new job, initial status: pending */
    create(jobId: string): void;

    /** Mark a job as cancelled */
    cancel(jobId: string): void;

    /** Check if a job has been cancelled */
    isCancelled(jobId: string): boolean;

    /** Update job state (progress, status, etc.) */
    updateStatus(jobId: string, state: Partial<JobState>): void;

    /** Get current job state */
    getStatus(jobId: string): JobState | null;

    /** Remove a job from the queue (cleanup) */
    remove(jobId: string): void;
}

// ─── In-Memory Implementation ─────────────────────────────────

export class MemoryJobQueue implements WikiJobQueue {
    private jobs = new Map<string, { cancelled: boolean; state: JobState }>();

    create(jobId: string): void {
        this.jobs.set(jobId, {
            cancelled: false,
            state: { status: 'pending', progress: 'Preparing...' },
        });
        console.log(`[wiki:job] Created job: ${jobId}`);
    }

    cancel(jobId: string): void {
        const job = this.jobs.get(jobId);
        if (job) {
            job.cancelled = true;
            // Do NOT immediately set status to 'cancelled' here.
            // The background process will set the final status after
            // finishing the current file to avoid premature UI cleanup.
            console.log(`[wiki:job] Cancel requested for job: ${jobId}`);
        } else {
            console.log(`[wiki:job] Cancel ignored — job not found: ${jobId}`);
        }
    }

    isCancelled(jobId: string): boolean {
        const job = this.jobs.get(jobId);
        return job ? job.cancelled : false;
    }

    updateStatus(jobId: string, state: Partial<JobState>): void {
        const job = this.jobs.get(jobId);
        if (job) {
            Object.assign(job.state, state);
            console.log(`[wiki:job] Status update ${jobId}: status=${job.state.status} progress="${job.state.progress}"`);
        } else {
            console.log(`[wiki:job] Status update ignored — job not found: ${jobId}`);
        }
    }

    getStatus(jobId: string): JobState | null {
        const job = this.jobs.get(jobId);
        const result = job ? { ...job.state } : null;
        if (result) {
            console.log(`[wiki:job] Status read ${jobId}: status=${result.status} progress="${result.progress}"`);
        }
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
