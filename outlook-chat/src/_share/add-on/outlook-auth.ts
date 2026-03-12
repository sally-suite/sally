import { Configuration, createNestablePublicClientApplication, IPublicClientApplication, SilentRequest } from "@azure/msal-browser";

let msalInstance: IPublicClientApplication | undefined = undefined;

/**
 * Initialize MSAL as a nestable public client application.
  */
async function initMsal() {
    if (!msalInstance) {
        const clientId = "d421ac7a-557d-40cd-b03f-72e4d3b05b3e";
        const msalConfig: Configuration = {
            auth: {
                clientId: clientId,
                authority: "https://login.microsoftonline.com/common",
                // redirectUri: "https://localhost:3001/email-chat/index.html",
                // navigateToLoginRequestUrl: true
            },
            // cache: {
            //     cacheLocation: "localStorage"
            // }
        };
        console.log(msalConfig)
        msalInstance = await createNestablePublicClientApplication(msalConfig);
    }
}

export async function getGraphAccessToken(): Promise<string> {
    await initMsal();
    // Specify minimum scopes needed for the access token.
    const tokenRequest: SilentRequest = {
        scopes: ["User.Read", "Mail.ReadWrite", "Tasks.ReadWrite", "Mail.Read", "Calendars.ReadWrite", "Mail.Send"],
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
