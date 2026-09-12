import { Configuration, createNestablePublicClientApplication, IPublicClientApplication, SilentRequest } from "@azure/msal-browser";

/**
 * Default MSAL public-client settings, used when the backend does not provide
 * enterprise overrides (SaaS / CDN-hosted plugin, offline, fetch failure).
 * These mirror the DEFAULTS in enterprise-chat/server/src/routes/site.ts and
 * can be overridden per-enterprise via the admin panel (Outlook 插件页 →
 * Microsoft Graph 配置) — served publicly by GET /api/site/config.
 */
const DEFAULT_CLIENT_ID = "d421ac7a-557d-40cd-b03f-72e4d3b05b3e";
const DEFAULT_AUTHORITY = "https://login.microsoftonline.com/common";

let msalInstance: IPublicClientApplication | undefined = undefined;
let loadedClientId = "";
let initPromise: Promise<void> | undefined = undefined;

/**
 * Fetch enterprise-configured MSAL settings from the backend.
 *
 * The Outlook add-in taskpane is served by the enterprise server itself
 * (see the manifest SourceLocation), so a relative fetch reaches the same
 * server's /api/site/config endpoint. When the plugin is hosted elsewhere
 * (CDN / SaaS) or the endpoint is unavailable, fall back to the defaults.
 */
async function fetchMsalConfig(): Promise<{ clientId: string; authority: string }> {
    try {
        const response = await fetch("/api/site/config");
        if (!response.ok) {
            throw new Error(`site config returned ${response.status}`);
        }
        const result = await response.json();
        const data = result?.data || {};
        return {
            clientId: (data.outlook_graph_client_id || "").trim() || DEFAULT_CLIENT_ID,
            authority: (data.outlook_graph_authority || "").trim() || DEFAULT_AUTHORITY,
        };
    } catch (err) {
        console.warn("Failed to load Graph config from backend, using defaults:", err);
        return { clientId: DEFAULT_CLIENT_ID, authority: DEFAULT_AUTHORITY };
    }
}

/**
 * Initialize MSAL as a nestable public client application.
 *
 * The clientId/authority come from the enterprise backend when available.
 * MSAL instances are bound to a clientId, so the instance is only (re)created
 * when the effective clientId differs from the one currently loaded; concurrent
 * callers share a single in-flight initialization via `initPromise`.
 */
async function initMsal() {
    if (msalInstance && initPromise) {
        await initPromise;
        return;
    }
    if (!initPromise) {
        initPromise = (async () => {
            const { clientId, authority } = await fetchMsalConfig();
            if (msalInstance && loadedClientId === clientId) {
                return;
            }
            const msalConfig: Configuration = {
                auth: {
                    clientId: clientId,
                    authority: authority,
                },
            };
            console.log("Initializing MSAL with clientId:", clientId, "authority:", authority);
            msalInstance = await createNestablePublicClientApplication(msalConfig);
            loadedClientId = clientId;
        })();
    }
    try {
        await initPromise;
    } catch (err) {
        // Allow a later retry if initialization failed.
        initPromise = undefined;
        throw err;
    }
}

export async function getGraphAccessToken(): Promise<string> {
    await initMsal();
    // Specify minimum scopes needed for the access token.
    const tokenRequest: SilentRequest = {
        scopes: ["User.Read", "Mail.ReadWrite", "Tasks.ReadWrite", "Mail.Read", "Calendars.ReadWrite", "Contacts.ReadWrite.Shared", "Mail.Send"],
        // redirectUri: "https://localhost:3001/email-chat/index.html",
    };
    let accessToken = null;

    // TODO 1: Use msalInstance to get an access token.
    try {
        console.log('acquireTokenSilent', tokenRequest)
        const userAccount = await msalInstance!.acquireTokenSilent(tokenRequest);
        console.log("Acquired token silently.");
        accessToken = userAccount.accessToken;
    } catch (silentError) {
        // TODO 1a: Handle acquireTokenSilent failure.
        // if (silentError instanceof InteractionRequiredAuthError) {
        console.log(`Unable to acquire token silently: ${silentError}`);
        // Silent acquisition failed. Continue to interactive acquisition.
        try {
            console.log('acquireTokenPopup', tokenRequest)
            const userAccount = await msalInstance!.acquireTokenPopup(tokenRequest);
            console.log("Acquired token interactively.");
            accessToken = userAccount.accessToken;
        } catch (popupError) {
            // Acquire token interactive failure.
            console.error(`Unable to acquire token interactively: ${popupError}`);
            return ""
        }
        // } else {
        //     // Acquire token silent failure. Error can't be resolved through interaction.
        //     console.error(`Unable to acquire token silently: ${silentError}`);
        //     return;
        // }

    }
    return accessToken;
    // // TODO 2: Call the Microsoft Graph API.
    // // Call the Microsoft Graph API with the access token.
    // const response = await fetch(
    //     `https://graph.microsoft.com/v1.0/me/drive/root/children?$select=name&$top=10`,
    //     {
    //         headers: { Authorization: `Bearer ${accessToken}` },
    //     }
    // );

    // if (response.ok) {
    //     // Write file names to the console.
    //     const data = await response.json();
    //     const names = data.value.map((item: any) => item.name);

    //     // Be sure the taskpane.html has an element with Id = item-subject.
    //     const label = document.getElementById("item-subject");

    //     // Write file names to task pane and the console.
    //     const nameText = names.join(", ");
    //     if (label) label.textContent = nameText;
    //     console.log(nameText);
    // } else {
    //     const errorText = await response.text();
    //     console.error("Microsoft Graph call failed - error text: " + errorText);
    // }
}
