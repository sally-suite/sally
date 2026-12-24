/**
 * Base (no-op) variant of the project-URL sync hook.
 *
 * Platform-specific variants keep the chat project context in sync with the
 * URL: `.desk.tsx` for desk and mock:desk builds (scoped `{backend}:{sourceId}:{id}`
 * URLs), `.enter.tsx` for the enterprise build (legacy numeric `/p/:id`).
 * This base variant is only hit by builds without a URL-driven project model
 * (web/cdn) and simply does nothing.
 */
export default function useProjectUrlSync() {
    // no-op
}

export function ProjectUrlSync() {
    useProjectUrlSync();
    return null;
}
