import { updateOrigin } from './updage-origin'
export const registMessage = () => {
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
        if (message.action === "openSidePanel") {
            chrome.sidePanel.open({
                windowId: sender.tab.windowId,
            });
        }
    });
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        if (request.action === "getData") {
            chrome.storage.sync.get(['key'], (result) => {
                sendResponse({ data: result.key });
            });
            return true;  // 表示 sendResponse 是异步的
        }
    });
    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
        if (message.action === "google_login") {
            chrome.identity.launchWebAuthFlow(
                {
                    url: 'https://accounts.google.com/o/oauth2/v2/auth?' +
                        'client_id=502322973058-umbm1amrqopdefhrac3cqcfr6uhu1rtp.apps.googleusercontent.com&' +
                        'response_type=token&' +
                        'redirect_uri=https://eomgoeagcnhiodfbghbojilbdlhlkllf.chromiumapp.org/&' +
                        'scope=email',
                    interactive: true
                },
                (redirectUrl) => {
                    if (chrome.runtime.lastError) {
                        sendResponse({ error: chrome.runtime.lastError.message });
                    } else {
                        const token = new URL(redirectUrl).hash.match(/access_token=([^&]*)/)[1];
                        sendResponse({ token });
                    }
                }
            );
            // 必须返回 true 以使异步响应生效
            return true;
        }
    });

    chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
        if (message.action === "updateOrigin" && message.domain) {
            const domain = message.domain;
            updateOrigin(domain);
            sendResponse({ data: "success" });
        } else {
            sendResponse({ error: "Missing domain parameter" });
        }
    });

}
