function userSignedIn() {
    // 从url获取参数key
    const key = new URLSearchParams(window.location.search).get("key");
    window.opener.postMessage(JSON.stringify({
        type: "userSignedIn",
        key
    }), "*");
}

userSignedIn();
