    function userSignedIn() {
      // 从url获取参数key
      const key = new URLSearchParams(window.location.search).get("key");
      Office.context.ui.messageParent(JSON.stringify({
        key
      }));
    }

    Office.onReady(() => {
      userSignedIn();
    });