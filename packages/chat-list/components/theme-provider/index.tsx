import React, { createContext, useContext, useEffect, useState } from "react"
import { useSiteConfig } from "chat-list/store/siteConfig"

type Theme = "dark" | "light" | "system"

type ThemeProviderProps = {
    children: React.ReactNode
    defaultTheme?: Theme
    storageKey?: string
}

type ThemeProviderState = {
    theme: Theme
    setTheme: (theme: Theme) => void
}

const initialState: ThemeProviderState = {
    theme: "system",
    setTheme: () => null,
}

/**
 * Convert a #RRGGBB hex color to HSL channel values (h: 0-360, s/l: 0-100).
 * Returns null when the input is not a well-formed hex color.
 */
function hexToHsl(hex: string): [number, number, number] | null {
    const match = /^#([0-9a-fA-F]{6})$/.exec(hex.trim())
    if (!match) return null
    const r = parseInt(match[1].slice(0, 2), 16) / 255
    const g = parseInt(match[1].slice(2, 4), 16) / 255
    const b = parseInt(match[1].slice(4, 6), 16) / 255
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    const l = (max + min) / 2
    let h = 0
    let s = 0
    if (max !== min) {
        const d = max - min
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
        if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60
        else if (max === g) h = ((b - r) / d + 2) * 60
        else h = ((r - g) / d + 4) * 60
    }
    return [h, s * 100, l * 100]
}

/**
 * Apply the admin-configured brand primary color to the document.
 *
 * Sets `--brand-*` CSS variables and toggles a `theme-primary` class on
 * <html>; the actual `--primary` / `--ring` / `--primary-foreground` mapping
 * (including the dark-mode lightened variant) lives in global.css. Passing an
 * empty / invalid color removes the class so the built-in theme is restored.
 */
function applyPrimaryColor(color: string) {
    const root = window.document.documentElement
    const hsl = hexToHsl(color)
    if (!hsl) {
        root.classList.remove("theme-primary")
        return
    }
    const [h, s, l] = hsl
    // Dark mode: lift lightness so the color stays readable on dark surfaces.
    const darkL = Math.min(l + 15, 85)
    // Pick a readable foreground (white vs. near-black) from relative luminance.
    const lNorm = l / 100
    const chroma = (1 - Math.abs(2 * lNorm - 1)) * (s / 100)
    const rgb = (() => {
        const c = chroma
        const hp = h / 60
        const x = c * (1 - Math.abs((hp % 2) - 1))
        const [r1, g1, b1] =
            hp < 1 ? [c, x, 0] : hp < 2 ? [x, c, 0] : hp < 3 ? [0, c, x] : hp < 4 ? [0, x, c] : hp < 5 ? [x, 0, c] : [c, 0, x]
        const m = lNorm - c / 2
        return [r1 + m, g1 + m, b1 + m]
    })()
    const relativeLuminance =
        0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]
    const fg = relativeLuminance > 0.55 ? "240 10% 3.9%" : "0 0% 100%"

    root.style.setProperty("--brand-primary", `${h} ${s}% ${l}%`)
    root.style.setProperty("--brand-primary-dark", `${h} ${s}% ${darkL}%`)
    root.style.setProperty("--brand-primary-foreground", fg)
    root.style.setProperty("--brand-ring", `${h} ${s}% ${l}%`)
    root.style.setProperty("--brand-ring-dark", `${h} ${s}% ${Math.max(darkL - 12, 20)}%`)
    root.classList.add("theme-primary")
}

const ThemeProviderContext = createContext<ThemeProviderState>(initialState)

export function ThemeProvider({
    children,
    defaultTheme = "system",
    storageKey = "vite-ui-theme",
    ...props
}: ThemeProviderProps) {
    const [theme, setTheme] = useState<Theme>(
        () => (localStorage.getItem(storageKey) as Theme) || defaultTheme
    )

    // Site-level dark-mode switch (enterprise only). Defaults to `true`, so the
    // C-end / desktop / office builds keep their existing theme behaviour.
    const { siteConfig } = useSiteConfig()
    const enableDark = siteConfig.enableDark

    useEffect(() => {
        const root = window.document.documentElement

        root.classList.remove("light", "dark")

        if (enableDark === false) {
            // Admin disabled dark mode for this site → force light theme.
            root.classList.add("light")
            return
        }

        if (theme === "system") {
            const systemTheme = window.matchMedia("(prefers-color-scheme: dark)")
                .matches
                ? "dark"
                : "light"

            root.classList.add(systemTheme)
            return
        }

        root.classList.add(theme)
    }, [theme, enableDark])

    // Apply the admin-configured brand primary color (enterprise only; empty
    // for other deployments → no-op / restores the built-in theme).
    useEffect(() => {
        if (siteConfig.primaryColor) {
            applyPrimaryColor(siteConfig.primaryColor)
        } else {
            window.document.documentElement.classList.remove('theme-primary')
        }
    }, [siteConfig.primaryColor])

    const value = {
        theme,
        setTheme: (theme: Theme) => {
            localStorage.setItem(storageKey, theme)
            setTheme(theme)
        },
    }

    return (
        <ThemeProviderContext.Provider {...props} value={value}>
            {children}
        </ThemeProviderContext.Provider>
    )
}

export const useTheme = () => {
    const context = useContext(ThemeProviderContext)

    if (context === undefined)
        throw new Error("useTheme must be used within a ThemeProvider")

    return context
}