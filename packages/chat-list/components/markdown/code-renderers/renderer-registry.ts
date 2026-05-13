import { ICodeRenderer } from './base-renderer';

/**
 * Registry for managing code renderers
 * Allows dynamic registration and lookup of renderers by language
 */
class CodeRendererRegistry {
    private renderers: ICodeRenderer[] = [];

    /**
     * Register a new code renderer
     */
    register(renderer: ICodeRenderer): void {
        this.renderers.push(renderer);
    }

    /**
     * Get the appropriate renderer for a given language
     * Returns null if no renderer is found
     */
    getRenderer(language: string): ICodeRenderer | null {
        return this.renderers.find(r => r.canHandle(language)) || null;
    }

    /**
     * Get all registered renderers
     */
    getAllRenderers(): ICodeRenderer[] {
        return [...this.renderers];
    }

    /**
     * Clear all registered renderers (useful for testing)
     */
    clear(): void {
        this.renderers = [];
    }
}

// Export singleton instance
export const registry = new CodeRendererRegistry();

// Auto-register all renderers when this module is imported
export function initializeRenderers() {
    // Import and register all renderers
    import('./mermaid-renderer').then(({ MermaidRenderer }) => {
        registry.register(new MermaidRenderer());
    });

    import('./echart-renderer').then(({ EChartCodeRenderer }) => {
        registry.register(new EChartCodeRenderer());
    });

    import('./svg-renderer').then(({ SvgCodeRenderer }) => {
        registry.register(new SvgCodeRenderer());
    });

    import('./executable-renderer').then(({ ExecutableRenderer }) => {
        registry.register(new ExecutableRenderer());
    });

    import('./drawio-renderer').then(({ DrawioRenderer }) => {
        registry.register(new DrawioRenderer());
    });

    import('./infographic-renderer').then(({ InfographicCodeRenderer }) => {
        registry.register(new InfographicCodeRenderer());
    });
}

// Initialize immediately
initializeRenderers();
