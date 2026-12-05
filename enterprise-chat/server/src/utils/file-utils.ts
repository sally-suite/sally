import path from 'path';
import fs from 'fs';

// On macOS (case-insensitive filesystem), normalize path using real path for comparison.
// This ensures paths like /Users/... and /users/... are treated as the same location.
function isSubPath(parent: string, child: string): boolean {
    const normalizedParent = path.resolve(parent);
    const normalizedChild = path.resolve(child);

    if (process.platform === 'darwin' || process.platform === 'win32') {
        // On macOS and Windows, filesystem is case-insensitive by default.
        // Try to get the real path of the parent (which is known to exist) for case-normalized comparison.
        let realParent: string;
        try {
            realParent = fs.realpathSync(normalizedParent);
        } catch {
            realParent = normalizedParent;
        }
        // Compare case-insensitively
        return normalizedChild.toLowerCase().startsWith(realParent.toLowerCase() + path.sep)
            || normalizedChild.toLowerCase() === realParent.toLowerCase();
    }

    return normalizedChild.startsWith(normalizedParent + path.sep)
        || normalizedChild === normalizedParent;
}

/**
 * Get the project root path from a project object.
 * @param project - The project model instance
 * @returns The project root directory path
 */
export function getProjectRoot(project: any): string {
    return project.path || '';
}

/**
 * Resolve a file path against the project root, supporting both absolute and relative paths.
 *
 * - If filePath is already an absolute path and is within the project root, use it as-is.
 * - If filePath is an absolute path outside the project root, return it directly (e.g. CLI commands).
 * - If filePath is relative, join it with the project root.
 * - Path traversal for relative paths is still rejected.
 *
 * @param root - The project root directory path
 * @param filePath - The file path from the request (can be absolute or relative)
 * @returns The resolved absolute file path
 * @throws Error if path traversal is detected
 */
export function resolveProjectPath(root: string, filePath: string): string {
    // URL-decode the path to handle percent-encoded non-ASCII characters (e.g. Chinese filenames).
    // react-markdown and other Markdown parsers URL-encode non-ASCII characters in image src,
    // which can result in paths like "07_%E7%83%AD%E5%8A%9B%E5%9B%BE.png" instead of "07_热力图.png".
    // decodeURIComponent is idempotent — decoding an already-decoded path has no effect.
    // Wrapped in try-catch to gracefully handle invalid %XX sequences.
    let normalizedPath = filePath;
    try {
        normalizedPath = decodeURIComponent(filePath);
    } catch {
        // Invalid percent-encoding — use the original path as-is.
        normalizedPath = filePath;
    }

    const rootNormalized = path.resolve(root);

    // "/" means the project root itself in our project-relative convention
    if (normalizedPath === '/') {
        return rootNormalized;
    }

    // Distinguish between an absolute filesystem path and a project-relative path:
    //
    // - "/" and "/folder/file.txt" are project-relative conventions — strip leading "/"
    //   and join with project root (same as before).
    // - "/Users/hongyin/documents/file.txt" is an absolute filesystem path — use as-is
    //   if it is within the project root.
    //
    // Heuristic: if filePath is absolute AND starts with the project root (case-insensitive
    // on macOS), treat it as an absolute filesystem path. Otherwise, treat it as relative.
    if (path.isAbsolute(normalizedPath) && rootNormalized.length > 0) {
        const resolved = path.resolve(normalizedPath);
        // Check if this looks like a real absolute path (i.e., it starts with the project root).
        // Use case-insensitive comparison on macOS and Windows to handle different casing.
        const isLikelyAbsolutePath = (process.platform === 'darwin' || process.platform === 'win32')
            ? resolved.toLowerCase().startsWith(rootNormalized.toLowerCase())
            : resolved.startsWith(rootNormalized);

        if (isLikelyAbsolutePath) {
            // It is an absolute filesystem path. Verify path traversal safety and normalize case.
            if (!isSubPath(root, resolved)) {
                throw new Error('Path traversal detected');
            }
            // Normalize case against root so that downstream path.relative() works correctly.
            return path.join(rootNormalized, resolved.slice(rootNormalized.length));
        }
        // Absolute path outside project root — use it directly (e.g. CLI commands).
        // The user is already authenticated.
        return resolved;
    }

    // Relative path: join with project root
    const sanitized = normalizedPath.replace(/^\//, '');
    const resolved = path.resolve(root, sanitized);
    if (!isSubPath(root, resolved)) {
        throw new Error('Path traversal detected');
    }
    return resolved;
}

/**
 * Resolve the real path (following symlinks) and verify it stays within the project root.
 *
 * This is a defense-in-depth measure for destructive operations (delete, rmdir).
 * While `resolveProjectPath` guards against textual path traversal (e.g., `../../`),
 * it does not protect against symlink attacks where a symlink inside the project
 * points to a location outside the project root.
 *
 * @param root - The project root directory path
 * @param resolvedPath - A path already resolved by `resolveProjectPath`
 * @returns The real absolute path (with symlinks resolved)
 * @throws Error if the real path is outside the project root
 */
export function validateRealPathWithinProject(root: string, resolvedPath: string): string {
    const rootNormalized = path.resolve(root);
    let realPath: string;
    try {
        realPath = fs.realpathSync(resolvedPath);
    } catch {
        // File/directory doesn't exist (yet) — fall back to the resolved path.
        // This is safe because `resolveProjectPath` already validated the textual path.
        return resolvedPath;
    }

    if (!isSubPath(root, realPath)) {
        throw new Error(
            `Symlink attack detected: the real path "${realPath}" is outside the project root "${rootNormalized}". Operation blocked.`
        );
    }

    return realPath;
}

/**
 * Validate that a path is not the project root itself (prevent accidental deletion of the entire project).
 *
 * @param root - The project root directory path
 * @param resolvedPath - A path already resolved by `resolveProjectPath` and `validateRealPathWithinProject`
 * @throws Error if the path is the project root
 */
export function assertNotProjectRoot(root: string, resolvedPath: string): void {
    const rootNormalized = path.resolve(root);
    const realPath = path.resolve(resolvedPath);
    if (process.platform === 'darwin' || process.platform === 'win32') {
        if (realPath.toLowerCase() === rootNormalized.toLowerCase()) {
            throw new Error('Cannot delete the project root directory itself.');
        }
    } else {
        if (realPath === rootNormalized) {
            throw new Error('Cannot delete the project root directory itself.');
        }
    }
}
