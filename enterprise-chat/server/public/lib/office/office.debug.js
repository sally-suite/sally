var OSFPerformance;
(function (OSFPerformance) {
    OSFPerformance.officeExecuteStartDate = 0;
    OSFPerformance.officeExecuteStart = 0;
    OSFPerformance.officeExecuteEnd = 0;
    OSFPerformance.hostInitializationStart = 0;
    OSFPerformance.hostInitializationEnd = 0;
    OSFPerformance.totalJSHeapSize = 0;
    OSFPerformance.usedJSHeapSize = 0;
    OSFPerformance.jsHeapSizeLimit = 0;
    OSFPerformance.getAppContextStart = 0;
    OSFPerformance.getAppContextEnd = 0;
    OSFPerformance.createOMEnd = 0;
    OSFPerformance.officeOnReady = 0;
    OSFPerformance.hostSpecificFileName = "";
    function now() {
        if (performance && performance.now) {
            return performance.now();
        }
        else {
            return 0;
        }
    }
    OSFPerformance.now = now;
    function getTotalJSHeapSize() {
        if (typeof (performance) !== 'undefined' && performance.memory) {
            return performance.memory.totalJSHeapSize;
        }
        else {
            return 0;
        }
    }
    OSFPerformance.getTotalJSHeapSize = getTotalJSHeapSize;
    function getUsedJSHeapSize() {
        if (typeof (performance) !== 'undefined' && performance.memory) {
            return performance.memory.usedJSHeapSize;
        }
        else {
            return 0;
        }
    }
    OSFPerformance.getUsedJSHeapSize = getUsedJSHeapSize;
    function getJSHeapSizeLimit() {
        if (typeof (performance) !== 'undefined' && performance.memory) {
            return performance.memory.jsHeapSizeLimit;
        }
        else {
            return 0;
        }
    }
    OSFPerformance.getJSHeapSizeLimit = getJSHeapSizeLimit;
})(OSFPerformance || (OSFPerformance = {}));
;
OSFPerformance.officeExecuteStartDate = Date.now();
OSFPerformance.officeExecuteStart = OSFPerformance.now();



/* Office JavaScript API library */

/*
	Copyright (c) Microsoft Corporation.  All rights reserved.
*/


/*
    Your use of this file is governed by the license terms for the Microsoft Office JavaScript (Office.js) API library: https://github.com/OfficeDev/office-js/blob/release/LICENSE.md

    This file also contains the following Promise implementation (with a few small modifications):
        * @overview es6-promise - a tiny implementation of Promises/A+.
        * @copyright Copyright (c) 2014 Yehuda Katz, Tom Dale, Stefan Penner and contributors (Conversion to ES6 API by Jake Archibald)
        * @license   Licensed under MIT license
        *            See https://raw.githubusercontent.com/jakearchibald/es6-promise/master/LICENSE
        * @version   2.3.0
*/
var OSF = OSF || {};
OSF.HostSpecificFileVersionDefault = "16.00";
OSF.HostSpecificFileVersionMap = {
    "access": {
        "web": "16.00"
    },
    "agavito": {
        "winrt": "16.00"
    },
    "excel": {
        "android": "16.00",
        "ios": "16.00",
        "mac": "16.00",
        "web": "16.00",
        "win32": "16.01",
        "winrt": "16.00"
    },
    "onenote": {
        "android": "16.00",
        "ios": "16.00",
        "mac": "16.00",
        "web": "16.00",
        "win32": "16.00",
        "winrt": "16.00"
    },
    "outlook": {
        "android": "16.00",
        "ios": "16.00",
        "mac": "16.00",
        "web": "16.01",
        "win32": "16.02"
    },
    "powerpoint": {
        "ios": "16.00",
        "mac": "16.00",
        "web": "16.00",
        "win32": "16.01",
        "winrt": "16.00"
    },
    "project": {
        "win32": "16.00"
    },
    "sway": {
        "web": "16.00"
    },
    "word": {
        "ios": "16.00",
        "mac": "16.00",
        "web": "16.00",
        "win32": "16.01",
        "winrt": "16.00"
    },
    "visio": {
        "web": "16.00",
        "win32": "16.00"
    }
};
OSF.SupportedLocales = {
    "ar-sa": true,
    "bg-bg": true,
    "bn-in": true,
    "ca-es": true,
    "cs-cz": true,
    "da-dk": true,
    "de-de": true,
    "el-gr": true,
    "en-us": true,
    "es-es": true,
    "et-ee": true,
    "eu-es": true,
    "fa-ir": true,
    "fi-fi": true,
    "fr-fr": true,
    "gl-es": true,
    "he-il": true,
    "hi-in": true,
    "hr-hr": true,
    "hu-hu": true,
    "id-id": true,
    "it-it": true,
    "ja-jp": true,
    "kk-kz": true,
    "ko-kr": true,
    "lo-la": true,
    "lt-lt": true,
    "lv-lv": true,
    "ms-my": true,
    "nb-no": true,
    "nl-nl": true,
    "nn-no": true,
    "pl-pl": true,
    "pt-br": true,
    "pt-pt": true,
    "ro-ro": true,
    "ru-ru": true,
    "sk-sk": true,
    "sl-si": true,
    "sr-cyrl-cs": true,
    "sr-cyrl-rs": true,
    "sr-latn-cs": true,
    "sr-latn-rs": true,
    "sv-se": true,
    "th-th": true,
    "tr-tr": true,
    "uk-ua": true,
    "ur-pk": true,
    "vi-vn": true,
    "zh-cn": true,
    "zh-tw": true
};
OSF.AssociatedLocales = {
    ar: "ar-sa",
    bg: "bg-bg",
    bn: "bn-in",
    ca: "ca-es",
    cs: "cs-cz",
    da: "da-dk",
    de: "de-de",
    el: "el-gr",
    en: "en-us",
    es: "es-es",
    et: "et-ee",
    eu: "eu-es",
    fa: "fa-ir",
    fi: "fi-fi",
    fr: "fr-fr",
    gl: "gl-es",
    he: "he-il",
    hi: "hi-in",
    hr: "hr-hr",
    hu: "hu-hu",
    id: "id-id",
    it: "it-it",
    ja: "ja-jp",
    kk: "kk-kz",
    ko: "ko-kr",
    lo: "lo-la",
    lt: "lt-lt",
    lv: "lv-lv",
    ms: "ms-my",
    nb: "nb-no",
    nl: "nl-nl",
    nn: "nn-no",
    pl: "pl-pl",
    pt: "pt-br",
    ro: "ro-ro",
    ru: "ru-ru",
    sk: "sk-sk",
    sl: "sl-si",
    sr: "sr-cyrl-cs",
    sv: "sv-se",
    th: "th-th",
    tr: "tr-tr",
    uk: "uk-ua",
    ur: "ur-pk",
    vi: "vi-vn",
    zh: "zh-cn"
};
OSF.SupportedRTLLocales = {
    "ar-sa": true,
    "he-il": true,
    "fa-ir": true,
    "ur-pk": true
};
OSF.getSupportedLocale = function OSF$getSupportedLocale(locale, defaultLocale) {
    if (defaultLocale === void 0) { defaultLocale = "en-us"; }
    if (!locale) {
        return defaultLocale;
    }
    var supportedLocale;
    locale = locale.toLowerCase();
    if (locale in OSF.SupportedLocales) {
        supportedLocale = locale;
    }
    else {
        var localeParts = locale.split('-', 1);
        if (localeParts && localeParts.length > 0) {
            supportedLocale = OSF.AssociatedLocales[localeParts[0]];
        }
    }
    if (!supportedLocale) {
        supportedLocale = defaultLocale;
    }
    return supportedLocale;
};
OSF.isRTLLocale = function OSF$isRTLLocale(locale) {
    if (!locale) {
        return false;
    }
    return OSF.SupportedRTLLocales[locale.toLowerCase()] || false;
};
var ScriptLoading;
(function (ScriptLoading) {
    var ScriptInfo = (function () {
        function ScriptInfo(url, isReady, hasStarted, timer, pendingCallback) {
            this.url = url;
            this.isReady = isReady;
            this.hasStarted = hasStarted;
            this.timer = timer;
            this.hasError = false;
            this.pendingCallbacks = [];
            this.pendingCallbacks.push(pendingCallback);
        }
        return ScriptInfo;
    }());
    var ScriptTelemetry = (function () {
        function ScriptTelemetry(scriptId, startTime, msResponseTime) {
            this.scriptId = scriptId;
            this.startTime = startTime;
            this.msResponseTime = msResponseTime;
        }
        return ScriptTelemetry;
    }());
    var LoadScriptHelper = (function () {
        function LoadScriptHelper(constantNames) {
            if (constantNames === void 0) { constantNames = {
                OfficeJS: "office.js",
                OfficeDebugJS: "office.debug.js"
            }; }
            this.constantNames = constantNames;
            this.defaultScriptLoadingTimeout = 10000;
            this.loadedScriptByIds = {};
            this.scriptTelemetryBuffer = [];
            this.osfControlAppCorrelationId = "";
            this.basePath = null;
            this.getUseAssociatedActionsOnly = false;
            this.trustedTypesOptIn = undefined;
        }
        LoadScriptHelper.prototype.isScriptLoading = function (id) {
            return !!(this.loadedScriptByIds[id] && this.loadedScriptByIds[id].hasStarted);
        };
        LoadScriptHelper.prototype.getOfficeJsBasePathFromScript = function (script) {
            var officeScripts = [this.constantNames.OfficeJS, this.constantNames.OfficeDebugJS];
            var scriptSrc = script.src;
            if (!scriptSrc) {
                return "";
            }
            var scriptSrcLowerCase = scriptSrc.toLowerCase();
            var scriptBase = "";
            for (var i = 0; !scriptBase && i < officeScripts.length; i++) {
                var scriptNameToCheck = officeScripts[i];
                var indexOfJS = scriptSrcLowerCase.indexOf(scriptNameToCheck);
                if (indexOfJS >= 0 && indexOfJS === (scriptSrc.length - scriptNameToCheck.length) && (indexOfJS === 0 || scriptSrc.charAt(indexOfJS - 1) === '/' || scriptSrc.charAt(indexOfJS - 1) === '\\')) {
                    scriptBase = scriptSrc.substring(0, indexOfJS);
                }
                else if (indexOfJS >= 0
                    && indexOfJS < (scriptSrc.length - scriptNameToCheck.length)
                    && scriptSrc.charAt(indexOfJS + scriptNameToCheck.length) === '?'
                    && (indexOfJS === 0 || scriptSrc.charAt(indexOfJS - 1) === '/' || scriptSrc.charAt(indexOfJS - 1) === '\\')) {
                    scriptBase = scriptSrc.substring(0, indexOfJS);
                }
            }
            return scriptBase;
        };
        LoadScriptHelper.prototype.getOfficeJsScriptElement = function () {
            if (document.currentScript) {
                var currentScript = document.currentScript;
                var basePath = this.getOfficeJsBasePathFromScript(currentScript);
                if (basePath) {
                    return { script: currentScript, basePath: basePath };
                }
            }
            var scripts = document.getElementsByTagName("script");
            for (var i = 0; i < scripts.length; i++) {
                var basePath = this.getOfficeJsBasePathFromScript(scripts[i]);
                if (basePath) {
                    return { script: scripts[i], basePath: basePath };
                }
            }
            return null;
        };
        LoadScriptHelper.prototype.getOfficeJsBasePath = function () {
            if (!this.basePath) {
                var result = this.getOfficeJsScriptElement();
                if (!result) {
                    return "";
                }
                var script = result.script, basePath = result.basePath;
                this.basePath = basePath;
                try {
                    var associatedActionsOnlyAttr = script.getAttribute("data-use-associated-actions-only");
                    this.getUseAssociatedActionsOnly = associatedActionsOnlyAttr === "1";
                    var trustedTypesOptInAttr = script.getAttribute("data-enable-trusted-types");
                    this.trustedTypesOptIn = trustedTypesOptInAttr != null ? trustedTypesOptInAttr === "1" : undefined;
                }
                catch (ex) {
                }
            }
            return this.basePath;
        };
        LoadScriptHelper.prototype.getUseAssociatedActionsOnlyDefined = function () {
            this.getOfficeJsBasePath();
            return this.getUseAssociatedActionsOnly;
        };
        LoadScriptHelper.prototype.getTrustedTypesOptIn = function () {
            this.getOfficeJsBasePath();
            return this.trustedTypesOptIn;
        };
        LoadScriptHelper.prototype.loadScript = function (url, scriptId, callback, highPriority, timeoutInMs) {
            this.loadScriptInternal(url, scriptId, callback, highPriority, timeoutInMs);
        };
        LoadScriptHelper.prototype.loadScriptParallel = function (url, scriptId, timeoutInMs) {
            this.loadScriptInternal(url, scriptId, null, false, timeoutInMs);
        };
        LoadScriptHelper.prototype.waitForFunction = function (scriptLoadTest, callback, numberOfTries, delay) {
            var attemptsRemaining = numberOfTries;
            var timerId;
            var validateFunction = function () {
                attemptsRemaining--;
                if (scriptLoadTest()) {
                    callback(true);
                    return;
                }
                else if (attemptsRemaining > 0) {
                    timerId = window.setTimeout(validateFunction, delay);
                    attemptsRemaining--;
                }
                else {
                    window.clearTimeout(timerId);
                    callback(false);
                }
            };
            validateFunction();
        };
        LoadScriptHelper.prototype.waitForScripts = function (ids, callback) {
            var _this = this;
            if (this.invokeCallbackIfScriptsReady(ids, callback) == false) {
                for (var i = 0; i < ids.length; i++) {
                    var id = ids[i];
                    var loadedScriptEntry = this.loadedScriptByIds[id];
                    if (loadedScriptEntry) {
                        loadedScriptEntry.pendingCallbacks.push(function () {
                            _this.invokeCallbackIfScriptsReady(ids, callback);
                        });
                    }
                }
            }
        };
        LoadScriptHelper.prototype.logScriptLoading = function (scriptId, startTime, msResponseTime) {
            startTime = Math.floor(startTime);
            if (OSF.AppTelemetry && OSF.AppTelemetry.onScriptDone) {
                if (OSF.AppTelemetry.onScriptDone.length == 3) {
                    OSF.AppTelemetry.onScriptDone(scriptId, startTime, msResponseTime);
                }
                else {
                    OSF.AppTelemetry.onScriptDone(scriptId, startTime, msResponseTime, this.osfControlAppCorrelationId);
                }
            }
            else {
                var scriptTelemetry = new ScriptTelemetry(scriptId, startTime, msResponseTime);
                this.scriptTelemetryBuffer.push(scriptTelemetry);
            }
        };
        LoadScriptHelper.prototype.setAppCorrelationId = function (appCorrelationId) {
            this.osfControlAppCorrelationId = appCorrelationId;
        };
        LoadScriptHelper.prototype.invokeCallbackIfScriptsReady = function (ids, callback) {
            var hasError = false;
            for (var i = 0; i < ids.length; i++) {
                var id = ids[i];
                var loadedScriptEntry = this.loadedScriptByIds[id];
                if (!loadedScriptEntry) {
                    loadedScriptEntry = new ScriptInfo("", false, false, null, null);
                    this.loadedScriptByIds[id] = loadedScriptEntry;
                }
                if (loadedScriptEntry.isReady == false) {
                    return false;
                }
                else if (loadedScriptEntry.hasError) {
                    hasError = true;
                }
            }
            callback(!hasError);
            return true;
        };
        LoadScriptHelper.prototype.getScriptEntryByUrl = function (url) {
            for (var key in this.loadedScriptByIds) {
                var scriptEntry = this.loadedScriptByIds[key];
                if (this.loadedScriptByIds.hasOwnProperty(key) && scriptEntry.url === url) {
                    return scriptEntry;
                }
            }
            return null;
        };
        LoadScriptHelper.prototype.loadScriptInternal = function (url, scriptId, callback, highPriority, timeoutInMs) {
            if (url) {
                var self = this;
                var doc = window.document;
                var loadedScriptEntry = (scriptId && this.loadedScriptByIds[scriptId]) ? this.loadedScriptByIds[scriptId] : this.getScriptEntryByUrl(url);
                if (!loadedScriptEntry || loadedScriptEntry.hasError || loadedScriptEntry.url.toLowerCase() != url.toLowerCase()) {
                    var script = doc.createElement("script");
                    script.type = "text/javascript";
                    if (scriptId) {
                        script.id = scriptId;
                    }
                    if (!loadedScriptEntry) {
                        loadedScriptEntry = new ScriptInfo(url, false, false, null, null);
                        this.loadedScriptByIds[(scriptId ? scriptId : url)] = loadedScriptEntry;
                    }
                    else {
                        loadedScriptEntry.url = url;
                        loadedScriptEntry.hasError = false;
                        loadedScriptEntry.isReady = false;
                    }
                    if (callback) {
                        if (highPriority) {
                            loadedScriptEntry.pendingCallbacks.unshift(callback);
                        }
                        else {
                            loadedScriptEntry.pendingCallbacks.push(callback);
                        }
                    }
                    var timeFromPageInit = -1;
                    if (window.performance && window.performance.now) {
                        timeFromPageInit = window.performance.now();
                    }
                    var startTime = (new Date()).getTime();
                    var logTelemetry = function (succeeded) {
                        if (scriptId) {
                            var totalTime = (new Date()).getTime() - startTime;
                            if (!succeeded) {
                                totalTime = -totalTime;
                            }
                            self.logScriptLoading(scriptId, timeFromPageInit, totalTime);
                        }
                        self.flushTelemetryBuffer();
                    };
                    var onLoadCallback = function OSF_OUtil_loadScript$onLoadCallback() {
                        if (!OSF._OfficeAppFactory.getLoggingAllowed() && (typeof OSF.AppTelemetry !== 'undefined')) {
                            OSF.AppTelemetry.enableTelemetry = false;
                        }
                        logTelemetry(true);
                        loadedScriptEntry.isReady = true;
                        if (loadedScriptEntry.timer != null) {
                            clearTimeout(loadedScriptEntry.timer);
                            delete loadedScriptEntry.timer;
                        }
                        var pendingCallbackCount = loadedScriptEntry.pendingCallbacks.length;
                        for (var i = 0; i < pendingCallbackCount; i++) {
                            var currentCallback = loadedScriptEntry.pendingCallbacks.shift();
                            if (currentCallback) {
                                var result = currentCallback(true);
                                if (result === false) {
                                    break;
                                }
                            }
                        }
                    };
                    var onLoadError = function () {
                        logTelemetry(false);
                        loadedScriptEntry.hasError = true;
                        loadedScriptEntry.isReady = true;
                        if (loadedScriptEntry.timer != null) {
                            clearTimeout(loadedScriptEntry.timer);
                            delete loadedScriptEntry.timer;
                        }
                        var pendingCallbackCount = loadedScriptEntry.pendingCallbacks.length;
                        for (var i = 0; i < pendingCallbackCount; i++) {
                            var currentCallback = loadedScriptEntry.pendingCallbacks.shift();
                            if (currentCallback) {
                                var result = currentCallback(false);
                                if (result === false) {
                                    break;
                                }
                            }
                        }
                    };
                    if (script.readyState) {
                        script.onreadystatechange = function () {
                            if (script.readyState == "loaded" || script.readyState == "complete") {
                                script.onreadystatechange = null;
                                onLoadCallback();
                            }
                        };
                    }
                    else {
                        script.onload = onLoadCallback;
                    }
                    script.onerror = onLoadError;
                    timeoutInMs = timeoutInMs || this.defaultScriptLoadingTimeout;
                    loadedScriptEntry.timer = setTimeout(onLoadError, timeoutInMs);
                    loadedScriptEntry.hasStarted = true;
                    script.setAttribute("crossOrigin", "anonymous");
                    script.src = OSF.TrustedTypesPolicy ? OSF.TrustedTypesPolicy.createScriptURL(url) : url;
                    doc.getElementsByTagName("head")[0].appendChild(script);
                }
                else if (loadedScriptEntry.isReady) {
                    callback(true);
                }
                else {
                    if (highPriority) {
                        loadedScriptEntry.pendingCallbacks.unshift(callback);
                    }
                    else {
                        loadedScriptEntry.pendingCallbacks.push(callback);
                    }
                }
            }
        };
        LoadScriptHelper.prototype.flushTelemetryBuffer = function () {
            if (OSF.AppTelemetry && OSF.AppTelemetry.onScriptDone) {
                for (var i = 0; i < this.scriptTelemetryBuffer.length; i++) {
                    var scriptTelemetry = this.scriptTelemetryBuffer[i];
                    if (OSF.AppTelemetry.onScriptDone.length == 3) {
                        OSF.AppTelemetry.onScriptDone(scriptTelemetry.scriptId, scriptTelemetry.startTime, scriptTelemetry.msResponseTime);
                    }
                    else {
                        OSF.AppTelemetry.onScriptDone(scriptTelemetry.scriptId, scriptTelemetry.startTime, scriptTelemetry.msResponseTime, this.osfControlAppCorrelationId);
                    }
                }
                this.scriptTelemetryBuffer = [];
            }
        };
        return LoadScriptHelper;
    }());
    ScriptLoading.LoadScriptHelper = LoadScriptHelper;
})(ScriptLoading || (ScriptLoading = {}));
var OfficeExt;
(function (OfficeExt) {
    var HostName;
    (function (HostName) {
        var Host = (function () {
            function Host() {
                this.getDiagnostics = function _getDiagnostics(version) {
                    var diagnostics = {
                        host: this.getHost(),
                        version: (version || this.getDefaultVersion()),
                        platform: this.getPlatform()
                    };
                    return diagnostics;
                };
                this.platformRemappings = {
                    web: Microsoft.Office.WebExtension.PlatformType.OfficeOnline,
                    winrt: Microsoft.Office.WebExtension.PlatformType.Universal,
                    win32: Microsoft.Office.WebExtension.PlatformType.PC,
                    mac: Microsoft.Office.WebExtension.PlatformType.Mac,
                    ios: Microsoft.Office.WebExtension.PlatformType.iOS,
                    android: Microsoft.Office.WebExtension.PlatformType.Android
                };
                this.camelCaseMappings = {
                    powerpoint: Microsoft.Office.WebExtension.HostType.PowerPoint,
                    onenote: Microsoft.Office.WebExtension.HostType.OneNote
                };
                this.hostInfo = OSF._OfficeAppFactory.getHostInfo();
                this.getHost = this.getHost.bind(this);
                this.getPlatform = this.getPlatform.bind(this);
                this.getDiagnostics = this.getDiagnostics.bind(this);
            }
            Host.prototype.capitalizeFirstLetter = function (input) {
                if (input) {
                    return (input[0].toUpperCase() + input.slice(1).toLowerCase());
                }
                return input;
            };
            Host.getInstance = function () {
                if (Host.hostObj === undefined) {
                    Host.hostObj = new Host();
                }
                return Host.hostObj;
            };
            Host.prototype.getPlatform = function (appNumber) {
                if (this.hostInfo.hostPlatform) {
                    var hostPlatform = this.hostInfo.hostPlatform.toLowerCase();
                    if (this.platformRemappings[hostPlatform]) {
                        return this.platformRemappings[hostPlatform];
                    }
                }
                return null;
            };
            Host.prototype.getHost = function (appNumber) {
                if (this.hostInfo.hostType) {
                    var hostType = this.hostInfo.hostType.toLowerCase();
                    if (this.camelCaseMappings[hostType]) {
                        return this.camelCaseMappings[hostType];
                    }
                    hostType = this.capitalizeFirstLetter(this.hostInfo.hostType);
                    if (Microsoft.Office.WebExtension.HostType[hostType]) {
                        return Microsoft.Office.WebExtension.HostType[hostType];
                    }
                }
                return null;
            };
            Host.prototype.getDefaultVersion = function () {
                if (this.getHost()) {
                    return "16.0.0000.0000";
                }
                return null;
            };
            return Host;
        }());
        HostName.Host = Host;
    })(HostName = OfficeExt.HostName || (OfficeExt.HostName = {}));
})(OfficeExt || (OfficeExt = {}));
var Office;
(function (Office) {
    var _Internal;
    (function (_Internal) {
        var PromiseImpl;
        (function (PromiseImpl) {
            function Init() {
                return (function () {
                    "use strict";
                    function lib$es6$promise$utils$$objectOrFunction(x) {
                        return typeof x === 'function' || (typeof x === 'object' && x !== null);
                    }
                    function lib$es6$promise$utils$$isFunction(x) {
                        return typeof x === 'function';
                    }
                    function lib$es6$promise$utils$$isMaybeThenable(x) {
                        return typeof x === 'object' && x !== null;
                    }
                    var lib$es6$promise$utils$$_isArray;
                    if (!Array.isArray) {
                        lib$es6$promise$utils$$_isArray = function (x) {
                            return Object.prototype.toString.call(x) === '[object Array]';
                        };
                    }
                    else {
                        lib$es6$promise$utils$$_isArray = Array.isArray;
                    }
                    var lib$es6$promise$utils$$isArray = lib$es6$promise$utils$$_isArray;
                    var lib$es6$promise$asap$$len = 0;
                    var lib$es6$promise$asap$$toString = {}.toString;
                    var lib$es6$promise$asap$$vertxNext;
                    var lib$es6$promise$asap$$customSchedulerFn;
                    var lib$es6$promise$asap$$asap = function asap(callback, arg) {
                        lib$es6$promise$asap$$queue[lib$es6$promise$asap$$len] = callback;
                        lib$es6$promise$asap$$queue[lib$es6$promise$asap$$len + 1] = arg;
                        lib$es6$promise$asap$$len += 2;
                        if (lib$es6$promise$asap$$len === 2) {
                            if (lib$es6$promise$asap$$customSchedulerFn) {
                                lib$es6$promise$asap$$customSchedulerFn(lib$es6$promise$asap$$flush);
                            }
                            else {
                                lib$es6$promise$asap$$scheduleFlush();
                            }
                        }
                    };
                    function lib$es6$promise$asap$$setScheduler(scheduleFn) {
                        lib$es6$promise$asap$$customSchedulerFn = scheduleFn;
                    }
                    function lib$es6$promise$asap$$setAsap(asapFn) {
                        lib$es6$promise$asap$$asap = asapFn;
                    }
                    var lib$es6$promise$asap$$browserWindow = (typeof window !== 'undefined') ? window : undefined;
                    var lib$es6$promise$asap$$browserGlobal = lib$es6$promise$asap$$browserWindow || {};
                    var lib$es6$promise$asap$$BrowserMutationObserver = lib$es6$promise$asap$$browserGlobal.MutationObserver || lib$es6$promise$asap$$browserGlobal.WebKitMutationObserver;
                    var lib$es6$promise$asap$$isNode = typeof process !== 'undefined' && {}.toString.call(process) === '[object process]';
                    var lib$es6$promise$asap$$isWorker = typeof Uint8ClampedArray !== 'undefined' &&
                        typeof importScripts !== 'undefined' &&
                        typeof MessageChannel !== 'undefined';
                    function lib$es6$promise$asap$$useNextTick() {
                        var nextTick = process.nextTick;
                        var version = process.versions.node.match(/^(?:(\d+)\.)?(?:(\d+)\.)?(\*|\d+)$/);
                        if (Array.isArray(version) && version[1] === '0' && version[2] === '10') {
                            nextTick = setImmediate;
                        }
                        return function () {
                            nextTick(lib$es6$promise$asap$$flush);
                        };
                    }
                    function lib$es6$promise$asap$$useVertxTimer() {
                        return function () {
                            lib$es6$promise$asap$$vertxNext(lib$es6$promise$asap$$flush);
                        };
                    }
                    function lib$es6$promise$asap$$useMutationObserver() {
                        var iterations = 0;
                        var observer = new lib$es6$promise$asap$$BrowserMutationObserver(lib$es6$promise$asap$$flush);
                        var node = document.createTextNode('');
                        observer.observe(node, { characterData: true });
                        return function () {
                            node.data = (iterations = ++iterations % 2);
                        };
                    }
                    function lib$es6$promise$asap$$useMessageChannel() {
                        var channel = new MessageChannel();
                        channel.port1.onmessage = lib$es6$promise$asap$$flush;
                        return function () {
                            channel.port2.postMessage(0);
                        };
                    }
                    function lib$es6$promise$asap$$useSetTimeout() {
                        return function () {
                            setTimeout(lib$es6$promise$asap$$flush, 1);
                        };
                    }
                    var lib$es6$promise$asap$$queue = new Array(1000);
                    function lib$es6$promise$asap$$flush() {
                        for (var i = 0; i < lib$es6$promise$asap$$len; i += 2) {
                            var callback = lib$es6$promise$asap$$queue[i];
                            var arg = lib$es6$promise$asap$$queue[i + 1];
                            callback(arg);
                            lib$es6$promise$asap$$queue[i] = undefined;
                            lib$es6$promise$asap$$queue[i + 1] = undefined;
                        }
                        lib$es6$promise$asap$$len = 0;
                    }
                    var lib$es6$promise$asap$$scheduleFlush;
                    if (lib$es6$promise$asap$$isNode) {
                        lib$es6$promise$asap$$scheduleFlush = lib$es6$promise$asap$$useNextTick();
                    }
                    else if (lib$es6$promise$asap$$isWorker) {
                        lib$es6$promise$asap$$scheduleFlush = lib$es6$promise$asap$$useMessageChannel();
                    }
                    else {
                        lib$es6$promise$asap$$scheduleFlush = lib$es6$promise$asap$$useSetTimeout();
                    }
                    function lib$es6$promise$$internal$$noop() { }
                    var lib$es6$promise$$internal$$PENDING = void 0;
                    var lib$es6$promise$$internal$$FULFILLED = 1;
                    var lib$es6$promise$$internal$$REJECTED = 2;
                    var lib$es6$promise$$internal$$GET_THEN_ERROR = new lib$es6$promise$$internal$$ErrorObject();
                    function lib$es6$promise$$internal$$selfFullfillment() {
                        return new TypeError("You cannot resolve a promise with itself");
                    }
                    function lib$es6$promise$$internal$$cannotReturnOwn() {
                        return new TypeError('A promises callback cannot return that same promise.');
                    }
                    function lib$es6$promise$$internal$$getThen(promise) {
                        try {
                            return promise.then;
                        }
                        catch (error) {
                            lib$es6$promise$$internal$$GET_THEN_ERROR.error = error;
                            return lib$es6$promise$$internal$$GET_THEN_ERROR;
                        }
                    }
                    function lib$es6$promise$$internal$$tryThen(then, value, fulfillmentHandler, rejectionHandler) {
                        try {
                            then.call(value, fulfillmentHandler, rejectionHandler);
                        }
                        catch (e) {
                            return e;
                        }
                    }
                    function lib$es6$promise$$internal$$handleForeignThenable(promise, thenable, then) {
                        lib$es6$promise$asap$$asap(function (promise) {
                            var sealed = false;
                            var error = lib$es6$promise$$internal$$tryThen(then, thenable, function (value) {
                                if (sealed) {
                                    return;
                                }
                                sealed = true;
                                if (thenable !== value) {
                                    lib$es6$promise$$internal$$resolve(promise, value);
                                }
                                else {
                                    lib$es6$promise$$internal$$fulfill(promise, value);
                                }
                            }, function (reason) {
                                if (sealed) {
                                    return;
                                }
                                sealed = true;
                                lib$es6$promise$$internal$$reject(promise, reason);
                            }, 'Settle: ' + (promise._label || ' unknown promise'));
                            if (!sealed && error) {
                                sealed = true;
                                lib$es6$promise$$internal$$reject(promise, error);
                            }
                        }, promise);
                    }
                    function lib$es6$promise$$internal$$handleOwnThenable(promise, thenable) {
                        if (thenable._state === lib$es6$promise$$internal$$FULFILLED) {
                            lib$es6$promise$$internal$$fulfill(promise, thenable._result);
                        }
                        else if (thenable._state === lib$es6$promise$$internal$$REJECTED) {
                            lib$es6$promise$$internal$$reject(promise, thenable._result);
                        }
                        else {
                            lib$es6$promise$$internal$$subscribe(thenable, undefined, function (value) {
                                lib$es6$promise$$internal$$resolve(promise, value);
                            }, function (reason) {
                                lib$es6$promise$$internal$$reject(promise, reason);
                            });
                        }
                    }
                    function lib$es6$promise$$internal$$handleMaybeThenable(promise, maybeThenable) {
                        if (maybeThenable.constructor === promise.constructor) {
                            lib$es6$promise$$internal$$handleOwnThenable(promise, maybeThenable);
                        }
                        else {
                            var then = lib$es6$promise$$internal$$getThen(maybeThenable);
                            if (then === lib$es6$promise$$internal$$GET_THEN_ERROR) {
                                lib$es6$promise$$internal$$reject(promise, lib$es6$promise$$internal$$GET_THEN_ERROR.error);
                            }
                            else if (then === undefined) {
                                lib$es6$promise$$internal$$fulfill(promise, maybeThenable);
                            }
                            else if (lib$es6$promise$utils$$isFunction(then)) {
                                lib$es6$promise$$internal$$handleForeignThenable(promise, maybeThenable, then);
                            }
                            else {
                                lib$es6$promise$$internal$$fulfill(promise, maybeThenable);
                            }
                        }
                    }
                    function lib$es6$promise$$internal$$resolve(promise, value) {
                        if (promise === value) {
                            lib$es6$promise$$internal$$reject(promise, lib$es6$promise$$internal$$selfFullfillment());
                        }
                        else if (lib$es6$promise$utils$$objectOrFunction(value)) {
                            lib$es6$promise$$internal$$handleMaybeThenable(promise, value);
                        }
                        else {
                            lib$es6$promise$$internal$$fulfill(promise, value);
                        }
                    }
                    function lib$es6$promise$$internal$$publishRejection(promise) {
                        if (promise._onerror) {
                            promise._onerror(promise._result);
                        }
                        lib$es6$promise$$internal$$publish(promise);
                    }
                    function lib$es6$promise$$internal$$fulfill(promise, value) {
                        if (promise._state !== lib$es6$promise$$internal$$PENDING) {
                            return;
                        }
                        promise._result = value;
                        promise._state = lib$es6$promise$$internal$$FULFILLED;
                        if (promise._subscribers.length !== 0) {
                            lib$es6$promise$asap$$asap(lib$es6$promise$$internal$$publish, promise);
                        }
                    }
                    function lib$es6$promise$$internal$$reject(promise, reason) {
                        if (promise._state !== lib$es6$promise$$internal$$PENDING) {
                            return;
                        }
                        promise._state = lib$es6$promise$$internal$$REJECTED;
                        promise._result = reason;
                        lib$es6$promise$asap$$asap(lib$es6$promise$$internal$$publishRejection, promise);
                    }
                    function lib$es6$promise$$internal$$subscribe(parent, child, onFulfillment, onRejection) {
                        var subscribers = parent._subscribers;
                        var length = subscribers.length;
                        parent._onerror = null;
                        subscribers[length] = child;
                        subscribers[length + lib$es6$promise$$internal$$FULFILLED] = onFulfillment;
                        subscribers[length + lib$es6$promise$$internal$$REJECTED] = onRejection;
                        if (length === 0 && parent._state) {
                            lib$es6$promise$asap$$asap(lib$es6$promise$$internal$$publish, parent);
                        }
                    }
                    function lib$es6$promise$$internal$$publish(promise) {
                        var subscribers = promise._subscribers;
                        var settled = promise._state;
                        if (subscribers.length === 0) {
                            return;
                        }
                        var child, callback, detail = promise._result;
                        for (var i = 0; i < subscribers.length; i += 3) {
                            child = subscribers[i];
                            callback = subscribers[i + settled];
                            if (child) {
                                lib$es6$promise$$internal$$invokeCallback(settled, child, callback, detail);
                            }
                            else {
                                callback(detail);
                            }
                        }
                        promise._subscribers.length = 0;
                    }
                    function lib$es6$promise$$internal$$ErrorObject() {
                        this.error = null;
                    }
                    var lib$es6$promise$$internal$$TRY_CATCH_ERROR = new lib$es6$promise$$internal$$ErrorObject();
                    function lib$es6$promise$$internal$$tryCatch(callback, detail) {
                        try {
                            return callback(detail);
                        }
                        catch (e) {
                            lib$es6$promise$$internal$$TRY_CATCH_ERROR.error = e;
                            return lib$es6$promise$$internal$$TRY_CATCH_ERROR;
                        }
                    }
                    function lib$es6$promise$$internal$$invokeCallback(settled, promise, callback, detail) {
                        var hasCallback = lib$es6$promise$utils$$isFunction(callback), value, error, succeeded, failed;
                        if (hasCallback) {
                            value = lib$es6$promise$$internal$$tryCatch(callback, detail);
                            if (value === lib$es6$promise$$internal$$TRY_CATCH_ERROR) {
                                failed = true;
                                error = value.error;
                                value = null;
                            }
                            else {
                                succeeded = true;
                            }
                            if (promise === value) {
                                lib$es6$promise$$internal$$reject(promise, lib$es6$promise$$internal$$cannotReturnOwn());
                                return;
                            }
                        }
                        else {
                            value = detail;
                            succeeded = true;
                        }
                        if (promise._state !== lib$es6$promise$$internal$$PENDING) {
                        }
                        else if (hasCallback && succeeded) {
                            lib$es6$promise$$internal$$resolve(promise, value);
                        }
                        else if (failed) {
                            lib$es6$promise$$internal$$reject(promise, error);
                        }
                        else if (settled === lib$es6$promise$$internal$$FULFILLED) {
                            lib$es6$promise$$internal$$fulfill(promise, value);
                        }
                        else if (settled === lib$es6$promise$$internal$$REJECTED) {
                            lib$es6$promise$$internal$$reject(promise, value);
                        }
                    }
                    function lib$es6$promise$$internal$$initializePromise(promise, resolver) {
                        try {
                            resolver(function resolvePromise(value) {
                                lib$es6$promise$$internal$$resolve(promise, value);
                            }, function rejectPromise(reason) {
                                lib$es6$promise$$internal$$reject(promise, reason);
                            });
                        }
                        catch (e) {
                            lib$es6$promise$$internal$$reject(promise, e);
                        }
                    }
                    function lib$es6$promise$enumerator$$Enumerator(Constructor, input) {
                        var enumerator = this;
                        enumerator._instanceConstructor = Constructor;
                        enumerator.promise = new Constructor(lib$es6$promise$$internal$$noop);
                        if (enumerator._validateInput(input)) {
                            enumerator._input = input;
                            enumerator.length = input.length;
                            enumerator._remaining = input.length;
                            enumerator._init();
                            if (enumerator.length === 0) {
                                lib$es6$promise$$internal$$fulfill(enumerator.promise, enumerator._result);
                            }
                            else {
                                enumerator.length = enumerator.length || 0;
                                enumerator._enumerate();
                                if (enumerator._remaining === 0) {
                                    lib$es6$promise$$internal$$fulfill(enumerator.promise, enumerator._result);
                                }
                            }
                        }
                        else {
                            lib$es6$promise$$internal$$reject(enumerator.promise, enumerator._validationError());
                        }
                    }
                    lib$es6$promise$enumerator$$Enumerator.prototype._validateInput = function (input) {
                        return lib$es6$promise$utils$$isArray(input);
                    };
                    lib$es6$promise$enumerator$$Enumerator.prototype._validationError = function () {
                        return new Error('Array Methods must be provided an Array');
                    };
                    lib$es6$promise$enumerator$$Enumerator.prototype._init = function () {
                        this._result = new Array(this.length);
                    };
                    var lib$es6$promise$enumerator$$default = lib$es6$promise$enumerator$$Enumerator;
                    lib$es6$promise$enumerator$$Enumerator.prototype._enumerate = function () {
                        var enumerator = this;
                        var length = enumerator.length;
                        var promise = enumerator.promise;
                        var input = enumerator._input;
                        for (var i = 0; promise._state === lib$es6$promise$$internal$$PENDING && i < length; i++) {
                            enumerator._eachEntry(input[i], i);
                        }
                    };
                    lib$es6$promise$enumerator$$Enumerator.prototype._eachEntry = function (entry, i) {
                        var enumerator = this;
                        var c = enumerator._instanceConstructor;
                        if (lib$es6$promise$utils$$isMaybeThenable(entry)) {
                            if (entry.constructor === c && entry._state !== lib$es6$promise$$internal$$PENDING) {
                                entry._onerror = null;
                                enumerator._settledAt(entry._state, i, entry._result);
                            }
                            else {
                                enumerator._willSettleAt(c.resolve(entry), i);
                            }
                        }
                        else {
                            enumerator._remaining--;
                            enumerator._result[i] = entry;
                        }
                    };
                    lib$es6$promise$enumerator$$Enumerator.prototype._settledAt = function (state, i, value) {
                        var enumerator = this;
                        var promise = enumerator.promise;
                        if (promise._state === lib$es6$promise$$internal$$PENDING) {
                            enumerator._remaining--;
                            if (state === lib$es6$promise$$internal$$REJECTED) {
                                lib$es6$promise$$internal$$reject(promise, value);
                            }
                            else {
                                enumerator._result[i] = value;
                            }
                        }
                        if (enumerator._remaining === 0) {
                            lib$es6$promise$$internal$$fulfill(promise, enumerator._result);
                        }
                    };
                    lib$es6$promise$enumerator$$Enumerator.prototype._willSettleAt = function (promise, i) {
                        var enumerator = this;
                        lib$es6$promise$$internal$$subscribe(promise, undefined, function (value) {
                            enumerator._settledAt(lib$es6$promise$$internal$$FULFILLED, i, value);
                        }, function (reason) {
                            enumerator._settledAt(lib$es6$promise$$internal$$REJECTED, i, reason);
                        });
                    };
                    function lib$es6$promise$promise$all$$all(entries) {
                        return new lib$es6$promise$enumerator$$default(this, entries).promise;
                    }
                    var lib$es6$promise$promise$all$$default = lib$es6$promise$promise$all$$all;
                    function lib$es6$promise$promise$race$$race(entries) {
                        var Constructor = this;
                        var promise = new Constructor(lib$es6$promise$$internal$$noop);
                        if (!lib$es6$promise$utils$$isArray(entries)) {
                            lib$es6$promise$$internal$$reject(promise, new TypeError('You must pass an array to race.'));
                            return promise;
                        }
                        var length = entries.length;
                        function onFulfillment(value) {
                            lib$es6$promise$$internal$$resolve(promise, value);
                        }
                        function onRejection(reason) {
                            lib$es6$promise$$internal$$reject(promise, reason);
                        }
                        for (var i = 0; promise._state === lib$es6$promise$$internal$$PENDING && i < length; i++) {
                            lib$es6$promise$$internal$$subscribe(Constructor.resolve(entries[i]), undefined, onFulfillment, onRejection);
                        }
                        return promise;
                    }
                    var lib$es6$promise$promise$race$$default = lib$es6$promise$promise$race$$race;
                    function lib$es6$promise$promise$resolve$$resolve(object) {
                        var Constructor = this;
                        if (object && typeof object === 'object' && object.constructor === Constructor) {
                            return object;
                        }
                        var promise = new Constructor(lib$es6$promise$$internal$$noop);
                        lib$es6$promise$$internal$$resolve(promise, object);
                        return promise;
                    }
                    var lib$es6$promise$promise$resolve$$default = lib$es6$promise$promise$resolve$$resolve;
                    function lib$es6$promise$promise$reject$$reject(reason) {
                        var Constructor = this;
                        var promise = new Constructor(lib$es6$promise$$internal$$noop);
                        lib$es6$promise$$internal$$reject(promise, reason);
                        return promise;
                    }
                    var lib$es6$promise$promise$reject$$default = lib$es6$promise$promise$reject$$reject;
                    var lib$es6$promise$promise$$counter = 0;
                    function lib$es6$promise$promise$$needsResolver() {
                        throw new TypeError('You must pass a resolver function as the first argument to the promise constructor');
                    }
                    function lib$es6$promise$promise$$needsNew() {
                        throw new TypeError("Failed to construct 'Promise': Please use the 'new' operator, this object constructor cannot be called as a function.");
                    }
                    var lib$es6$promise$promise$$default = lib$es6$promise$promise$$Promise;
                    function lib$es6$promise$promise$$Promise(resolver) {
                        this._id = lib$es6$promise$promise$$counter++;
                        this._state = undefined;
                        this._result = undefined;
                        this._subscribers = [];
                        if (lib$es6$promise$$internal$$noop !== resolver) {
                            if (!lib$es6$promise$utils$$isFunction(resolver)) {
                                lib$es6$promise$promise$$needsResolver();
                            }
                            if (!(this instanceof lib$es6$promise$promise$$Promise)) {
                                lib$es6$promise$promise$$needsNew();
                            }
                            lib$es6$promise$$internal$$initializePromise(this, resolver);
                        }
                    }
                    lib$es6$promise$promise$$Promise.all = lib$es6$promise$promise$all$$default;
                    lib$es6$promise$promise$$Promise.race = lib$es6$promise$promise$race$$default;
                    lib$es6$promise$promise$$Promise.resolve = lib$es6$promise$promise$resolve$$default;
                    lib$es6$promise$promise$$Promise.reject = lib$es6$promise$promise$reject$$default;
                    lib$es6$promise$promise$$Promise._setScheduler = lib$es6$promise$asap$$setScheduler;
                    lib$es6$promise$promise$$Promise._setAsap = lib$es6$promise$asap$$setAsap;
                    lib$es6$promise$promise$$Promise._asap = lib$es6$promise$asap$$asap;
                    lib$es6$promise$promise$$Promise.prototype = {
                        constructor: lib$es6$promise$promise$$Promise,
                        then: function (onFulfillment, onRejection) {
                            var parent = this;
                            var state = parent._state;
                            if (state === lib$es6$promise$$internal$$FULFILLED && !onFulfillment || state === lib$es6$promise$$internal$$REJECTED && !onRejection) {
                                return this;
                            }
                            var child = new this.constructor(lib$es6$promise$$internal$$noop);
                            var result = parent._result;
                            if (state) {
                                var callback = arguments[state - 1];
                                lib$es6$promise$asap$$asap(function () {
                                    lib$es6$promise$$internal$$invokeCallback(state, child, callback, result);
                                });
                            }
                            else {
                                lib$es6$promise$$internal$$subscribe(parent, child, onFulfillment, onRejection);
                            }
                            return child;
                        },
                        'catch': function (onRejection) {
                            return this.then(null, onRejection);
                        }
                    };
                    return lib$es6$promise$promise$$default;
                }).call(this);
            }
            PromiseImpl.Init = Init;
        })(PromiseImpl = _Internal.PromiseImpl || (_Internal.PromiseImpl = {}));
    })(_Internal = Office._Internal || (Office._Internal = {}));
    (function (_Internal) {
        function isEdgeLessThan14() {
            var userAgent = window.navigator.userAgent;
            var versionIdx = userAgent.indexOf("Edge/");
            if (versionIdx >= 0) {
                userAgent = userAgent.substring(versionIdx + 5, userAgent.length);
                if (userAgent < "14.14393")
                    return true;
                else
                    return false;
            }
            return false;
        }
        function determinePromise() {
            if (typeof (window) === "undefined" && typeof (Promise) === "function") {
                return Promise;
            }
            if (typeof (window) !== "undefined" && window.Promise) {
                if (isEdgeLessThan14()) {
                    return _Internal.PromiseImpl.Init();
                }
                else {
                    return window.Promise;
                }
            }
            else {
                return _Internal.PromiseImpl.Init();
            }
        }
        _Internal.OfficePromise = determinePromise();
    })(_Internal = Office._Internal || (Office._Internal = {}));
    var OfficePromise = _Internal.OfficePromise;
    Office.Promise = OfficePromise;
})(Office || (Office = {}));
var SDX;
(function (SDX) {
    function getFields(instanceName, contract) {
        var dataFields = [];
        if (contract.id !== undefined) {
            dataFields.push(oteljs.makeStringDataField(instanceName + ".Id", contract.id));
        }
        if (contract.version !== undefined) {
            dataFields.push(oteljs.makeStringDataField(instanceName + ".Version", contract.version));
        }
        if (contract.instanceId !== undefined) {
            dataFields.push(oteljs.makeStringDataField(instanceName + ".InstanceId", contract.instanceId));
        }
        if (contract.name !== undefined) {
            dataFields.push(oteljs.makeStringDataField(instanceName + ".Name", contract.name));
        }
        if (contract.marketplaceType !== undefined) {
            dataFields.push(oteljs.makeStringDataField(instanceName + ".MarketplaceType", contract.marketplaceType));
        }
        if (contract.sessionId !== undefined) {
            dataFields.push(oteljs.makeStringDataField(instanceName + ".SessionId", contract.sessionId));
        }
        if (contract.browserToken !== undefined) {
            dataFields.push(oteljs.makeStringDataField(instanceName + ".BrowserToken", contract.browserToken));
        }
        if (contract.osfRuntimeVersion !== undefined) {
            dataFields.push(oteljs.makeStringDataField(instanceName + ".OsfRuntimeVersion", contract.osfRuntimeVersion));
        }
        if (contract.officeJsVersion !== undefined) {
            dataFields.push(oteljs.makeStringDataField(instanceName + ".OfficeJsVersion", contract.officeJsVersion));
        }
        if (contract.hostJsVersion !== undefined) {
            dataFields.push(oteljs.makeStringDataField(instanceName + ".HostJsVersion", contract.hostJsVersion));
        }
        if (contract.assetId !== undefined) {
            dataFields.push(oteljs.makeStringDataField(instanceName + ".AssetId", contract.assetId));
        }
        if (contract.providerName !== undefined) {
            dataFields.push(oteljs.makeStringDataField(instanceName + ".ProviderName", contract.providerName));
        }
        if (contract.type !== undefined) {
            dataFields.push(oteljs.makeStringDataField(instanceName + ".Type", contract.type));
        }
        if (contract.isSecureDefaultsEnabled !== undefined) {
            dataFields.push(oteljs.makeBooleanDataField(instanceName + ".IsSecureDefaultsEnabled", contract.isSecureDefaultsEnabled));
        }
        return dataFields;
    }
    SDX.getFields = getFields;
})(SDX || (SDX = {}));
var OTel;
(function (OTel) {
    var CDN_PATH_OTELJS_AGAVE = 'telemetry/oteljs_agave.js';
    var OTelLogger = (function () {
        function OTelLogger() {
        }
        OTelLogger.loaded = function () {
            return !(OTelLogger.logger === undefined || OTelLogger.sink === undefined);
        };
        OTelLogger.getOtelSinkCDNLocation = function () {
            return (OSF._OfficeAppFactory.getLoadScriptHelper().getOfficeJsBasePath() + CDN_PATH_OTELJS_AGAVE);
        };
        OTelLogger.getMapName = function (map, name) {
            if (name !== undefined && map.hasOwnProperty(name)) {
                return map[name];
            }
            return name;
        };
        OTelLogger.getHost = function () {
            var host = OSF._OfficeAppFactory.getHostInfo()["hostType"];
            var map = {
                "excel": "Excel",
                "onenote": "OneNote",
                "outlook": "Outlook",
                "powerpoint": "PowerPoint",
                "project": "Project",
                "visio": "Visio",
                "word": "Word"
            };
            var mappedName = OTelLogger.getMapName(map, host);
            return mappedName;
        };
        OTelLogger.getFlavor = function () {
            var flavor = OSF._OfficeAppFactory.getHostInfo()["hostPlatform"];
            var map = {
                "android": "Android",
                "ios": "iOS",
                "mac": "Mac",
                "universal": "Universal",
                "web": "Web",
                "win32": "Win32"
            };
            var mappedName = OTelLogger.getMapName(map, flavor);
            return mappedName;
        };
        OTelLogger.ensureValue = function (value, alternative) {
            if (!value) {
                return alternative;
            }
            return value;
        };
        OTelLogger.create = function (info) {
            var contract = {
                id: info.appId,
                marketplaceType: info.marketplaceType,
                assetId: info.assetId,
                officeJsVersion: info.officeJSVersion,
                hostJsVersion: info.hostJSVersion,
                browserToken: info.clientId,
                instanceId: info.appInstanceId,
                sessionId: info.sessionId,
                isSecureDefaultsEnabled: info.isSecureDefaultsEnabled
            };
            var fields = SDX.getFields("SDX", contract);
            var host = OTelLogger.getHost();
            var flavor = OTelLogger.getFlavor();
            var version = (flavor === "Web" && info.hostVersion.slice(0, 2) === "0.") ? "16.0.0.0" : info.hostVersion;
            var context = {
                'App.Name': host,
                'App.Platform': flavor,
                'App.Version': version,
                'Session.Id': OTelLogger.ensureValue(info.correlationId, "00000000-0000-0000-0000-000000000000")
            };
            var namespace = "Office.Extensibility.OfficeJs";
            var ariaTenantToken = 'db334b301e7b474db5e0f02f07c51a47-a1b5bc36-1bbe-482f-a64a-c2d9cb606706-7439';
            var nexusTenantToken = 1755;
            var logger = new oteljs.SimpleTelemetryLogger(undefined, fields);
            logger.setTenantToken(namespace, ariaTenantToken, nexusTenantToken);
            if (oteljs.AgaveSink) {
                OTelLogger.sink = oteljs.AgaveSink.createInstance(context);
            }
            if (OTelLogger.sink === undefined) {
                OTelLogger.attachLegacyAgaveSink(context);
            }
            else {
                logger.addSink(OTelLogger.sink);
            }
            return logger;
        };
        OTelLogger.attachLegacyAgaveSink = function (context) {
            var afterLoadOtelSink = function () {
                if (typeof oteljs_agave !== "undefined") {
                    OTelLogger.sink = oteljs_agave.AgaveSink.createInstance(context);
                }
                if (OTelLogger.sink === undefined || OTelLogger.logger === undefined) {
                    OTelLogger.Enabled = false;
                    OTelLogger.promises = [];
                    OTelLogger.logger = undefined;
                    OTelLogger.sink = undefined;
                    return;
                }
                OTelLogger.logger.addSink(OTelLogger.sink);
                OTelLogger.promises.forEach(function (resolve) {
                    resolve();
                });
            };
            var timeoutAfterFiveSeconds = 5000;
            OSF.OUtil.loadScript(OTelLogger.getOtelSinkCDNLocation(), afterLoadOtelSink, timeoutAfterFiveSeconds, OSF.TrustedTypesPolicy);
        };
        OTelLogger.initialize = function (info) {
            if (!OTelLogger.Enabled) {
                OTelLogger.promises = [];
                return;
            }
            var afterOnReady = function () {
                if ((typeof oteljs === "undefined")) {
                    return;
                }
                if (!OTelLogger.loaded()) {
                    OTelLogger.logger = OTelLogger.create(info);
                }
                if (OTelLogger.loaded()) {
                    OTelLogger.promises.forEach(function (resolve) {
                        resolve();
                    });
                }
            };
            Microsoft.Office.WebExtension.onReadyInternal().then(function () { return afterOnReady(); });
        };
        OTelLogger.sendTelemetryEvent = function (telemetryEvent) {
            OTelLogger.onTelemetryLoaded(function () {
                try {
                    OTelLogger.logger.sendTelemetryEvent(telemetryEvent);
                }
                catch (e) {
                }
            });
        };
        OTelLogger.sendCustomerContent = function (customerContentEvent) {
            OTelLogger.onTelemetryLoaded(function () {
                try {
                    OTelLogger.logger.sendCustomerContent(customerContentEvent);
                }
                catch (e) {
                }
            });
        };
        OTelLogger.onTelemetryLoaded = function (resolve) {
            if (!OTelLogger.Enabled) {
                return;
            }
            if (OTelLogger.loaded()) {
                resolve();
            }
            else {
                OTelLogger.promises.push(resolve);
            }
        };
        OTelLogger.promises = [];
        OTelLogger.Enabled = true;
        return OTelLogger;
    }());
    OTel.OTelLogger = OTelLogger;
})(OTel || (OTel = {}));
(function (OfficeExt) {
    var Association = (function () {
        function Association() {
            this.m_mappings = {};
            this.m_onchangeHandlers = [];
        }
        Association.prototype.associate = function (arg1, arg2) {
            function consoleWarn(message) {
                if (typeof console !== 'undefined' && console.warn) {
                    console.warn(message);
                }
            }
            if (arguments.length == 1 && typeof arguments[0] === 'object' && arguments[0]) {
                var mappings = arguments[0];
                for (var key in mappings) {
                    this.associate(key, mappings[key]);
                }
            }
            else if (arguments.length == 2) {
                var name_1 = arguments[0];
                var func = arguments[1];
                if (typeof name_1 !== 'string') {
                    consoleWarn('[InvalidArg] Function=associate');
                    return;
                }
                if (typeof func !== 'function') {
                    consoleWarn('[InvalidArg] Function=associate');
                    return;
                }
                var nameUpperCase = name_1.toUpperCase();
                if (this.m_mappings[nameUpperCase]) {
                    consoleWarn('[DuplicatedName] Function=' + name_1);
                }
                this.m_mappings[nameUpperCase] = func;
                for (var i = 0; i < this.m_onchangeHandlers.length; i++) {
                    this.m_onchangeHandlers[i]();
                }
            }
            else {
                consoleWarn('[InvalidArg] Function=associate');
            }
        };
        Association.prototype.onchange = function (handler) {
            if (handler) {
                this.m_onchangeHandlers.push(handler);
            }
        };
        Object.defineProperty(Association.prototype, "mappings", {
            get: function () {
                return this.m_mappings;
            },
            enumerable: true,
            configurable: true
        });
        return Association;
    }());
    OfficeExt.Association = Association;
})(OfficeExt || (OfficeExt = {}));
var CustomFunctionMappings = window.CustomFunctionMappings || {};
var CustomFunctions;
(function (CustomFunctions) {
    function delayInitialization() {
        CustomFunctionMappings['__delay__'] = true;
    }
    CustomFunctions.delayInitialization = delayInitialization;
    ;
    CustomFunctions._association = new OfficeExt.Association();
    function associate() {
        CustomFunctions._association.associate.apply(CustomFunctions._association, arguments);
        delete CustomFunctionMappings['__delay__'];
    }
    CustomFunctions.associate = associate;
    ;
})(CustomFunctions || (CustomFunctions = {}));
(function (Office) {
    var actions;
    (function (actions) {
        actions._association = new OfficeExt.Association();
        function associate() {
            if (OTel && OTel.OTelLogger) {
                OTel.OTelLogger.onTelemetryLoaded(function () {
                    Microsoft.Office.WebExtension.sendTelemetryEvent({
                        eventName: "Office.Extensibility.OfficeJs.ApiCall",
                        dataFields: [
                            oteljs.makeStringDataField("Api", "Office.actions.associate")
                        ],
                        eventFlags: {
                            dataCategories: 2,
                            diagnosticLevel: 110
                        }
                    });
                });
            }
            actions._association.associate.apply(actions._association, arguments);
        }
        actions.associate = associate;
        ;
    })(actions = Office.actions || (Office.actions = {}));
})(Office || (Office = {}));
var OSFTrustedTypes;
(function (OSFTrustedTypes) {
    function addAllowedScriptUrl() {
    }
    OSFTrustedTypes.addAllowedScriptUrl = addAllowedScriptUrl;
    ;
    function isEnabled() {
        return !!OSF.TrustedTypesPolicy;
    }
    OSFTrustedTypes.isEnabled = isEnabled;
    function initialize() {
        if (!(window.trustedTypes && window.trustedTypes.createPolicy)) {
            return;
        }
        var currentScript = document.currentScript;
        var officeJsSrc = currentScript.src;
        var baseOrigin = new URL(officeJsSrc).origin.toLowerCase();
        if (!baseOrigin) {
            return;
        }
        var policy = window.trustedTypes.createPolicy('officejs', {
            createScriptURL: function (url) {
                var lowercaseUrl = url.toLowerCase();
                var urlOrigin = new URL(lowercaseUrl).origin;
                if (baseOrigin && baseOrigin === urlOrigin) {
                    return url;
                }
                var extraAllowedScriptUrl = [
                    "https://alcdn.msauth.net/browser-1p/2.28.1/js/msal-browser-1p.min.js"
                ];
                for (var _i = 0, extraAllowedScriptUrl_1 = extraAllowedScriptUrl; _i < extraAllowedScriptUrl_1.length; _i++) {
                    var scriptUrl = extraAllowedScriptUrl_1[_i];
                    if (lowercaseUrl === scriptUrl) {
                        return url;
                    }
                }
                throw new Error('Untrusted script URL');
            }
        });
        OSF.TrustedTypesPolicy = policy;
    }
    OSFTrustedTypes.initialize = initialize;
})(OSFTrustedTypes || (OSFTrustedTypes = {}));
OSF.TrustedTypes = OSFTrustedTypes;
var g_isExpEnabled = g_isExpEnabled || false;
var g_isOfflineLibrary = g_isOfflineLibrary || false;
(function () {
    var previousConstantNames = OSF.ConstantNames || {};
    OSF.ConstantNames = {
        FileVersion: "16.0.20431.15130",
        OfficeJS: "office.js",
        OfficeDebugJS: "office.debug.js",
        DefaultLocale: "en-us",
        LocaleStringLoadingTimeout: 5000,
        MicrosoftAjaxId: "MSAJAX",
        OfficeStringsId: "OFFICESTRINGS",
        OfficeJsId: "OFFICEJS",
        HostFileId: "HOST",
        O15MappingId: "O15Mapping",
        OfficeStringJS: "office_strings.debug.js",
        O15InitHelper: "o15apptofilemappingtable.debug.js",
        SupportedLocales: OSF.SupportedLocales,
        AssociatedLocales: OSF.AssociatedLocales,
        ExperimentScriptSuffix: "experiment"
    };
    for (var key in previousConstantNames) {
        OSF.ConstantNames[key] = previousConstantNames[key];
    }
})();
OSF.InitializationHelper = function OSF_InitializationHelper(hostInfo, webAppState, context, settings, hostFacade) {
    this._hostInfo = hostInfo;
    this._webAppState = webAppState;
    this._context = context;
    this._settings = settings;
    this._hostFacade = hostFacade;
};
OSF.InitializationHelper.prototype.saveAndSetDialogInfo = function OSF_InitializationHelper$saveAndSetDialogInfo(hostInfoValue) {
};
OSF.InitializationHelper.prototype.getAppContext = function OSF_InitializationHelper$getAppContext(wnd, gotAppContext) {
};
OSF.InitializationHelper.prototype.setAgaveHostCommunication = function OSF_InitializationHelper$setAgaveHostCommunication() {
};
OSF.InitializationHelper.prototype.prepareRightBeforeWebExtensionInitialize = function OSF_InitializationHelper$prepareRightBeforeWebExtensionInitialize(appContext) {
};
OSF.InitializationHelper.prototype.loadAppSpecificScriptAndCreateOM = function OSF_InitializationHelper$loadAppSpecificScriptAndCreateOM(appContext, appReady, basePath) {
};
OSF.InitializationHelper.prototype.prepareRightAfterWebExtensionInitialize = function OSF_InitializationHelper$prepareRightAfterWebExtensionInitialize() {
};
OSF.HostInfoFlags = {
    SharedApp: 1,
    CustomFunction: 2,
    ProtectedDocDisable: 4,
    ExperimentJsEnabled: 8,
    PublicAddin: 0x10,
    IsMos: 0x40,
    IsMonarch: 0x80,
    CustomFunctionsInitAfterCFRuntimeReady: 0x100
};
OSF._OfficeAppFactory = (function OSF__OfficeAppFactory() {
    var _secureDefaultsEnabled = typeof isOsfSecurityDefaultsEnabled !== 'undefined' && isOsfSecurityDefaultsEnabled;
    var _setNamespace = function OSF_OUtil$_setNamespace(name, parent) {
        if (parent && name && !parent[name]) {
            parent[name] = {};
        }
    };
    _setNamespace("Office", window);
    _setNamespace("Microsoft", window);
    _setNamespace("Office", Microsoft);
    _setNamespace("WebExtension", Microsoft.Office);
    if (typeof (window.Office) === 'object') {
        for (var p in window.Office) {
            if (window.Office.hasOwnProperty(p)) {
                Microsoft.Office.WebExtension[p] = window.Office[p];
            }
        }
    }
    window.Office = Microsoft.Office.WebExtension;
    var initialDisplayModeMappings = {
        0: "Unknown",
        1: "Hidden",
        2: "Taskpane",
        3: "Dialog"
    };
    Microsoft.Office.WebExtension.PlatformType = {
        PC: "PC",
        OfficeOnline: "OfficeOnline",
        Mac: "Mac",
        iOS: "iOS",
        Android: "Android",
        Universal: "Universal"
    };
    Microsoft.Office.WebExtension.HostType = {
        Word: "Word",
        Excel: "Excel",
        PowerPoint: "PowerPoint",
        Outlook: "Outlook",
        OneNote: "OneNote",
        Project: "Project",
        Access: "Access",
        Visio: "Visio"
    };
    var _context = {};
    var _settings = {};
    var _hostFacade = {};
    var _WebAppState = { id: null, webAppUrl: null, conversationID: null, clientEndPoint: null, wnd: window.parent, focused: false };
    var _hostInfo = { isO15: true, isRichClient: true, hostType: "", hostPlatform: "", hostSpecificFileVersion: "", hostLocale: "", osfControlAppCorrelationId: "", isDialog: false, disableLogging: false, flags: 0 };
    var _isLoggingAllowed = true;
    var _initializationHelper = {};
    var _appInstanceId = null;
    var _isOfficeJsLoaded = false;
    var _officeOnReadyInternalCallbacks = [];
    var _officeOnReadyExternalResolves = [];
    var _officeOnReadyExternalRejects = [];
    var _onReadyAllowsRejection = false;
    var _onReadyRejected = false;
    var _onReadyRejectionError = null;
    var _isOfficeOnReadyCalled = false;
    var _checkDeveloperReadyFunction = function () { return Microsoft.Office.WebExtension.initialize != undefined || _isOfficeOnReadyCalled; };
    var _officeOnReadyHostAndPlatformInfo = { host: null, platform: null, addin: null };
    var _heldLocks = {};
    var _onReadyLockTimeStore = {};
    if (!window.__initializeNestedAppAuth) {
        window.__initializeNestedAppAuth = function () {
            if (_checkDeveloperReadyFunction()) {
                return Microsoft.Office.WebExtension.onReadyInternal().then(function () { return void 0; });
            }
            console.warn('Your add-in should call "Office.onReady()" or set "Office.initialize" before using Nested App Auth.');
            return Office.Promise.resolve();
        };
    }
    var _loadScriptHelper = new ScriptLoading.LoadScriptHelper({
        OfficeJS: OSF.ConstantNames.OfficeJS,
        OfficeDebugJS: OSF.ConstantNames.OfficeDebugJS
    });
    try {
        var trustedTypesOptIn = _loadScriptHelper.getTrustedTypesOptIn();
        var trustedTypesEnabled = trustedTypesOptIn != null ? trustedTypesOptIn : _secureDefaultsEnabled;
        if (trustedTypesEnabled) {
            self.osfLoadMsAjax = false;
            OSFTrustedTypes.initialize();
        }
    }
    catch (ex) {
    }
    if (window.performance && window.performance.now) {
        _loadScriptHelper.logScriptLoading(OSF.ConstantNames.OfficeJsId, -1, window.performance.now());
    }
    var _windowLocationHash = window.location.hash;
    var _windowLocationSearch = window.location.search;
    var _windowName = window.name;
    var dispatchInternalCallbacks = function () {
        sendOnReadyCallbackInvocationTelemetry("InvokeInternalCallbacks", _officeOnReadyInternalCallbacks.length > 1);
        while (_officeOnReadyInternalCallbacks.length > 0) {
            _officeOnReadyInternalCallbacks.shift()(_officeOnReadyHostAndPlatformInfo);
        }
    };
    var dispatchExternalResolves = function () {
        sendOnReadyCallbackInvocationTelemetry("InvokeExternalCallbacks", _officeOnReadyExternalResolves.length > 1);
        if (typeof OSFPerformance !== "undefined") {
            OSFPerformance.officeOnReady = OSFPerformance.now();
        }
        while (_officeOnReadyExternalResolves.length > 0) {
            _officeOnReadyExternalResolves.shift()(_officeOnReadyHostAndPlatformInfo);
        }
        _officeOnReadyExternalRejects = [];
    };
    var dispatchExternalRejectsIfAllowed = function (error) {
        if (!_onReadyAllowsRejection) {
            return;
        }
        while (_officeOnReadyExternalRejects.length > 0) {
            _officeOnReadyExternalRejects.shift()(error);
        }
        _officeOnReadyExternalResolves = [];
    };
    var rejectOfficeOnReadyForExternal = function (error) {
        if (_onReadyRejected) {
            return;
        }
        _onReadyRejected = true;
        _onReadyRejectionError = error;
        dispatchExternalRejectsIfAllowed(error);
    };
    var setOfficeJsAsLoadedAndDispatchPendingOnReadyCallbacks = function (_a) {
        var host = _a.host, platform = _a.platform, addin = _a.addin;
        _isOfficeJsLoaded = true;
        var hostAndPlatformInfo = { host: host, platform: platform, addin: addin };
        if ((_hostInfo.flags & OSF.HostInfoFlags.CustomFunctionsInitAfterCFRuntimeReady) !== 0 && (_hostInfo.flags & OSF.HostInfoFlags.CustomFunction) !== 0 && !_hostInfo.isDialog) {
            acquireOnReadyLock(_OnReadyLockId.CustomFunctionsRuntimeReady);
        }
        _officeOnReadyHostAndPlatformInfo = hostAndPlatformInfo;
        dispatchInternalCallbacks();
        if (Object.keys(_heldLocks).length > 0) {
            return;
        }
        dispatchExternalResolves();
    };
    Microsoft.Office.WebExtension.FeatureGates = {};
    var _OnReadyLockId = {
        CustomFunctionsRuntimeReady: "CustomFunctionsRuntimeReady"
    };
    Microsoft.Office.WebExtension.sendTelemetryEvent = function Microsoft_Office_WebExtension_sendTelemetryEvent(telemetryEvent) {
        OTel.OTelLogger.sendTelemetryEvent(telemetryEvent);
    };
    Microsoft.Office.WebExtension.telemetrySink = OTel.OTelLogger;
    Microsoft.Office.WebExtension.onReadyInternal = function Microsoft_Office_WebExtension_onReadyInternal(callback) {
        return _onReadyInternalWithLockAwareness(callback, false);
    };
    var _onReadyInternalWithLockAwareness = function _onReadyInternalWithLockAwareness(callback, isExternal) {
        var canResolveImmediately = _isOfficeJsLoaded && (!isExternal || Object.keys(_heldLocks).length === 0);
        var shouldRejectImmediately = _onReadyAllowsRejection && isExternal && _onReadyRejected;
        if (shouldRejectImmediately) {
            return Office.Promise.reject(_onReadyRejectionError);
        }
        if (canResolveImmediately) {
            if (callback) {
                sendOnReadyCallbackInvocationTelemetry(isExternal ? "InvokeExternalCallbacks" : "InvokeInternalCallbacks", false);
                var result = callback(_officeOnReadyHostAndPlatformInfo);
                if (result && result.then && typeof result.then === "function") {
                    return result.then(function () { return Office.Promise.resolve(_officeOnReadyHostAndPlatformInfo); });
                }
            }
            return Office.Promise.resolve(_officeOnReadyHostAndPlatformInfo);
        }
        if (callback) {
            return new Office.Promise(function (resolve, reject) {
                var wrappedCallback = function (receivedHostAndPlatform) {
                    var result = callback(receivedHostAndPlatform);
                    if (result && result.then && typeof result.then === "function") {
                        return result.then(function () { return resolve(receivedHostAndPlatform); });
                    }
                    resolve(receivedHostAndPlatform);
                };
                if (isExternal) {
                    _officeOnReadyExternalResolves.push(wrappedCallback);
                    _officeOnReadyExternalRejects.push(reject);
                }
                else {
                    _officeOnReadyInternalCallbacks.push(wrappedCallback);
                }
            });
        }
        return new Office.Promise(function (resolve, reject) {
            if (isExternal) {
                _officeOnReadyExternalResolves.push(resolve);
                _officeOnReadyExternalRejects.push(reject);
            }
            else {
                _officeOnReadyInternalCallbacks.push(function () { return resolve(_officeOnReadyHostAndPlatformInfo); });
            }
        });
    };
    Microsoft.Office.WebExtension.onReady = function Microsoft_Office_WebExtension_onReady(callback) {
        _isOfficeOnReadyCalled = true;
        return _onReadyInternalWithLockAwareness(callback, true);
    };
    function isOTelAvailable() {
        try {
            if (typeof OTel !== "undefined" && OTel && OTel.OTelLogger && typeof oteljs !== "undefined") {
                return true;
            }
        }
        catch (e) { }
        return false;
    }
    function sendOnReadyLockTelemetry(granularEventName, lockId, durationMs) {
        if (!isOTelAvailable()) {
            return;
        }
        try {
            OTel.OTelLogger.onTelemetryLoaded(function () {
                var dataFields = [
                    oteljs.makeStringDataField("GranularEventName", granularEventName),
                    oteljs.makeStringDataField("LockId", lockId),
                    oteljs.makeStringDataField("CodeSource", "osfweb-Office.ts")
                ];
                if (durationMs !== undefined) {
                    dataFields.push(oteljs.makeDoubleDataField("DurationMs", durationMs));
                }
                OTel.OTelLogger.sendTelemetryEvent({
                    eventName: "Office.Extensibility.OfficeJs.OnReadyLock",
                    dataFields: dataFields,
                    eventFlags: {
                        dataCategories: oteljs.DataCategories.ProductServiceUsage,
                        diagnosticLevel: oteljs.DiagnosticLevel.NecessaryServiceDataEvent
                    }
                });
            });
        }
        catch (e) { }
    }
    function sendOnReadyCallbackInvocationTelemetry(granularEventName, isBulkProcessing) {
        if (!isOTelAvailable()) {
            return;
        }
        try {
            OTel.OTelLogger.onTelemetryLoaded(function () {
                OTel.OTelLogger.sendTelemetryEvent({
                    eventName: "Office.Extensibility.OfficeJs.OnReadyCallbackInvocation",
                    dataFields: [
                        oteljs.makeStringDataField("GranularEventName", granularEventName),
                        oteljs.makeBooleanDataField("IsBulkProcessing", isBulkProcessing)
                    ],
                    eventFlags: {
                        dataCategories: oteljs.DataCategories.ProductServiceUsage,
                        diagnosticLevel: oteljs.DiagnosticLevel.NecessaryServiceDataEvent
                    }
                });
            });
        }
        catch (e) { }
    }
    Microsoft.Office.WebExtension.onReadyOptions = {
        setRejectionEnabled: function Microsoft_Office_WebExtension_onReadyOptions_setRejectionEnabled() {
            _onReadyAllowsRejection = true;
        }
    };
    var acquireOnReadyLock = function acquireOnReadyLock(lockId) {
        var isValidLockId = Object.keys(_OnReadyLockId).some(function (key) { return _OnReadyLockId[key] === lockId; });
        if (!isValidLockId) {
            throw new Error("invalid lockId passed");
        }
        _heldLocks[lockId] = true;
        if (typeof OSFPerformance !== "undefined") {
            var acquireTime = OSFPerformance.now();
            if (acquireTime > 0) {
                _onReadyLockTimeStore[lockId] = acquireTime;
            }
        }
        sendOnReadyLockTelemetry("AcquireOnReadyLock", lockId);
        return lockId;
    };
    var releaseOnReadyLock = function releaseOnReadyLock(lockId) {
        if (_heldLocks[lockId]) {
            delete _heldLocks[lockId];
            var startTime = _onReadyLockTimeStore[lockId];
            delete _onReadyLockTimeStore[lockId];
            if (typeof OSFPerformance !== "undefined") {
                var endTime = OSFPerformance.now();
                var durationMs = startTime && endTime ? endTime - startTime : undefined;
                sendOnReadyLockTelemetry("ReleaseOnReadyLock", lockId, durationMs);
            }
            else {
                sendOnReadyLockTelemetry("ReleaseOnReadyLock", lockId, undefined);
            }
            if (Object.keys(_heldLocks).length === 0 && _isOfficeJsLoaded) {
                dispatchExternalResolves();
            }
        }
    };
    var getQueryStringValue = function OSF__OfficeAppFactory$getQueryStringValue(paramName) {
        var hostInfoValue;
        var searchString = window.location.search;
        if (searchString) {
            var hostInfoParts = searchString.split(paramName + "=");
            if (hostInfoParts.length > 1) {
                var hostInfoValueRestString = hostInfoParts[1];
                var separatorRegex = new RegExp("[&#]", "g");
                var hostInfoValueParts = hostInfoValueRestString.split(separatorRegex);
                if (hostInfoValueParts.length > 0) {
                    hostInfoValue = hostInfoValueParts[0];
                }
            }
        }
        return hostInfoValue;
    };
    var compareVersions = function _compareVersions(version1, version2) {
        var splitVersion1 = version1.split(".");
        var splitVersion2 = version2.split(".");
        var iter;
        for (iter in splitVersion1) {
            if (parseInt(splitVersion1[iter]) < parseInt(splitVersion2[iter])) {
                return false;
            }
            else if (parseInt(splitVersion1[iter]) > parseInt(splitVersion2[iter])) {
                return true;
            }
        }
        return false;
    };
    var shouldLoadOldOutlookMacJs = function _shouldLoadOldOutlookMacJs() {
        try {
            var versionToUseNewJS = "15.30.1128.0";
            var currentHostVersion = window.external.GetContext().GetHostFullVersion();
        }
        catch (ex) {
            return false;
        }
        return !!compareVersions(versionToUseNewJS, currentHostVersion);
    };
    var _retrieveLoggingAllowed = function OSF__OfficeAppFactory$_retrieveLoggingAllowed() {
        _isLoggingAllowed = true;
        try {
            if (_hostInfo.disableLogging) {
                _isLoggingAllowed = false;
                return;
            }
            window.external = window.external || {};
            if (typeof window.external.GetLoggingAllowed === 'undefined') {
                _isLoggingAllowed = true;
            }
            else {
                _isLoggingAllowed = window.external.GetLoggingAllowed();
            }
        }
        catch (Exception) {
        }
    };
    var _retrieveHostInfo = function OSF__OfficeAppFactory$_retrieveHostInfo() {
        var hostInfoParaName = "_host_Info";
        var hostInfoValue = null;
        try {
            window.external = window.external || {};
            if (typeof agaveHost !== "undefined" && agaveHost.GetHostInfo) {
                window.external.GetHostInfo = function () {
                    return agaveHost.GetHostInfo();
                };
            }
            var sandboxHostInfo = window.external.GetHostInfo();
            if (sandboxHostInfo == "isDialog") {
                _hostInfo.isO15 = true;
                _hostInfo.isDialog = true;
            }
            else if (sandboxHostInfo.toLowerCase().indexOf("mac") !== -1 && sandboxHostInfo.toLowerCase().indexOf("outlook") !== -1 && shouldLoadOldOutlookMacJs()) {
                _hostInfo.isO15 = true;
            }
            else {
                var hostInfoParts = sandboxHostInfo.split(hostInfoParaName + "=");
                if (hostInfoParts.length > 1) {
                    hostInfoValue = hostInfoParts[1];
                }
                else {
                    hostInfoValue = sandboxHostInfo;
                }
            }
        }
        catch (Exception) {
        }
        if (!hostInfoValue) {
            hostInfoValue = getQueryStringValue(hostInfoParaName);
            if (!hostInfoValue) {
                try {
                    var windowNameObj = JSON.parse(_windowName);
                    hostInfoValue = windowNameObj ? windowNameObj["hostInfo"] : null;
                }
                catch (Exception) {
                }
            }
        }
        var getSessionStorage = function OSF__OfficeAppFactory$_retrieveHostInfo$getSessionStorage() {
            var osfSessionStorage = null;
            try {
                if (window.sessionStorage) {
                    osfSessionStorage = window.sessionStorage;
                }
            }
            catch (ex) {
            }
            return osfSessionStorage;
        };
        var osfSessionStorage = getSessionStorage();
        if (!hostInfoValue && osfSessionStorage && osfSessionStorage.getItem("hostInfoValue")) {
            hostInfoValue = osfSessionStorage.getItem("hostInfoValue");
        }
        if (hostInfoValue) {
            hostInfoValue = decodeURIComponent(hostInfoValue);
            _hostInfo.isO15 = false;
            var items = hostInfoValue.split("$");
            if (typeof items[2] == "undefined") {
                items = hostInfoValue.split("|");
            }
            _hostInfo.hostType = (typeof items[0] == "undefined") ? "" : items[0].toLowerCase();
            _hostInfo.hostPlatform = (typeof items[1] == "undefined") ? "" : items[1].toLowerCase();
            ;
            _hostInfo.hostSpecificFileVersion = (typeof items[2] == "undefined") ? "" : items[2].toLowerCase();
            _hostInfo.hostLocale = (typeof items[3] == "undefined") ? "" : items[3].toLowerCase();
            _hostInfo.osfControlAppCorrelationId = (typeof items[4] == "undefined") ? "" : items[4];
            if (_hostInfo.osfControlAppCorrelationId == "telemetry") {
                _hostInfo.osfControlAppCorrelationId = "";
            }
            _hostInfo.isDialog = (((typeof items[5]) != "undefined") && items[5] == "isDialog") ? true : false;
            _hostInfo.disableLogging = (((typeof items[6]) != "undefined") && items[6] == "disableLogging") ? true : false;
            _hostInfo.flags = (((typeof items[7]) === "string") && items[7].length > 0) ? parseInt(items[7]) : 0;
            if (g_isOfflineLibrary) {
                g_isExpEnabled = false;
            }
            else {
                g_isExpEnabled = g_isExpEnabled || !!(_hostInfo.flags & OSF.HostInfoFlags.ExperimentJsEnabled);
            }
            var hostSpecificFileVersionValue = parseFloat(_hostInfo.hostSpecificFileVersion);
            var fallbackVersion = OSF.HostSpecificFileVersionDefault;
            if (OSF.HostSpecificFileVersionMap[_hostInfo.hostType] && OSF.HostSpecificFileVersionMap[_hostInfo.hostType][_hostInfo.hostPlatform]) {
                fallbackVersion = OSF.HostSpecificFileVersionMap[_hostInfo.hostType][_hostInfo.hostPlatform];
            }
            if (hostSpecificFileVersionValue > parseFloat(fallbackVersion)) {
                _hostInfo.hostSpecificFileVersion = fallbackVersion;
            }
            if (osfSessionStorage) {
                try {
                    osfSessionStorage.setItem("hostInfoValue", hostInfoValue);
                }
                catch (e) {
                }
            }
        }
        else {
            _hostInfo.isO15 = true;
            _hostInfo.hostLocale = getQueryStringValue("locale");
        }
    };
    var getAppContextAsync = function OSF__OfficeAppFactory$getAppContextAsync(wnd, gotAppContext) {
        if (OSF.AppTelemetry && OSF.AppTelemetry.logAppCommonMessage) {
            OSF.AppTelemetry.logAppCommonMessage("getAppContextAsync starts");
        }
        _initializationHelper.getAppContext(wnd, gotAppContext);
    };
    var initialize = function OSF__OfficeAppFactory$initialize() {
        _retrieveHostInfo();
        _retrieveLoggingAllowed();
        if (_hostInfo.hostPlatform == "web" && _hostInfo.isDialog && window == window.top && window.opener == null) {
            window.open('', '_self', '');
            window.close();
        }
        if ((_hostInfo.flags & (OSF.HostInfoFlags.SharedApp | OSF.HostInfoFlags.CustomFunction)) !== 0) {
            if (typeof (window.Promise) === 'undefined') {
                window.Promise = window.Office.Promise;
            }
        }
        _loadScriptHelper.setAppCorrelationId(_hostInfo.osfControlAppCorrelationId);
        var basePath = _loadScriptHelper.getOfficeJsBasePath();
        var requiresMsAjax = false;
        if (!basePath)
            throw "Office Web Extension script library file name should be " + OSF.ConstantNames.OfficeJS + " or " + OSF.ConstantNames.OfficeDebugJS + ".";
        var isMicrosftAjaxLoaded = function OSF$isMicrosftAjaxLoaded() {
            if ((typeof (Sys) !== 'undefined' && typeof (Type) !== 'undefined' &&
                Sys.StringBuilder && typeof (Sys.StringBuilder) === "function" &&
                Type.registerNamespace && typeof (Type.registerNamespace) === "function" &&
                Type.registerClass && typeof (Type.registerClass) === "function") ||
                (typeof (OfficeExt) !== "undefined" && OfficeExt.MsAjaxError)) {
                return true;
            }
            else {
                return false;
            }
        };
        var officeStrings = null;
        var loadLocaleStrings = function OSF__OfficeAppFactory_initialize$loadLocaleStrings(appLocale) {
            var fallbackLocaleTried = false;
            var loadLocaleStringCallback = function OSF__OfficeAppFactory_initialize$loadLocaleStringCallback() {
                if (typeof Strings == 'undefined' || typeof Strings.OfficeOM == 'undefined') {
                    if (!fallbackLocaleTried) {
                        fallbackLocaleTried = true;
                        var fallbackLocaleStringFile = basePath + OSF.ConstantNames.DefaultLocale + "/" + OSF.ConstantNames.OfficeStringJS;
                        _loadScriptHelper.loadScript(fallbackLocaleStringFile, OSF.ConstantNames.OfficeStringsId, loadLocaleStringCallback, true, OSF.ConstantNames.LocaleStringLoadingTimeout);
                        return false;
                    }
                    else {
                        throw "Neither the locale, " + appLocale.toLowerCase() + ", provided by the host app nor the fallback locale " + OSF.ConstantNames.DefaultLocale + " are supported.";
                    }
                }
                else {
                    fallbackLocaleTried = false;
                    officeStrings = Strings.OfficeOM;
                }
            };
            if (!isMicrosftAjaxLoaded()) {
                window.Type = Function;
                Type.registerNamespace = function (ns) {
                    window[ns] = window[ns] || {};
                };
                Type.prototype.registerClass = function (cls) {
                    cls = {};
                };
            }
            var localeStringFile = basePath + OSF.getSupportedLocale(appLocale, OSF.ConstantNames.DefaultLocale) + "/" + OSF.ConstantNames.OfficeStringJS;
            _loadScriptHelper.loadScript(localeStringFile, OSF.ConstantNames.OfficeStringsId, loadLocaleStringCallback, true, OSF.ConstantNames.LocaleStringLoadingTimeout);
        };
        var onAppCodeAndMSAjaxReady = function OSF__OfficeAppFactory_initialize$onAppCodeAndMSAjaxReady(loadSuccess) {
            if (loadSuccess) {
                _initializationHelper = new OSF.InitializationHelper(_hostInfo, _WebAppState, _context, _settings, _hostFacade);
                if (_hostInfo.hostPlatform == "web" && _initializationHelper.saveAndSetDialogInfo) {
                    _initializationHelper.saveAndSetDialogInfo(getQueryStringValue("_host_Info"));
                }
                _initializationHelper.setAgaveHostCommunication();
                if (typeof OSFPerformance !== "undefined") {
                    OSFPerformance.getAppContextStart = OSFPerformance.now();
                }
                getAppContextAsync(_WebAppState.wnd, function (appContext) {
                    if (typeof OSFPerformance !== "undefined") {
                        OSFPerformance.getAppContextEnd = OSFPerformance.now();
                    }
                    if (OSF.AppTelemetry && OSF.AppTelemetry.logAppCommonMessage) {
                        OSF.AppTelemetry.logAppCommonMessage("getAppContextAsync callback start");
                    }
                    _appInstanceId = appContext._appInstanceId;
                    if (appContext.get_featureGates) {
                        var featureGates = appContext.get_featureGates();
                        if (featureGates) {
                            Microsoft.Office.WebExtension.FeatureGates = featureGates;
                        }
                    }
                    var defaultGates = OSF.DefaultFeatureGates;
                    if (defaultGates) {
                        for (var key in defaultGates) {
                            if (defaultGates.hasOwnProperty(key)) {
                                if (!Microsoft.Office.WebExtension.FeatureGates.hasOwnProperty(key)) {
                                    Microsoft.Office.WebExtension.FeatureGates[key] = defaultGates[key];
                                }
                            }
                        }
                    }
                    var updateVersionInfo = function updateVersionInfo() {
                        var hostVersionItems = _hostInfo.hostSpecificFileVersion.split(".");
                        if (appContext.get_appMinorVersion) {
                            var isIOS = _hostInfo.hostPlatform == "ios";
                            if (!isIOS) {
                                if (isNaN(appContext.get_appMinorVersion())) {
                                    appContext._appMinorVersion = parseInt(hostVersionItems[1]);
                                }
                                else if (hostVersionItems.length > 1 && !isNaN(Number(hostVersionItems[1]))) {
                                    appContext._appMinorVersion = parseInt(hostVersionItems[1]);
                                }
                            }
                        }
                        if (_hostInfo.isDialog) {
                            appContext._isDialog = _hostInfo.isDialog;
                        }
                    };
                    updateVersionInfo();
                    var appReady = function appReady() {
                        _initializationHelper.prepareApiSurface && _initializationHelper.prepareApiSurface(appContext);
                        _loadScriptHelper.waitForFunction(_checkDeveloperReadyFunction, function (initializedDeclaredOrOfficeOnReadyCalled) {
                            if (initializedDeclaredOrOfficeOnReadyCalled) {
                                if (_initializationHelper.prepareApiSurface) {
                                    if (Microsoft.Office.WebExtension.initialize) {
                                        Microsoft.Office.WebExtension.initialize(_initializationHelper.getInitializationReason(appContext));
                                    }
                                }
                                else {
                                    if (!Microsoft.Office.WebExtension.initialize) {
                                        Microsoft.Office.WebExtension.initialize = function () { };
                                    }
                                    _initializationHelper.prepareRightBeforeWebExtensionInitialize(appContext);
                                }
                                _initializationHelper.prepareRightAfterWebExtensionInitialize && _initializationHelper.prepareRightAfterWebExtensionInitialize(appContext);
                                var appNumber = appContext.get_appName();
                                var addinInfo = null;
                                if ((_hostInfo.flags & OSF.HostInfoFlags.SharedApp) !== 0) {
                                    addinInfo = {
                                        visibilityMode: initialDisplayModeMappings[(appContext.get_initialDisplayMode && typeof appContext.get_initialDisplayMode === 'function') ? appContext.get_initialDisplayMode() : 0]
                                    };
                                }
                                setOfficeJsAsLoadedAndDispatchPendingOnReadyCallbacks({
                                    host: OfficeExt.HostName.Host.getInstance().getHost(appNumber),
                                    platform: OfficeExt.HostName.Host.getInstance().getPlatform(appNumber),
                                    addin: addinInfo
                                });
                            }
                            else {
                                throw new Error("Office.js has not fully loaded. Your app must call \"Office.onReady()\" as part of it's loading sequence (or set the \"Office.initialize\" function). If your app has this functionality, try reloading this page.");
                            }
                        }, 400, 50);
                    };
                    if (!_loadScriptHelper.isScriptLoading(OSF.ConstantNames.OfficeStringsId)) {
                        loadLocaleStrings(appContext.get_appUILocale());
                    }
                    _loadScriptHelper.waitForScripts([OSF.ConstantNames.OfficeStringsId], function () {
                        if (officeStrings && !Strings.OfficeOM) {
                            Strings.OfficeOM = officeStrings;
                        }
                        _initializationHelper.loadAppSpecificScriptAndCreateOM(appContext, appReady, basePath);
                        if (typeof OSFPerformance !== "undefined") {
                            OSFPerformance.createOMEnd = OSFPerformance.now();
                        }
                    });
                });
                if (_hostInfo.isO15 && !_secureDefaultsEnabled) {
                    var wacXdmInfoIsMissing = (OSF.OUtil.parseXdmInfo() == null);
                    if (wacXdmInfoIsMissing) {
                        var isPlainBrowser = true;
                        if (window.external && typeof window.external.GetContext !== 'undefined') {
                            try {
                                window.external.GetContext();
                                isPlainBrowser = false;
                            }
                            catch (e) {
                            }
                        }
                        if (typeof OsfOptOut === "undefined" && isPlainBrowser && window.top !== window.self) {
                            if (window.console && window.console.log) {
                                window.console.log("The add-in is not hosted in plain browser top window.");
                            }
                            window.location.href = "about:blank";
                        }
                        if (isPlainBrowser) {
                            setOfficeJsAsLoadedAndDispatchPendingOnReadyCallbacks({
                                host: null,
                                platform: null,
                                addin: null
                            });
                        }
                    }
                }
            }
            else {
                var errorMsg = "MicrosoftAjax.js is not loaded successfully.";
                if (OSF.AppTelemetry && OSF.AppTelemetry.logAppException) {
                    OSF.AppTelemetry.logAppException(errorMsg);
                }
                throw errorMsg;
            }
        };
        var onAppCodeReady = function OSF__OfficeAppFactory_initialize$onAppCodeReady() {
            if (OSF.AppTelemetry && OSF.AppTelemetry.setOsfControlAppCorrelationId) {
                OSF.AppTelemetry.setOsfControlAppCorrelationId(_hostInfo.osfControlAppCorrelationId);
            }
            if (_loadScriptHelper.isScriptLoading(OSF.ConstantNames.MicrosoftAjaxId)) {
                _loadScriptHelper.waitForScripts([OSF.ConstantNames.MicrosoftAjaxId], onAppCodeAndMSAjaxReady);
            }
            else {
                _loadScriptHelper.waitForFunction(isMicrosftAjaxLoaded, onAppCodeAndMSAjaxReady, 500, 100);
            }
        };
        if (_hostInfo.isO15 && !_secureDefaultsEnabled) {
            _loadScriptHelper.loadScript(basePath + OSF.ConstantNames.O15InitHelper, OSF.ConstantNames.O15MappingId, onAppCodeReady);
        }
        else {
            var hostTypeLowerCase = _hostInfo.hostType.toLowerCase();
            var hostPlatformLowerCase = _hostInfo.hostPlatform.toLowerCase();
            var versionRegExp = new RegExp("^\\d\\d\[.\]\\d\\d$");
            if ((OSF.HostSpecificFileVersionMap[hostTypeLowerCase]) == null ||
                (OSF.HostSpecificFileVersionMap[hostTypeLowerCase][hostPlatformLowerCase]) == null ||
                (!versionRegExp.test(_hostInfo.hostSpecificFileVersion))) {
                throw "hostInfo validation failed";
            }
            var hostSpecificFileName;
            hostSpecificFileName = ([
                _hostInfo.hostType,
                _hostInfo.hostPlatform,
                _hostInfo.hostSpecificFileVersion,
                OSF.ConstantNames.HostFileScriptSuffix || null,
            ]
                .filter(function (part) { return part != null; })
                .join("-"))
                +
                    ".debug.js";
            _loadScriptHelper.loadScript(basePath + hostSpecificFileName.toLowerCase(), OSF.ConstantNames.HostFileId, onAppCodeReady);
            if (typeof OSFPerformance !== "undefined") {
                OSFPerformance.hostSpecificFileName = hostSpecificFileName.toLowerCase();
            }
        }
        if (_hostInfo.hostLocale) {
            loadLocaleStrings(_hostInfo.hostLocale);
        }
        var isFeatureEnabled = function OSF__OfficeAppFactory_initialize$isFeatureEnabled(featureName) {
            var externalAny = window.external;
            var featuresJson = externalAny && externalAny.GetContext && externalAny.GetContext().GetFeaturesForSolution ? externalAny.GetContext().GetFeaturesForSolution() : undefined;
            if (!featuresJson) {
                return undefined;
            }
            try {
                var features = JSON.parse(featuresJson);
                var feature = features[featureName];
                return feature;
            }
            catch (_a) {
                return undefined;
            }
        };
        var hasDisabledChangeGate = function OSF__OfficeAppFactory_initialize$hasDisabledChangeGate(gateSubstring) {
            try {
                var windowNameObj = JSON.parse(window.name);
                if (!windowNameObj.disabledChangeGates) {
                    return false;
                }
                var disabledChangeGates = JSON.parse(windowNameObj.disabledChangeGates);
                return disabledChangeGates.some(function (gate) { return gate.toLowerCase().indexOf(gateSubstring.toLowerCase()) !== -1; });
            }
            catch (_a) {
                return false;
            }
        };
        var loadMsAjaxFromOfficeJsCDN = function OSF__OfficeAppFactory_initialize$loadMsAjaxFromOfficeJsCDN() {
            if (isFeatureEnabled('EnableOfficeJsCDNForMsAjaxJs') === false) {
                return false;
            }
            if (hasDisabledChangeGate('EnableOfficeJsCDNForMsAjaxJs')) {
                return false;
            }
            return true;
        };
        if (requiresMsAjax && !isMicrosftAjaxLoaded()) {
            var msAjaxCDNPath = (window.location.protocol.toLowerCase() === 'https:' ? 'https:' : 'http:') + '//ajax.aspnetcdn.com/ajax/3.5/MicrosoftAjax.js';
            if (loadMsAjaxFromOfficeJsCDN()) {
                msAjaxCDNPath = basePath + "microsoftajax.js";
            }
            _loadScriptHelper.loadScriptParallel(msAjaxCDNPath, OSF.ConstantNames.MicrosoftAjaxId);
        }
        window.confirm = function OSF__OfficeAppFactory_initialize$confirm(message) {
            throw new Error('Function window.confirm is not supported.');
        };
        window.alert = function OSF__OfficeAppFactory_initialize$alert(message) {
            throw new Error('Function window.alert is not supported.');
        };
        window.prompt = function OSF__OfficeAppFactory_initialize$prompt(message, defaultvalue) {
            throw new Error('Function window.prompt is not supported.');
        };
        var isOutlookAndroid = _hostInfo.hostType == "outlook" && _hostInfo.hostPlatform == "android";
        if (!isOutlookAndroid) {
            window.history.replaceState = null;
            window.history.pushState = null;
        }
    };
    initialize();
    if (window.addEventListener) {
        window.addEventListener('DOMContentLoaded', function (event) {
            Microsoft.Office.WebExtension.onReadyInternal(function () {
                if (typeof OSFPerfUtil !== 'undefined') {
                    OSFPerfUtil.sendPerformanceTelemetry();
                }
            });
        });
    }
    return {
        getId: function OSF__OfficeAppFactory$getId() { return _WebAppState.id; },
        getClientEndPoint: function OSF__OfficeAppFactory$getClientEndPoint() { return _WebAppState.clientEndPoint; },
        getContext: function OSF__OfficeAppFactory$getContext() { return _context; },
        setContext: function OSF__OfficeAppFactory$setContext(context) { _context = context; },
        getHostInfo: function OSF_OfficeAppFactory$getHostInfo() { return _hostInfo; },
        getLoggingAllowed: function OSF_OfficeAppFactory$getLoggingAllowed() { return _isLoggingAllowed; },
        getHostFacade: function OSF__OfficeAppFactory$getHostFacade() { return _hostFacade; },
        setHostFacade: function setHostFacade(hostFacade) { _hostFacade = hostFacade; },
        getInitializationHelper: function OSF__OfficeAppFactory$getInitializationHelper() { return _initializationHelper; },
        getCachedSessionSettingsKey: function OSF__OfficeAppFactory$getCachedSessionSettingsKey() {
            return (_WebAppState.conversationID != null ? _WebAppState.conversationID : _appInstanceId) + "CachedSessionSettings";
        },
        getWebAppState: function OSF__OfficeAppFactory$getWebAppState() { return _WebAppState; },
        getWindowLocationHash: function OSF__OfficeAppFactory$getHash() { return _windowLocationHash; },
        getWindowLocationSearch: function OSF__OfficeAppFactory$getSearch() { return _windowLocationSearch; },
        getLoadScriptHelper: function OSF__OfficeAppFactory$getLoadScriptHelper() { return _loadScriptHelper; },
        getWindowName: function OSF__OfficeAppFactory$getWindowName() { return _windowName; },
        getOnReadyLockId: function OSF__OfficeAppFactory$getOnReadyLockId() { return _OnReadyLockId; },
        acquireOnReadyLock: function OSF__OfficeAppFactory$acquireOnReadyLock(lockId) { return acquireOnReadyLock(lockId); },
        releaseOnReadyLock: function OSF__OfficeAppFactory$releaseOnReadyLock(lockId) { return releaseOnReadyLock(lockId); },
        rejectOfficeOnReadyPromise: function OSF__OfficeAppFactory$rejectOfficeOnReadyPromise(reason) { return rejectOfficeOnReadyForExternal(reason); }
    };
})();



var oteljs;

!function() {
    "use strict";
    var Result, Activity, Host, User, Funnel, UserAction, Office_System_Error_Error, __webpack_require__ = {
        d: function(exports, definition) {
            for (var key in definition) __webpack_require__.o(definition, key) && !__webpack_require__.o(exports, key) && Object.defineProperty(exports, key, {
                enumerable: !0,
                get: definition[key]
            });
        },
        o: function(obj, prop) {
            return Object.prototype.hasOwnProperty.call(obj, prop);
        },
        r: function(exports) {
            "undefined" != typeof Symbol && Symbol.toStringTag && Object.defineProperty(exports, Symbol.toStringTag, {
                value: "Module"
            }), Object.defineProperty(exports, "__esModule", {
                value: !0
            });
        }
    }, __webpack_exports__ = {};
    function makeBooleanDataField(name, value, classification) {
        return makeDataField(name, 1, value, classification);
    }
    function makeInt64DataField(name, value, classification) {
        return makeDataField(name, 2, value, classification);
    }
    function makeDoubleDataField(name, value, classification) {
        return makeDataField(name, 3, value, classification);
    }
    function makeStringDataField(name, value, classification) {
        return makeDataField(name, 0, value, classification);
    }
    function makeGuidDataField(name, value, classification) {
        return makeDataField(name, 4, value, classification);
    }
    function makeDataField(name, dataType, value, classification) {
        return {
            name: name,
            dataType: dataType,
            value: value,
            classification: classification || 4
        };
    }
    __webpack_require__.r(__webpack_exports__), __webpack_require__.d(__webpack_exports__, {
        Activity: function() {
            return Contracts_Activity;
        },
        AllowedPartA: function() {
            return AllowedPartA;
        },
        App: function() {
            return App;
        },
        Asha: function() {
            return Asha;
        },
        AudienceGroup: function() {
            return AudienceGroup;
        },
        CV: function() {
            return CV;
        },
        Category: function() {
            return Category;
        },
        Contracts: function() {
            return Contracts;
        },
        Copilot: function() {
            return Copilot;
        },
        CostPriority: function() {
            return CostPriority;
        },
        CustomerContentType: function() {
            return CustomerContentType;
        },
        DataCategories: function() {
            return DataCategories;
        },
        DataClassification: function() {
            return DataClassification;
        },
        DataFieldType: function() {
            return DataFieldType;
        },
        DiagnosticLevel: function() {
            return DiagnosticLevel;
        },
        DnmInterval: function() {
            return DnmInterval;
        },
        EnumObjects: function() {
            return EnumObjects;
        },
        EventType: function() {
            return EventType;
        },
        Funnel: function() {
            return Contracts_Funnel;
        },
        HealthQosError: function() {
            return HealthQosError;
        },
        LogLevel: function() {
            return LogLevel;
        },
        PersistencePriority: function() {
            return PersistencePriority;
        },
        Platform: function() {
            return Platform;
        },
        PrimaryIdentitySpace: function() {
            return PrimaryIdentitySpace;
        },
        QosPillarName: function() {
            return QosPillarName;
        },
        Release: function() {
            return Release;
        },
        Result: function() {
            return Contracts_Result;
        },
        SamplingPolicy: function() {
            return SamplingPolicy;
        },
        Session: function() {
            return Session;
        },
        SimpleTelemetryLogger: function() {
            return SimpleTelemetryLogger;
        },
        SuppressNexus: function() {
            return SuppressNexus;
        },
        TelemetryLogger: function() {
            return TelemetryLogger;
        },
        TraceContext: function() {
            return TraceContext;
        },
        TraceFlags: function() {
            return TraceFlags;
        },
        TraceParent: function() {
            return TraceParent;
        },
        TraceState: function() {
            return TraceState;
        },
        User: function() {
            return Contracts_User;
        },
        UserAction: function() {
            return Contracts_UserAction;
        },
        cloneEvent: function() {
            return cloneEvent;
        },
        createTraceContext: function() {
            return createTraceContext;
        },
        getEffectiveEventFlags: function() {
            return getEffectiveEventFlags;
        },
        logError: function() {
            return logError;
        },
        logNotification: function() {
            return logNotification;
        },
        makeBooleanDataField: function() {
            return makeBooleanDataField;
        },
        makeDoubleDataField: function() {
            return makeDoubleDataField;
        },
        makeGuidDataField: function() {
            return makeGuidDataField;
        },
        makeInt64DataField: function() {
            return makeInt64DataField;
        },
        makeStringDataField: function() {
            return makeStringDataField;
        },
        onNotification: function() {
            return onNotification;
        },
        parseTraceContext: function() {
            return parseTraceContext;
        },
        sendHealthQosError: function() {
            return sendHealthQosError;
        }
    }), function(Result) {
        Result.getFields = function(instanceName, contract) {
            var dataFields = [];
            return dataFields.push(makeInt64DataField("".concat(instanceName, ".Code"), contract.code)), 
            void 0 !== contract.type && dataFields.push(makeStringDataField("".concat(instanceName, ".Type"), contract.type)), 
            void 0 !== contract.tag && dataFields.push(makeInt64DataField("".concat(instanceName, ".Tag"), contract.tag)), 
            void 0 !== contract.isExpected && dataFields.push(makeBooleanDataField("".concat(instanceName, ".IsExpected"), contract.isExpected)), 
            dataFields.push(makeStringDataField("zC.Activity.Result", "Office.System.Result")), 
            dataFields;
        };
    }(Result || (Result = {})), function(Activity) {
        Activity.contractName = "Office.System.Activity", Activity.getFields = function(contract) {
            var dataFields = [];
            return void 0 !== contract.cV && dataFields.push(makeStringDataField("".concat("Activity", ".CV"), contract.cV)), 
            dataFields.push(makeInt64DataField("".concat("Activity", ".Duration"), contract.duration)), 
            dataFields.push(makeInt64DataField("".concat("Activity", ".Count"), contract.count)), 
            dataFields.push(makeInt64DataField("".concat("Activity", ".AggMode"), contract.aggMode)), 
            void 0 !== contract.success && dataFields.push(makeBooleanDataField("".concat("Activity", ".Success"), contract.success)), 
            void 0 !== contract.result && dataFields.push.apply(dataFields, Result.getFields("".concat("Activity", ".Result"), contract.result)), 
            dataFields.push(makeStringDataField("zC.Activity", Activity.contractName)), dataFields;
        };
    }(Activity || (Activity = {})), function(Host) {
        Host.getFields = function(instanceName, contract) {
            var dataFields = [];
            return void 0 !== contract.id && dataFields.push(makeStringDataField("".concat(instanceName, ".Id"), contract.id)), 
            void 0 !== contract.version && dataFields.push(makeStringDataField("".concat(instanceName, ".Version"), contract.version)), 
            void 0 !== contract.sessionId && dataFields.push(makeStringDataField("".concat(instanceName, ".SessionId"), contract.sessionId)), 
            dataFields;
        };
    }(Host || (Host = {})), function(User) {
        User.getFields = function(instanceName, contract) {
            var dataFields = [];
            return void 0 !== contract.alias && dataFields.push(makeStringDataField("".concat(instanceName, ".Alias"), contract.alias)), 
            void 0 !== contract.primaryIdentityHash && dataFields.push(makeStringDataField("".concat(instanceName, ".PrimaryIdentityHash"), contract.primaryIdentityHash)), 
            void 0 !== contract.primaryIdentitySpace && dataFields.push(makeStringDataField("".concat(instanceName, ".PrimaryIdentitySpace"), contract.primaryIdentitySpace)), 
            void 0 !== contract.tenantId && dataFields.push(makeStringDataField("".concat(instanceName, ".TenantId"), contract.tenantId)), 
            void 0 !== contract.tenantGroup && dataFields.push(makeStringDataField("".concat(instanceName, ".TenantGroup"), contract.tenantGroup)), 
            void 0 !== contract.isAnonymous && dataFields.push(makeBooleanDataField("".concat(instanceName, ".IsAnonymous"), contract.isAnonymous)), 
            dataFields;
        };
    }(User || (User = {})), function(Funnel) {
        Funnel.getFields = function(instanceName, contract) {
            var dataFields = [];
            return void 0 !== contract.name && dataFields.push(makeStringDataField("".concat(instanceName, ".Name"), contract.name)), 
            void 0 !== contract.state && dataFields.push(makeStringDataField("".concat(instanceName, ".State"), contract.state)), 
            dataFields;
        };
    }(Funnel || (Funnel = {})), function(UserAction) {
        UserAction.getFields = function(instanceName, contract) {
            var dataFields = [];
            return void 0 !== contract.id && dataFields.push(makeInt64DataField("".concat(instanceName, ".Id"), contract.id)), 
            void 0 !== contract.name && dataFields.push(makeStringDataField("".concat(instanceName, ".Name"), contract.name)), 
            void 0 !== contract.commandSurface && dataFields.push(makeStringDataField("".concat(instanceName, ".CommandSurface"), contract.commandSurface)), 
            void 0 !== contract.parentName && dataFields.push(makeStringDataField("".concat(instanceName, ".ParentName"), contract.parentName)), 
            void 0 !== contract.triggerMethod && dataFields.push(makeStringDataField("".concat(instanceName, ".TriggerMethod"), contract.triggerMethod)), 
            void 0 !== contract.timeOffsetMs && dataFields.push(makeInt64DataField("".concat(instanceName, ".TimeOffsetMs"), contract.timeOffsetMs)), 
            dataFields;
        };
    }(UserAction || (UserAction = {})), function(Error) {
        Error.getFields = function(instanceName, contract) {
            var dataFields = [];
            return dataFields.push(makeStringDataField("".concat(instanceName, ".ErrorGroup"), contract.errorGroup)), 
            dataFields.push(makeInt64DataField("".concat(instanceName, ".Tag"), contract.tag)), 
            void 0 !== contract.code && dataFields.push(makeInt64DataField("".concat(instanceName, ".Code"), contract.code)), 
            void 0 !== contract.id && dataFields.push(makeInt64DataField("".concat(instanceName, ".Id"), contract.id)), 
            void 0 !== contract.count && dataFields.push(makeInt64DataField("".concat(instanceName, ".Count"), contract.count)), 
            dataFields;
        };
    }(Office_System_Error_Error || (Office_System_Error_Error = {}));
    var Contracts, _Activity = Activity, _Result = Result, _Error = Office_System_Error_Error, _Funnel = Funnel, _Host = Host, _UserAction = UserAction, _User = User;
    function getFullFieldName(instanceName, fieldName) {
        return instanceName ? instanceName + "." + fieldName : fieldName;
    }
    function addStringDataField(dataFields, instanceName, fieldName, value, dataClassification) {
        void 0 === dataClassification && (dataClassification = 4), value && dataFields.push(makeStringDataField("".concat(getFullFieldName(instanceName, fieldName)), value, dataClassification));
    }
    function addBooleanDataField(dataFields, instanceName, fieldName, value) {
        "boolean" == typeof value && dataFields.push(makeBooleanDataField("".concat(getFullFieldName(instanceName, fieldName)), value));
    }
    function addInt64DataField(dataFields, instanceName, fieldName, value) {
        "number" == typeof value && dataFields.push(makeInt64DataField("".concat(getFullFieldName(instanceName, fieldName)), value));
    }
    !function(Contracts) {
        !function(Office) {
            !function(System) {
                System.Activity = _Activity, System.Result = _Result, System.Error = _Error, System.Funnel = _Funnel, 
                System.Host = _Host, System.User = _User, System.UserAction = _UserAction;
            }(Office.System || (Office.System = {}));
        }(Contracts.Office || (Contracts.Office = {}));
    }(Contracts || (Contracts = {}));
    var PrimaryIdentitySpace, Contracts_Result = {
        getFields: function(contract) {
            var dataFields = [];
            return addInt64DataField(dataFields, "Activity.Result", "Code", contract.code), 
            addStringDataField(dataFields, "Activity.Result", "Type", contract.type), addInt64DataField(dataFields, "Activity.Result", "Tag", contract.tag), 
            addBooleanDataField(dataFields, "Activity.Result", "IsExpected", contract.isExpected), 
            dataFields.push(makeStringDataField("zC.Activity.Result", "Office.System.Result")), 
            dataFields;
        }
    }, Contracts_Activity = {
        contractName: "Office.System.Activity",
        getFields: function(contract) {
            var dataFields = [];
            return addStringDataField(dataFields, "Activity", "CV", contract.cV), addInt64DataField(dataFields, "Activity", "Duration", contract.duration), 
            addInt64DataField(dataFields, "Activity", "Count", contract.count), addInt64DataField(dataFields, "Activity", "AggMode", contract.aggMode), 
            addBooleanDataField(dataFields, "Activity", "Success", contract.success), contract.result && dataFields.push.apply(dataFields, Contracts_Result.getFields(contract.result)), 
            dataFields.push(makeStringDataField("zC.Activity", this.contractName)), dataFields;
        }
    };
    !function(PrimaryIdentitySpace) {
        PrimaryIdentitySpace.UserObjectId = "UserObjectId", PrimaryIdentitySpace.MSACID = "MSACID", 
        PrimaryIdentitySpace.MsaPuid = "MsaPuid", PrimaryIdentitySpace.MSAPUID = "MSAPUID", 
        PrimaryIdentitySpace.OrgIdPuid = "OrgIdPuid", PrimaryIdentitySpace.OrgIdPUID = "OrgIdPUID", 
        PrimaryIdentitySpace.OrgIdCID = "OrgIdCID", PrimaryIdentitySpace.WopiAuth = "WopiAuth", 
        PrimaryIdentitySpace.ThirdParty = "ThirdParty", PrimaryIdentitySpace.Anonymous = "Anonymous", 
        PrimaryIdentitySpace.Other = "Other";
    }(PrimaryIdentitySpace || (PrimaryIdentitySpace = {}));
    var Platform, Contracts_User = {
        getFields: function(contract) {
            var dataFields = [];
            return addStringDataField(dataFields, "User", "PrimaryIdentityHash", contract.primaryIdentityHash), 
            addStringDataField(dataFields, "User", "PrimaryIdentitySpace", contract.primaryIdentitySpace), 
            addStringDataField(dataFields, "User", "TenantId", contract.tenantId, 1), addStringDataField(dataFields, "User", "TenantGroup", contract.tenantGroup, 1), 
            addBooleanDataField(dataFields, "User", "IsAnonymous", contract.isAnonymous), addBooleanDataField(dataFields, "User", "IsSignedIn", contract.isSignedIn), 
            dataFields;
        }
    }, Contracts_Funnel = {
        getFields: function(instanceName, contract) {
            var dataFields = [];
            return addStringDataField(dataFields, instanceName, "Name", contract.name), addStringDataField(dataFields, instanceName, "State", contract.state), 
            dataFields;
        }
    }, Contracts_UserAction = {
        getFields: function(contract) {
            var dataFields = [];
            return addInt64DataField(dataFields, "UserAction", "Id", contract.id), addStringDataField(dataFields, "UserAction", "Name", contract.name), 
            addStringDataField(dataFields, "UserAction", "CommandSurface", contract.commandSurface), 
            addStringDataField(dataFields, "UserAction", "ParentName", contract.parentName), 
            addStringDataField(dataFields, "UserAction", "TriggerMethod", contract.triggerMethod), 
            addInt64DataField(dataFields, "UserAction", "TimeOffsetMs", contract.timeOffsetMs), 
            dataFields;
        }
    };
    !function(Platform) {
        Platform.Web = "Web", Platform.Desktop = "Desktop", Platform.Universal = "Universal", 
        Platform.Mobile = "Mobile", Platform.Win32 = "Win32", Platform.iOS = "iOS", Platform.Android = "Android";
    }(Platform || (Platform = {}));
    var QosPillarName, App = {
        getFields: function(contract) {
            var dataFields = [];
            return addStringDataField(dataFields, "App", "Name", contract.name, 1), addStringDataField(dataFields, "App", "Platform", contract.platform, 1), 
            addStringDataField(dataFields, "App", "Version", contract.version, 1), dataFields;
        }
    }, Session = {
        getFields: function(contract) {
            var dataFields = [];
            return addStringDataField(dataFields, "Session", "Id", contract.id, 1), addStringDataField(dataFields, "Session", "EcsETag", contract.ecsETag, 1), 
            dataFields;
        }
    };
    !function(QosPillarName) {
        QosPillarName.Interruptions = "Interruptions", QosPillarName.Open = "Open", QosPillarName.Save = "Save", 
        QosPillarName.RealTimeCoauth = "RealTimeCoauth", QosPillarName.NotebookNavigation = "NotebookNavigation", 
        QosPillarName.Fidelity = "Fidelity", QosPillarName.AsyncCollab = "AsyncCollab", 
        QosPillarName.Present = "Present", QosPillarName.ContentConsumption = "ContentConsumption", 
        QosPillarName.ContentCreation = "ContentCreation";
    }(QosPillarName || (QosPillarName = {}));
    var AudienceGroup, HealthQosError = {
        getFields: function(contract) {
            var dataFields = [];
            return dataFields.push(makeStringDataField("Pillar", contract.pillar)), dataFields.push(makeStringDataField("Veto", contract.veto)), 
            dataFields.push(makeBooleanDataField("IsIntentional", contract.isIntentional)), 
            dataFields.push(makeBooleanDataField("IsInternal", contract.isInternal)), dataFields.push(makeBooleanDataField("AlertOnPillar", contract.alertOnPillar)), 
            dataFields.push(makeBooleanDataField("IsSessionEndingError", contract.isSessionEndingError)), 
            addBooleanDataField(dataFields, void 0, "InStaging", contract.inStaging), dataFields;
        }
    };
    !function(AudienceGroup) {
        AudienceGroup.Automation = "Automation", AudienceGroup.Dogfood = "Dogfood", AudienceGroup.Microsoft = "Microsoft", 
        AudienceGroup.Insiders = "Insiders", AudienceGroup.Production = "Production";
    }(AudienceGroup || (AudienceGroup = {}));
    var Copilot, Asha, DataClassification, DataFieldType, SamplingPolicy, PersistencePriority, CostPriority, DataCategories, DiagnosticLevel, CustomerContentType, LogLevel, Category, DnmInterval, AllowedPartA, EventType, baseCv, Release = {
        getFields: function(contract) {
            var dataFields = [];
            return addStringDataField(dataFields, "Release", "AudienceGroup", contract.audienceGroup, 1), 
            dataFields;
        }
    };
    !function(Copilot) {
        !function(FeatureActionType) {
            FeatureActionType.IsEnabled = "IsEnabled", FeatureActionType.IsSeen = "IsSeen", 
            FeatureActionType.IsTried = "IsTried", FeatureActionType.IsKept = "IsKept", FeatureActionType.IsRejected = "IsRejected";
        }(Copilot.FeatureActionType || (Copilot.FeatureActionType = {})), function(Capability) {
            Capability.ContentGeneration = "Content Generation", Capability.Commanding = "Commanding", 
            Capability.QAandSummaries = "QA and Summaries", Capability.Collaboration = "Collaboration", 
            Capability.Suggestions = "Suggestions";
        }(Copilot.Capability || (Copilot.Capability = {})), function(EntryPoint) {
            EntryPoint.Chat = "Chat", EntryPoint.Canvas = "Canvas";
        }(Copilot.EntryPoint || (Copilot.EntryPoint = {})), function(Verb) {
            Verb.Create = "Create", Verb.Command = "Command", Verb.Ask = "Ask", Verb.Summarize = "Summarize", 
            Verb.Share = "Share", Verb.Analyze = "Analyze";
        }(Copilot.Verb || (Copilot.Verb = {})), Copilot.getFields = function(contract) {
            var dataFields = [];
            return addStringDataField(dataFields, "Copilot", "FeatureActionType", contract.featureActionType), 
            addBooleanDataField(dataFields, "Copilot", "IsUserInitiated", contract.isUserInitiated), 
            addStringDataField(dataFields, "Copilot", "FeatureName", contract.featureName), 
            addStringDataField(dataFields, "Copilot", "SubFeatureName", contract.subFeatureName), 
            addStringDataField(dataFields, "Copilot", "Capability", contract.capability), addBooleanDataField(dataFields, "Copilot", "IsThumbsUp", contract.isThumbsUp), 
            addStringDataField(dataFields, "Copilot", "EntryPoint", contract.entryPoint), addStringDataField(dataFields, "Copilot", "Verb", contract.verb), 
            dataFields.push(makeStringDataField("zC.".concat("Copilot"), "Office.System.Copilot")), 
            dataFields;
        };
    }(Copilot || (Copilot = {})), function(Asha) {
        !function(EventType) {
            EventType.Pillar = "Pillar", EventType.Error = "Error";
        }(Asha.EventType || (Asha.EventType = {})), Asha.getFields = function(contract) {
            var dataFields = [];
            return addStringDataField(dataFields, "Asha", "EventType", contract.eventType), 
            addStringDataField(dataFields, "Asha", "Pillar", contract.pillar), addStringDataField(dataFields, "Asha", "Scenario", contract.scenario), 
            addStringDataField(dataFields, "Asha", "Veto", contract.veto), addStringDataField(dataFields, "Asha", "Error", contract.error), 
            addBooleanDataField(dataFields, "Asha", "InStaging", contract.inStaging), addBooleanDataField(dataFields, "Asha", "IsSessionEndingError", contract.isSessionEndingError), 
            addBooleanDataField(dataFields, "Asha", "IsIntentional", contract.isIntentional), 
            addBooleanDataField(dataFields, "Asha", "IsInternal", contract.isInternal), dataFields.push(makeStringDataField("zC.".concat("Asha"), "Office.System.Asha")), 
            dataFields;
        };
    }(Asha || (Asha = {})), function(DataClassification) {
        DataClassification[DataClassification.EssentialServiceMetadata = 1] = "EssentialServiceMetadata", 
        DataClassification[DataClassification.AccountData = 2] = "AccountData", DataClassification[DataClassification.SystemMetadata = 4] = "SystemMetadata", 
        DataClassification[DataClassification.OrganizationIdentifiableInformation = 8] = "OrganizationIdentifiableInformation", 
        DataClassification[DataClassification.EndUserIdentifiableInformation = 16] = "EndUserIdentifiableInformation", 
        DataClassification[DataClassification.CustomerContent = 32] = "CustomerContent", 
        DataClassification[DataClassification.AccessControl = 64] = "AccessControl", DataClassification[DataClassification.PublicNonPersonalData = 128] = "PublicNonPersonalData", 
        DataClassification[DataClassification.EndUserPseudonymousInformation = 256] = "EndUserPseudonymousInformation", 
        DataClassification[DataClassification.PublicPersonalData = 512] = "PublicPersonalData", 
        DataClassification[DataClassification.SupportData = 1024] = "SupportData", DataClassification[DataClassification.DirectMeasurementData = 2048] = "DirectMeasurementData", 
        DataClassification[DataClassification.Everything = 65535] = "Everything";
    }(DataClassification || (DataClassification = {})), function(DataFieldType) {
        DataFieldType[DataFieldType.String = 0] = "String", DataFieldType[DataFieldType.Boolean = 1] = "Boolean", 
        DataFieldType[DataFieldType.Int64 = 2] = "Int64", DataFieldType[DataFieldType.Double = 3] = "Double", 
        DataFieldType[DataFieldType.Guid = 4] = "Guid";
    }(DataFieldType || (DataFieldType = {})), function(SamplingPolicy) {
        SamplingPolicy[SamplingPolicy.NotSet = 0] = "NotSet", SamplingPolicy[SamplingPolicy.Measure = 1] = "Measure", 
        SamplingPolicy[SamplingPolicy.Diagnostics = 2] = "Diagnostics", SamplingPolicy[SamplingPolicy.CriticalBusinessImpact = 191] = "CriticalBusinessImpact", 
        SamplingPolicy[SamplingPolicy.CriticalCensus = 192] = "CriticalCensus", SamplingPolicy[SamplingPolicy.CriticalExperimentation = 193] = "CriticalExperimentation", 
        SamplingPolicy[SamplingPolicy.CriticalUsage = 194] = "CriticalUsage";
    }(SamplingPolicy || (SamplingPolicy = {})), function(PersistencePriority) {
        PersistencePriority[PersistencePriority.NotSet = 0] = "NotSet", PersistencePriority[PersistencePriority.Normal = 1] = "Normal", 
        PersistencePriority[PersistencePriority.High = 2] = "High";
    }(PersistencePriority || (PersistencePriority = {})), function(CostPriority) {
        CostPriority[CostPriority.NotSet = 0] = "NotSet", CostPriority[CostPriority.Normal = 1] = "Normal", 
        CostPriority[CostPriority.High = 2] = "High";
    }(CostPriority || (CostPriority = {})), function(DataCategories) {
        DataCategories[DataCategories.NotSet = 0] = "NotSet", DataCategories[DataCategories.SoftwareSetup = 1] = "SoftwareSetup", 
        DataCategories[DataCategories.ProductServiceUsage = 2] = "ProductServiceUsage", 
        DataCategories[DataCategories.ProductServicePerformance = 4] = "ProductServicePerformance", 
        DataCategories[DataCategories.DeviceConfiguration = 8] = "DeviceConfiguration", 
        DataCategories[DataCategories.InkingTypingSpeech = 16] = "InkingTypingSpeech";
    }(DataCategories || (DataCategories = {})), function(DiagnosticLevel) {
        DiagnosticLevel[DiagnosticLevel.ReservedDoNotUse = 0] = "ReservedDoNotUse", DiagnosticLevel[DiagnosticLevel.Required = 10] = "Required", 
        DiagnosticLevel[DiagnosticLevel.BasicEvent = 10] = "BasicEvent", DiagnosticLevel[DiagnosticLevel.Optional = 100] = "Optional", 
        DiagnosticLevel[DiagnosticLevel.FullEvent = 100] = "FullEvent", DiagnosticLevel[DiagnosticLevel.RequiredServiceData = 110] = "RequiredServiceData", 
        DiagnosticLevel[DiagnosticLevel.NecessaryServiceDataEvent = 110] = "NecessaryServiceDataEvent", 
        DiagnosticLevel[DiagnosticLevel.RequiredServiceDataForEssentialServices = 120] = "RequiredServiceDataForEssentialServices", 
        DiagnosticLevel[DiagnosticLevel.AlwaysOnNecessaryServiceDataEvent = 120] = "AlwaysOnNecessaryServiceDataEvent";
    }(DiagnosticLevel || (DiagnosticLevel = {})), function(CustomerContentType) {
        CustomerContentType[CustomerContentType.None = 0] = "None", CustomerContentType[CustomerContentType.MocaAddIn = 1] = "MocaAddIn";
    }(CustomerContentType || (CustomerContentType = {})), function(LogLevel) {
        LogLevel[LogLevel.Error = 0] = "Error", LogLevel[LogLevel.Warning = 1] = "Warning", 
        LogLevel[LogLevel.Info = 2] = "Info", LogLevel[LogLevel.Verbose = 3] = "Verbose";
    }(LogLevel || (LogLevel = {})), function(Category) {
        Category[Category.Core = 0] = "Core", Category[Category.Sink = 1] = "Sink", Category[Category.Transport = 2] = "Transport";
    }(Category || (Category = {})), function(DnmInterval) {
        DnmInterval[DnmInterval.Hourly = 1] = "Hourly", DnmInterval[DnmInterval.Daily = 2] = "Daily";
    }(DnmInterval || (DnmInterval = {})), function(AllowedPartA) {
        AllowedPartA[AllowedPartA.ReleaseAudienceGroup = 1] = "ReleaseAudienceGroup", AllowedPartA[AllowedPartA.WacRing = 2] = "WacRing", 
        AllowedPartA[AllowedPartA.AppName = 3] = "AppName", AllowedPartA[AllowedPartA.AppPlatform = 4] = "AppPlatform", 
        AllowedPartA[AllowedPartA.AppVersion = 5] = "AppVersion";
    }(AllowedPartA || (AllowedPartA = {})), function(EventType) {
        EventType[EventType.SendTelemetryEvent = 1] = "SendTelemetryEvent", EventType[EventType.CustomerContent = 2] = "CustomerContent", 
        EventType[EventType.DirectNumericEvent = 3] = "DirectNumericEvent";
    }(EventType || (EventType = {}));
    var CV = function() {
        function CV(value) {
            this.value = value, this.nextChild = 0;
        }
        return CV.prototype.getNext = function() {
            return new CV("".concat(this.value, ".").concat(++this.nextChild));
        }, CV;
    }();
    var _listeners, notificationHandler = (_listeners = [], {
        fireEvent: function(args) {
            _listeners.forEach((function(listener) {
                return listener(args);
            }));
        },
        addListener: function(listener) {
            listener && _listeners.push(listener);
        }
    });
    function onNotification() {
        return notificationHandler;
    }
    function logNotification(level, category, message) {
        notificationHandler.fireEvent({
            level: level,
            category: category,
            message: message
        });
    }
    function logError(category, message, error) {
        logNotification(0, category, (function() {
            var errorMessage = error instanceof Error ? error.message : "";
            return "".concat(message, ": ").concat(errorMessage);
        }));
    }
    function getEffectiveEventFlags(telemetryEvent) {
        var eventFlags = {
            costPriority: 1,
            samplingPolicy: 1,
            persistencePriority: 1,
            dataCategories: 0,
            diagnosticLevel: 100
        };
        return telemetryEvent.eventFlags && telemetryEvent.eventFlags.dataCategories || logNotification(0, 0, (function() {
            return "DataCategories";
        })), telemetryEvent.eventFlags ? (telemetryEvent.eventFlags.costPriority && (eventFlags.costPriority = telemetryEvent.eventFlags.costPriority), 
        telemetryEvent.eventFlags.samplingPolicy && (eventFlags.samplingPolicy = telemetryEvent.eventFlags.samplingPolicy), 
        telemetryEvent.eventFlags.persistencePriority && (eventFlags.persistencePriority = telemetryEvent.eventFlags.persistencePriority), 
        telemetryEvent.eventFlags.dataCategories && (eventFlags.dataCategories = telemetryEvent.eventFlags.dataCategories), 
        telemetryEvent.eventFlags.diagnosticLevel && (eventFlags.diagnosticLevel = telemetryEvent.eventFlags.diagnosticLevel), 
        eventFlags) : eventFlags;
    }
    var extendStatics = function(d, b) {
        return extendStatics = Object.setPrototypeOf || {
            __proto__: []
        } instanceof Array && function(d, b) {
            d.__proto__ = b;
        } || function(d, b) {
            for (var p in b) Object.prototype.hasOwnProperty.call(b, p) && (d[p] = b[p]);
        }, extendStatics(d, b);
    };
    function __extends(d, b) {
        if ("function" != typeof b && null !== b) throw new TypeError("Class extends value " + String(b) + " is not a constructor or null");
        function __() {
            this.constructor = d;
        }
        extendStatics(d, b), d.prototype = null === b ? Object.create(b) : (__.prototype = b.prototype, 
        new __);
    }
    var __assign = function() {
        return __assign = Object.assign || function(t) {
            for (var s, i = 1, n = arguments.length; i < n; i++) for (var p in s = arguments[i]) Object.prototype.hasOwnProperty.call(s, p) && (t[p] = s[p]);
            return t;
        }, __assign.apply(this, arguments);
    };
    Object.create;
    function __spreadArray(to, from, pack) {
        if (pack || 2 === arguments.length) for (var ar, i = 0, l = from.length; i < l; i++) !ar && i in from || (ar || (ar = Array.prototype.slice.call(from, 0, i)), 
        ar[i] = from[i]);
        return to.concat(ar || Array.prototype.slice.call(from));
    }
    Object.create;
    "function" == typeof SuppressedError && SuppressedError;
    var tenantTokens = {};
    function setTenantTokens(namespace, telemetryProperties) {
        "Office." === namespace.substring(0, 7) && "." !== namespace[namespace.length - 1] ? tenantTokens[namespace] ? (telemetryProperties.ariaTenantToken && (tenantTokens[namespace].ariaTenantToken = telemetryProperties.ariaTenantToken), 
        telemetryProperties.dnmToken && (tenantTokens[namespace].dnmToken = telemetryProperties.dnmToken)) : tenantTokens[namespace] = telemetryProperties : logNotification(0, 0, (function() {
            return "Namespace: ".concat(namespace);
        }));
    }
    function fillTenantTokens(eventName, telemetryProperties) {
        for (var indexOfCharacterAfterNamespace = eventName.length; indexOfCharacterAfterNamespace > 0; ) {
            var namespaceCandidate = eventName.substr(0, indexOfCharacterAfterNamespace);
            if (tenantTokens[namespaceCandidate]) {
                var storedTelemetryProperties = tenantTokens[namespaceCandidate];
                return telemetryProperties.ariaTenantToken = storedTelemetryProperties.ariaTenantToken, 
                telemetryProperties.dnmToken = storedTelemetryProperties.dnmToken, !0;
            }
            indexOfCharacterAfterNamespace = eventName.lastIndexOf(".", indexOfCharacterAfterNamespace - 1);
        }
        return !1;
    }
    var INT64_MAX = 9007199254740991, INT64_MIN = -INT64_MAX, MaxEventNameLength = 98, EventNameRegex = /^Office(\.[A-Z][a-zA-Z0-9]*){2,}$/, AlphanumericRegex = /^[a-zA-Z0-9_\.]{1,95}$/;
    function validateTelemetryEvent(telemetryEvent) {
        if (!function(eventName) {
            if (!eventName || eventName.length > MaxEventNameLength) return !1;
            return EventNameRegex.test(eventName);
        }(telemetryEvent.eventName)) throw new Error("Invalid eventName");
        var eventContract = telemetryEvent.eventContract;
        if (eventContract) {
            if (eventContract.name && !isNameValid(eventContract.name)) throw new Error("Invalid eventContract");
            validateDataFields(eventContract.dataFields);
        }
        validateDataFields(telemetryEvent.dataFields);
    }
    function isNameValid(name) {
        return AlphanumericRegex.test(name);
    }
    function validateDataFields(dataFields) {
        dataFields && dataFields.forEach((function(dataField) {
            if ("string" != typeof dataField.name || !isNameValid(dataField.name)) throw new Error("Invalid dataField name");
            2 === dataField.dataType && function(value) {
                if ("number" != typeof value || !isFinite(value) || Math.floor(value) !== value || value < INT64_MIN || value > INT64_MAX) throw new Error("Invalid integer ".concat(JSON.stringify(value)));
            }(dataField.value);
        }));
    }
    var ContentType;
    !function(ContentType) {
        ContentType[ContentType.TelemetryData = 0] = "TelemetryData", ContentType[ContentType.AnonymousData = 1] = "AnonymousData", 
        ContentType[ContentType.CustomerContent = 2] = "CustomerContent";
    }(ContentType || (ContentType = {}));
    var SuppressNexus = -1;
    function cloneEvent(telemetryEvent) {
        var localEvent = {
            eventName: telemetryEvent.eventName,
            eventFlags: telemetryEvent.eventFlags || {},
            telemetryProperties: telemetryEvent.telemetryProperties ? __assign({}, telemetryEvent.telemetryProperties) : {},
            dataFields: telemetryEvent.dataFields ? telemetryEvent.dataFields.slice() : [],
            timestamp: telemetryEvent.timestamp || (new Date).getTime()
        };
        return telemetryEvent.eventContract && (localEvent.eventContract = {
            name: telemetryEvent.eventContract.name,
            dataFields: telemetryEvent.eventContract.dataFields.slice()
        }), localEvent;
    }
    var SimpleTelemetryLogger = function() {
        function SimpleTelemetryLogger(parent, persistentDataFields, config) {
            var _a, _b, _c;
            this.telemetrySinks = [], this.persistentDataFields = [], this.partAFields = [], 
            this.eventQueue = [], this.config = config || {}, parent && (this.telemetrySinks = parent.telemetrySinks, 
            (_a = this.persistentDataFields).push.apply(_a, parent.persistentDataFields), this.config = __assign(__assign({}, parent.getConfig()), this.config), 
            (_b = this.partAFields).push.apply(_b, parent.partAFields)), persistentDataFields && (_c = this.persistentDataFields).push.apply(_c, persistentDataFields);
        }
        return SimpleTelemetryLogger.prototype.addEventContentType = function(dataFields, eventContentType) {
            dataFields.push(makeInt64DataField("EventContent.Type", eventContentType));
        }, SimpleTelemetryLogger.prototype.sendTelemetryEvent = function(telemetryEvent) {
            var clonedEvent = cloneEvent(telemetryEvent), telemetryProperties = clonedEvent.telemetryProperties;
            telemetryProperties.nexusTenantToken = SuppressNexus;
            var ariaTenantToken = telemetryProperties.ariaTenantToken;
            if (!ariaTenantToken && (!fillTenantTokens(clonedEvent.eventName, telemetryProperties) && !ariaTenantToken)) return void logNotification(0, 0, (function() {
                return "No tenant token: " + telemetryEvent.eventName;
            }));
            this.sendTelemetryEventInternal(clonedEvent, 1);
        }, SimpleTelemetryLogger.prototype.sendNonStandardEvent = function(telemetryEvent, eventType) {
            var clonedEvent = cloneEvent(telemetryEvent);
            this.sendTelemetryEventInternal(clonedEvent, eventType);
        }, SimpleTelemetryLogger.prototype.sendCustomerContent = function(customerContentEvent) {
            var clonedEvent = cloneEvent(customerContentEvent), telemetryProperties = clonedEvent.telemetryProperties, customerContentVersion = telemetryProperties.customerContentVersion;
            return (!customerContentVersion || customerContentVersion > 2) && (telemetryProperties.customerContentVersion = 2), 
            telemetryProperties.ariaTenantToken = void 0, telemetryProperties.nexusTenantToken = void 0, 
            telemetryProperties.dnmToken = void 0, this.addEventContentType(clonedEvent.dataFields, 2), 
            this.sendTelemetryEventInternal(clonedEvent, 2);
        }, SimpleTelemetryLogger.prototype.sendDirectNumericEvent = function(directNumericEvent) {
            var clonedEvent = cloneEvent(directNumericEvent), telemetryProperties = clonedEvent.telemetryProperties;
            if (!telemetryProperties.dnmToken && (!fillTenantTokens(clonedEvent.eventName, telemetryProperties) && !telemetryProperties.dnmToken)) return void logNotification(0, 0, (function() {
                return "No dnm token: " + clonedEvent.eventName;
            }));
            this.addEventContentType(clonedEvent.dataFields, 1), this.sendTelemetryEventInternal(clonedEvent, 3);
        }, SimpleTelemetryLogger.prototype.sendTelemetryEventInternal = function(telemetryEvent, eventType) {
            if (2 === eventType || !telemetryEvent.telemetryProperties.customerContentVersion && !telemetryEvent.telemetryProperties.customerContentType) {
                try {
                    if (0 === this.telemetrySinks.length) return void (this.config.enableQueue && this.eventQueue.length < 1e3 ? this.eventQueue.push([ telemetryEvent, eventType ]) : logNotification(1, 0, (function() {
                        return "No telemetry sinks are attached.";
                    })));
                    this.processTelemetryEvent(telemetryEvent, eventType);
                } catch (error) {
                    return void logError(0, "SendTelemetryEvent", error);
                }
                this.telemetrySinks.forEach((function(telemetrySink) {
                    try {
                        3 === eventType || 2 === eventType ? telemetrySink.sendNonStandardEvent && telemetrySink.sendNonStandardEvent(telemetryEvent, eventType) : telemetrySink.sendTelemetryEvent(telemetryEvent);
                    } catch (_e) {}
                }));
            } else logNotification(0, 0, (function() {
                return "Customer content";
            }));
        }, SimpleTelemetryLogger.prototype.processTelemetryEvent = function(telemetryEvent, eventType) {
            var _a, _b, _c;
            if (telemetryEvent.dataFields && (null === (_c = telemetryEvent.dataFields) || void 0 === _c || _c.unshift(makeStringDataField("OTelJS.Version", "4.18.2")), 
            3 !== eventType && this.persistentDataFields && (_a = telemetryEvent.dataFields).unshift.apply(_a, this.persistentDataFields)), 
            this.partAFields.length > 0) {
                var eventContract = telemetryEvent.eventContract || {
                    name: "",
                    dataFields: []
                };
                (_b = eventContract.dataFields).push.apply(_b, this.partAFields), telemetryEvent.eventContract = eventContract;
            }
            this.config.disableValidation || validateTelemetryEvent(telemetryEvent);
        }, SimpleTelemetryLogger.prototype.addSink = function(sink) {
            this.telemetrySinks.push(sink), this.flushQueue();
        }, SimpleTelemetryLogger.prototype.flushQueue = function() {
            var eventQueue = this.eventQueue;
            if (this.eventQueue = [], this.telemetrySinks.length > 0) for (var _i = 0, eventQueue_1 = eventQueue; _i < eventQueue_1.length; _i++) {
                var _a = eventQueue_1[_i], telemetryEvent = _a[0], eventType = _a[1];
                this.sendTelemetryEventInternal(telemetryEvent, eventType);
            }
        }, SimpleTelemetryLogger.prototype.setTenantToken = function(namespace, ariaTenantToken, nexusTenantToken) {
            setTenantTokens(namespace, {
                ariaTenantToken: ariaTenantToken,
                nexusTenantToken: nexusTenantToken
            });
        }, SimpleTelemetryLogger.prototype.setDNMToken = function(namespace, dnmToken) {
            setTenantTokens(namespace, {
                dnmToken: dnmToken
            });
        }, SimpleTelemetryLogger.prototype.cloneEvent = function(telemetryEvent) {
            return cloneEvent(telemetryEvent);
        }, SimpleTelemetryLogger.prototype.getConfig = function() {
            return this.config;
        }, SimpleTelemetryLogger;
    }(), getCurrentMicroseconds = function() {
        return 1e3 * Date.now();
    };
    "object" == typeof window && "object" == typeof window.performance && "now" in window.performance && (getCurrentMicroseconds = function() {
        return 1e3 * Math.floor(window.performance.now());
    });
    var EnumObjects, TraceFlags, createActivity = function(activityProperties) {
        var _ended, _startTime = getCurrentMicroseconds(), clonedEvent = cloneEvent(activityProperties.telemetryEvent);
        return __assign(__assign({
            cv: activityProperties.parentCv.getNext()
        }, clonedEvent), {
            createChildActivity: function(telemetryEvent) {
                return createActivity({
                    telemetryEvent: telemetryEvent,
                    sendTelemetryEvent: activityProperties.sendTelemetryEvent,
                    parentCv: this.cv
                });
            },
            setResult: function(code, type, tag) {
                this.result = {
                    code: code,
                    type: type,
                    tag: tag
                };
            },
            endNow: function() {
                var _a, _b;
                if (!_ended) {
                    void 0 === this.success && void 0 === this.result && logNotification(1, 0, (function() {
                        return "Activity does not have success or result set";
                    }));
                    var endTime = getCurrentMicroseconds();
                    _ended = !0;
                    var activity = {
                        duration: endTime - _startTime,
                        count: 1,
                        aggMode: 0,
                        cV: this.cv.value,
                        success: this.success,
                        result: this.result
                    }, newDataFields = null !== (_b = null === (_a = this.eventContract) || void 0 === _a ? void 0 : _a.dataFields) && void 0 !== _b ? _b : [];
                    return newDataFields.push.apply(newDataFields, Contracts_Activity.getFields(activity)), 
                    this.eventContract = {
                        name: Contracts_Activity.contractName,
                        dataFields: newDataFields
                    }, activityProperties.sendTelemetryEvent(this);
                }
                logNotification(0, 0, (function() {
                    return "Already ended";
                }));
            }
        });
    }, InternalContracts_Error_getFields = function(contract) {
        var dataFields = [];
        return dataFields.push(makeStringDataField("".concat("Error", ".ErrorGroup"), contract.errorGroup)), 
        dataFields.push(makeInt64DataField("".concat("Error", ".Tag"), contract.tag)), void 0 !== contract.code && dataFields.push(makeInt64DataField("".concat("Error", ".Code"), contract.code)), 
        void 0 !== contract.id && dataFields.push(makeInt64DataField("".concat("Error", ".Id"), contract.id)), 
        void 0 !== contract.count && dataFields.push(makeInt64DataField("".concat("Error", ".Count"), contract.count)), 
        dataFields;
    }, TelemetryLogger = function(_super) {
        function TelemetryLogger(parent, persistentDataFields, config) {
            var _this = _super.call(this, parent, persistentDataFields, config) || this;
            return _this.baseCv = function() {
                if (!baseCv) {
                    for (var characters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/", result = [], i = 0; i < 22; i++) result.push(characters.charAt(Math.floor(64 * Math.random())));
                    baseCv = new CV(result.join(""));
                }
                return baseCv;
            }(), _this;
        }
        return __extends(TelemetryLogger, _super), TelemetryLogger.prototype.createActivity = function(telemetryEvent) {
            return createActivity({
                sendTelemetryEvent: this.sendTelemetryEvent.bind(this),
                telemetryEvent: telemetryEvent,
                parentCv: this.baseCv
            });
        }, TelemetryLogger.prototype.sendActivity = function(activityName, activity, dataFields, eventFlags) {
            return this.sendTelemetryEvent({
                eventName: activityName,
                eventContract: {
                    name: Contracts_Activity.contractName,
                    dataFields: Contracts_Activity.getFields(activity)
                },
                dataFields: dataFields,
                eventFlags: eventFlags
            });
        }, TelemetryLogger.prototype.sendError = function(error) {
            var dataFields = InternalContracts_Error_getFields(error.error);
            return null != error.dataFields && dataFields.push.apply(dataFields, error.dataFields), 
            this.sendTelemetryEvent({
                eventName: error.eventName,
                dataFields: dataFields,
                eventFlags: error.eventFlags
            });
        }, TelemetryLogger.prototype.createCustomerContentActivity = function(customerContentEvent) {
            return createActivity({
                sendTelemetryEvent: this.sendCustomerContent.bind(this),
                telemetryEvent: customerContentEvent,
                parentCv: this.baseCv
            });
        }, TelemetryLogger;
    }(SimpleTelemetryLogger);
    function sendHealthQosError(telemetryLogger, tenant, errorName, vetoes, pillar, isIntentional, isInternal, alertOnPillar, isSessionEndingError, inStaging, additionalDataFields) {
        vetoes.forEach((function(veto) {
            telemetryLogger.sendTelemetryEvent({
                eventName: tenant.name + ".Qos.Error." + errorName,
                eventFlags: {
                    diagnosticLevel: 110
                },
                dataFields: __spreadArray(__spreadArray([], HealthQosError.getFields({
                    veto: veto,
                    pillar: pillar,
                    isIntentional: isIntentional,
                    isInternal: isInternal,
                    alertOnPillar: alertOnPillar,
                    isSessionEndingError: isSessionEndingError,
                    inStaging: inStaging
                }), !0), additionalDataFields || [], !0),
                telemetryProperties: {
                    ariaTenantToken: tenant.token,
                    nexusTenantToken: SuppressNexus
                }
            });
        }));
    }
    !function(EnumObjects) {
        EnumObjects.DataClassification = {
            EssentialServiceMetadata: 1,
            AccountData: 2,
            SystemMetadata: 4,
            OrganizationIdentifiableInformation: 8,
            EndUserIdentifiableInformation: 16,
            CustomerContent: 32,
            AccessControl: 64,
            PublicNonPersonalData: 128,
            EndUserPseudonymousInformation: 256,
            PublicPersonalData: 512,
            SupportData: 1024,
            DirectMeasurementData: 2048,
            Everything: 65535
        }, EnumObjects.DataFieldType = {
            String: 0,
            Boolean: 1,
            Int64: 2,
            Double: 3,
            Guid: 4
        }, EnumObjects.SamplingPolicy = {
            NotSet: 0,
            Measure: 1,
            Diagnostics: 2,
            CriticalBusinessImpact: 191,
            CriticalCensus: 192,
            CriticalExperimentation: 193,
            CriticalUsage: 194
        }, EnumObjects.PersistencePriority = {
            NotSet: 0,
            Normal: 1,
            High: 2
        }, EnumObjects.CostPriority = {
            NotSet: 0,
            Normal: 1,
            High: 2
        }, EnumObjects.DataCategories = {
            NotSet: 0,
            SoftwareSetup: 1,
            ProductServiceUsage: 2,
            ProductServicePerformance: 4,
            DeviceConfiguration: 8,
            InkingTypingSpeech: 16
        }, EnumObjects.DiagnosticLevel = {
            ReservedDoNotUse: 0,
            Required: 10,
            BasicEvent: 10,
            Optional: 100,
            FullEvent: 100,
            RequiredServiceData: 110,
            NecessaryServiceDataEvent: 110,
            RequiredServiceDataForEssentialServices: 120,
            AlwaysOnNecessaryServiceDataEvent: 120
        }, EnumObjects.DnmInterval = {
            Hourly: 1,
            Daily: 2
        }, EnumObjects.AllowedPartA = {
            ReleaseAudienceGroup: 1,
            WacRing: 2,
            AppName: 3,
            AppPlatform: 4,
            AppVersion: 5
        }, EnumObjects.CustomerContentType = {
            None: 0,
            MocaAddIn: 1
        }, EnumObjects.LogLevel = {
            Error: 0,
            Warning: 1,
            Info: 2,
            Verbose: 3
        }, EnumObjects.Category = {
            Core: 0,
            Sink: 1,
            Transport: 2
        }, EnumObjects.PrimaryIdentitySpace = {
            UserObjectId: "UserObjectId",
            MSACID: "MSACID",
            OrgIdPuid: "OrgIdPuid",
            OrgIdPUID: "OrgIdPUID",
            OrgIdCID: "OrgIdCID",
            MsaPuid: "MsaPuid",
            MSAPUID: "MSAPUID",
            WopiAuth: "WopiAuth",
            ThirdParty: "ThirdParty",
            Other: "Other"
        }, EnumObjects.AudienceGroup = {
            Automation: "Automation",
            Dogfood: "Dogfood",
            Microsoft: "Microsoft",
            Insiders: "Insiders",
            Production: "Production"
        };
    }(EnumObjects || (EnumObjects = {})), function(TraceFlags) {
        TraceFlags[TraceFlags.None = 0] = "None", TraceFlags[TraceFlags.Sampled = 1] = "Sampled";
    }(TraceFlags || (TraceFlags = {}));
    var ValidSimpleKey = "[a-z]".concat("[-_*/0-9a-z]", "{0,255}"), ValidMultiTenantId = "[0-9a-z]".concat("[-_*/0-9a-z]", "{0,240}"), ValidSystemId = "[a-z]".concat("[-_*/0-9a-z]", "{0,13}"), ValidMultiTenantKey = "".concat(ValidMultiTenantId, "@").concat(ValidSystemId), ValidKeyRegex = new RegExp("^(?:".concat(ValidSimpleKey, "|").concat(ValidMultiTenantKey, ")$")), ValidValueRegex = /^[ -+--<>-~]{0,255}[!-+--<>-~]$/, TraceState = function() {
        function TraceState() {
            this._listMemberMap = new Map;
        }
        return TraceState.prototype.set = function(key, value) {
            if (!ValidKeyRegex.test(key) || !ValidValueRegex.test(value)) return !1;
            var listMemberMap = this._listMemberMap;
            return listMemberMap.has(key) && listMemberMap.delete(key), listMemberMap.set(key, value), 
            listMemberMap.size > 32 && listMemberMap.delete(listMemberMap.keys().next().value), 
            !0;
        }, TraceState.prototype.unset = function(key) {
            this._listMemberMap.delete(key);
        }, TraceState.prototype.get = function(key) {
            return this._listMemberMap.get(key);
        }, Object.defineProperty(TraceState.prototype, "keys", {
            get: function() {
                return Array.from(this._listMemberMap.keys()).reverse();
            },
            enumerable: !1,
            configurable: !0
        }), TraceState.prototype.serialize = function() {
            var _this = this;
            return this.keys.map((function(key) {
                return "".concat(key).concat("=").concat(_this._listMemberMap.get(key));
            })).join(",");
        }, TraceState.parse = function(state) {
            var traceState = new TraceState, listMembers = state.split(","), isValid = !0;
            return listMembers.reverse().forEach((function(untrimmedListMember) {
                var listMember = untrimmedListMember.trim();
                if (listMember) {
                    var parts = listMember.split("=");
                    2 === parts.length && traceState.set(parts[0], parts[1]) || (logNotification(1, 0, (function() {
                        return "Invalid trace state entry '".concat(listMember, "'");
                    })), isValid = !1);
                }
            })), isValid ? traceState : void 0;
        }, TraceState;
    }(), TraceParentRegex = /^([\da-f]{2})-([\da-f]{32})-([\da-f]{16})-([\da-f]{2})(-\S+)?$/, isZeroString = function(str) {
        return /^0+$/.test(str);
    }, ParentIdRegex = /^([\da-f]{16})$/, Base16 = 16, TraceParent = function() {
        function TraceParent(traceId, parentId, traceFlags) {
            void 0 === traceId && (traceId = getNewTraceId()), void 0 === parentId && (parentId = getNewParentId()), 
            this.traceId = traceId, this.version = "00", this._parentId = parentId, this._traceFlags = function(traceFlags) {
                void 0 === traceFlags && (traceFlags = TraceFlags.None);
                return traceFlags & TraceFlags.Sampled;
            }(traceFlags);
        }
        return Object.defineProperty(TraceParent.prototype, "parentId", {
            get: function() {
                return this._parentId;
            },
            enumerable: !1,
            configurable: !0
        }), Object.defineProperty(TraceParent.prototype, "traceFlags", {
            get: function() {
                return this._traceFlags;
            },
            enumerable: !1,
            configurable: !0
        }), TraceParent.prototype.isValid = function() {
            return TraceParentRegex.test(this.serialize()) && !isZeroString(this.traceId) && !isZeroString(this._parentId);
        }, TraceParent.prototype.isSampled = function() {
            return (this.traceFlags & TraceFlags.Sampled) === TraceFlags.Sampled;
        }, TraceParent.prototype.updateSampled = function(sampled, parentId) {
            return parentId !== this._parentId && (!!this.updateParentId(parentId) && (this._traceFlags = sampled ? this._traceFlags | TraceFlags.Sampled : this._traceFlags & ~TraceFlags.Sampled, 
            !0));
        }, TraceParent.prototype.updateParentId = function(parentId) {
            return parentId ? !(!ParentIdRegex.test(parentId) || isZeroString(parentId)) && (this._parentId = parentId, 
            !0) : (this._parentId = getNewParentId(), !0);
        }, TraceParent.prototype.serialize = function() {
            return "".concat(this.version, "-").concat(this.traceId, "-").concat(this._parentId, "-0").concat(this._traceFlags);
        }, TraceParent.create = function(traceId, parentId, traceFlags) {
            var traceParent = new TraceParent(traceId, parentId, traceFlags);
            return traceParent.isValid() ? traceParent : void 0;
        }, TraceParent.createNew = function(traceFlags) {
            return new TraceParent(getNewTraceId(), getNewParentId(), traceFlags);
        }, TraceParent.parse = function(parent) {
            var match = TraceParentRegex.exec(parent);
            if (match && "ff" !== match[1] && ("00" !== match[1] || !match[5])) return TraceParent.create(match[2], match[3], parseInt(match[4], Base16));
        }, TraceParent;
    }();
    function getNonZeroRandomHexBytes(byteCount) {
        var array = new Uint8Array(byteCount);
        window.crypto.getRandomValues(array);
        var str = Array.from(array).map((function(byte) {
            return (256 + byte).toString(Base16).slice(1);
        })).join("");
        return isZeroString(str) ? str.slice(1) + "1" : str;
    }
    function getNewTraceId() {
        return getNonZeroRandomHexBytes(16);
    }
    function getNewParentId() {
        return getNonZeroRandomHexBytes(8);
    }
    var TraceContext = function() {
        function TraceContext() {}
        return TraceContext.getFields = function(traceContext) {
            var traceParent = traceContext.parent, traceState = traceContext.state, traceStateString = traceState ? traceState.serialize() : void 0;
            return __spreadArray([ makeStringDataField("Event.TraceId", traceParent.traceId), makeStringDataField("Event.TraceParentId", traceParent.parentId), makeInt64DataField("Event.TraceFlags", traceParent.traceFlags) ], traceStateString ? [ makeStringDataField("Event.TraceState", traceStateString) ] : [], !0);
        }, TraceContext;
    }();
    function parseTraceContext(traceParentString, traceStateString) {
        var traceState, traceParent = TraceParent.parse(traceParentString);
        return traceParent && traceStateString && (traceState = TraceState.parse(traceStateString)), 
        traceState = traceState || new TraceState, {
            parent: traceParent || TraceParent.createNew(),
            state: traceState
        };
    }
    function createTraceContext(traceFlags) {
        return {
            parent: TraceParent.createNew(traceFlags),
            state: new TraceState
        };
    }
    oteljs = __webpack_exports__;
}();



Object.defineProperty(OSF, "DefaultFeatureGates", { get: function() { return {
"Microsoft.Office.OEP.BlockSetAutoOpenInOfficeJs":"true",
"Microsoft.Office.OEP.SetAutoOpenAllowList":""
}; }})



OSFPerformance.officeExecuteEnd = OSFPerformance.now();