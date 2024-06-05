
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
}
