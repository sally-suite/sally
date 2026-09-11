/**
 * Site-level configuration that the admin panel manages (see
 * enterprise-chat/web-admin/src/pages/Config.tsx) and that the C-end chat
 * client consumes. Only enterprise deployments serve these values; for every
 * other build the SiteConfigProvider falls back to DEFAULT_SITE_CONFIG so the
 * UI keeps working unchanged.
 */
export interface ISiteConfig {
  /** Display name of the site (falls back to '' → keep default title). */
  siteName: string;
  /** Site domain / URL (falls back to '' → keep default link). */
  domainName: string;
  /** Site logo, usually a data-URL or URL. Empty string → keep default logo. */
  siteLogo: string;
  /** Whether dark mode is enabled. true (default) → honor the existing theme. */
  enableDark: boolean;
  /** Codes of the languages the site allows switching to. Empty → all supported. */
  supportedLanguages: string[];
  /**
   * Whether the site allows self-registration. true (default) → the login modal
   * also offers a "switch to register" option; false → login only.
   */
  allowRegister: boolean;
  /**
   * Whether users are allowed to select/switch the model. true (default) → show
   * the model selector; false → hide it.
   */
  allowModelSelect: boolean;
  /**
   * Whether users are allowed to configure model parameters (temperature, max
   * tokens, thinking, reasoning effort, etc.). true (default) → show the model
   * config; false → hide it.
   */
  allowModelConfig: boolean;
  /**
   * Contact email shown in the "contact us" entry. Empty string → not shown.
   */
  contactEmail: string;
  /**
   * Contact URL (website / ticket system, etc.) shown in the "contact us"
   * entry. Empty string → not shown.
   */
  contactUrl: string;
  /**
   * Brand primary color as #RRGGBB, configured by the admin. Empty string →
   * keep the built-in default theme color.
   */
  primaryColor: string;
}

export const DEFAULT_SITE_CONFIG: ISiteConfig = {
  siteName: '',
  domainName: '',
  siteLogo: '',
  enableDark: true,
  supportedLanguages: [],
  allowRegister: true,
  allowModelSelect: true,
  allowModelConfig: true,
  contactEmail: '',
  contactUrl: '',
  primaryColor: '',
};

