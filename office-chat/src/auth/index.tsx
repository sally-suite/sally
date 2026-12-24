function userSignedInOfficeJS() {
  // 从url获取参数key
  const key = new URLSearchParams(window.location.search).get("key");
  Office.context.ui.messageParent(JSON.stringify({
    key
  }));
}

function userSignedInOfficeVsto() {
    // 从url获取参数key
    const key = new URLSearchParams(window.location.search).get("key");
    window.opener.postMessage(JSON.stringify({
        key
    }), "*");
}
if(typeof window.Office !== "undefined") {
  Office.onReady(() => {
    userSignedInOfficeJS();
  });
} else {
  userSignedInOfficeVsto();
}
