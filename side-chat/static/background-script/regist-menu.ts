

export function registMenu() {
    chrome.contextMenus.onClicked.addListener((info, tab) => {
        // console.log(info)
        if (info.menuItemId === 'openPanel') {
            chrome.sidePanel.open({
                windowId: tab.windowId
            });
        } else if (info.menuItemId === "getSelectedText") {
            chrome.storage.local.set({ selectedText: info.selectionText });
            chrome.sidePanel.open({ windowId: tab.windowId });
        } else if (info.menuItemId === "getSelectedImage") {
            chrome.storage.local.set({ selectedImage: info.srcUrl });
            chrome.sidePanel.open({ windowId: tab.windowId });
            chrome.runtime.sendMessage({ type: 'image', src: info.srcUrl, alt: '' });

        } else {
            chrome.sidePanel.open({
                windowId: tab.windowId
            });
        }
    });
    chrome.runtime.onInstalled.addListener(function () {
        chrome.contextMenus.create({
            title: 'Sally',
            contexts: ['page'],
            id: 'openPanel'
        });

        chrome.contextMenus.create({
            title: 'Send to Sally',
            contexts: ['selection'],
            id: 'getSelectedText'
        });

        chrome.contextMenus.create({
            id: "getSelectedImage",
            title: "Send to Sally",
            contexts: ["image"]
        });

        // Create one test item for each context type.

        // const contexts = [
        //     'page',
        //     'selection',
        //     'link',
        //     'editable',
        //     'image',
        //     'video',
        //     'audio'
        // ];
        // for (let i = 0; i < contexts.length; i++) {
        //     const context = contexts[i];
        //     const title = "Test '" + context + "' menu item";
        //     chrome.contextMenus.create({
        //         title: title,
        //         contexts: [context],
        //         id: context
        //     });
        // }

        // // Create a parent item and two children.
        // const parent = chrome.contextMenus.create({
        //     title: 'Test parent item',
        //     id: 'parent'
        // });
        // chrome.contextMenus.create({
        //     title: 'Child 1',
        //     parentId: parent,
        //     id: 'child1'
        // });
        // chrome.contextMenus.create({
        //     title: 'Child 2',
        //     parentId: parent,
        //     id: 'child2'
        // });

        // // Create a radio item.
        // chrome.contextMenus.create({
        //     title: 'radio',
        //     type: 'radio',
        //     id: 'radio'
        // });

        // // Create a checkbox item.
        // chrome.contextMenus.create({
        //     title: 'checkbox',
        //     type: 'checkbox',
        //     id: 'checkbox'
        // });

        // // Intentionally create an invalid item, to show off error checking in the
        // // create callback.
        // chrome.contextMenus.create(
        //     { title: 'Oops', parentId: 999, id: 'errorItem' },
        //     function () {
        //         if (chrome.runtime.lastError) {
        //             console.log('Got expected error: ' + chrome.runtime.lastError.message);
        //         }
        //     }
        // );
    });
}