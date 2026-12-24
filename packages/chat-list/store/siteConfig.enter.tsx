import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import api from 'chat-list/api';
import { DEFAULT_SITE_CONFIG, ISiteConfig } from 'chat-list/types/site';
import { resolveSiteAssetUrl } from 'chat-list/utils/site-asset-url';

export interface ISiteConfigState {
  siteConfig: ISiteConfig;
  loading: boolean;
  refresh: () => void;
}

const SiteConfigContext = createContext<ISiteConfigState>({
  siteConfig: DEFAULT_SITE_CONFIG,
  loading: false,
  refresh: () => {},
});

/**
 * Read the site-level configuration (site_name / site_logo / enable_dark /
 * supported_languages) that the admin panel maintains.
 *
 * Compatibility: if the running server does not expose GET /site/config (e.g.
 * the C-end / desktop / office builds) or the request fails, we keep
 * DEFAULT_SITE_CONFIG so the UI never changes for those deployments. Only
 * enterprise deployments serve real values.
 */
export function useSiteConfig() {
  return useContext(SiteConfigContext);
}

export function SiteConfigProvider({ children }: { children?: React.ReactNode }) {
  const [siteConfig, setSiteConfig] = useState<ISiteConfig>(DEFAULT_SITE_CONFIG);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res: any = await (api as any).getSiteConfig();
      // The server returns the raw payload on success (code===0 is unwrapped by
      // the request layer). Handle both the unwrapped object and a `data` field.
      const data = res && typeof res === 'object' && res.data != null ? res.data : res;
      if (data && typeof data === 'object') {
        setSiteConfig({
          siteName:
            typeof data.site_name === 'string' ? data.site_name : DEFAULT_SITE_CONFIG.siteName,
          domainName:
            typeof data.domain_name === 'string' ? data.domain_name : DEFAULT_SITE_CONFIG.domainName,
          siteLogo:
            resolveSiteAssetUrl(
              typeof data.site_logo === 'string' ? data.site_logo : DEFAULT_SITE_CONFIG.siteLogo
            ),
          enableDark:
            typeof data.enable_dark === 'boolean'
              ? data.enable_dark
              : DEFAULT_SITE_CONFIG.enableDark,
          supportedLanguages: Array.isArray(data.supported_languages)
            ? data.supported_languages.filter(
                (lang: unknown): lang is string => typeof lang === 'string' && lang.length > 0
              )
            : DEFAULT_SITE_CONFIG.supportedLanguages,
          // Whether the site allows self-registration. Defaults to allowed so the
          // register option stays available unless an admin explicitly disables it.
          allowRegister:
            typeof data.enable_regist === 'boolean'
              ? data.enable_regist
              : DEFAULT_SITE_CONFIG.allowRegister,
          // Whether users may select/switch the model (default true).
          allowModelSelect:
            typeof data.allow_model_select === 'boolean'
              ? data.allow_model_select
              : DEFAULT_SITE_CONFIG.allowModelSelect,
          // Whether users may configure model parameters (default true).
          allowModelConfig:
            typeof data.allow_model_config === 'boolean'
              ? data.allow_model_config
              : DEFAULT_SITE_CONFIG.allowModelConfig,
          // Contact info for the "contact us" entry (empty → not shown).
          contactEmail:
            typeof data.contact_email === 'string' ? data.contact_email.trim() : '',
          contactUrl:
            typeof data.contact_url === 'string' ? data.contact_url.trim() : '',
          // Brand primary color (#RRGGBB) configured by the admin. The server
          // already validates the format; empty → keep the built-in default.
          primaryColor:
            typeof data.primary_color === 'string' ? data.primary_color.trim() : '',
        });
      }
    } catch (e) {
      // Endpoint missing / non-enterprise server → keep defaults.
      setSiteConfig(DEFAULT_SITE_CONFIG);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Apply site_name to the document title (only when an admin configured one).
  useEffect(() => {
    if (siteConfig.siteName && typeof document !== 'undefined') {
      document.title = siteConfig.siteName;
    }
  }, [siteConfig.siteName]);

  const value = useMemo(
    () => ({ siteConfig, loading, refresh }),
    [siteConfig, loading, refresh]
  );

  return <SiteConfigContext.Provider value={value}>{children}</SiteConfigContext.Provider>;
}
