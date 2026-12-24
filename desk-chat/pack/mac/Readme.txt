The client version is intended for users on corporate intranets and can be installed without an external network connection. If you are an individual user, the online version is recommended, as you can configure your own model. Installation instructions:

1. If you see a prompt saying "Sally is damaged and can't be opened" when opening Sally, you can run the following command in Terminal:

xattr -rd com.apple.quarantine /Applications/Sally.app

2. The desktop version's local mode can be used directly. You need to go to the settings page in the lower-left corner, configure your own model, and install the plugin.
3. To install the Office plugin, HTTPS support is required. You can install it using a script. If the script installation fails, you can install it manually. Please refer to the documentation at https://sallybot.cn/offline-deployment/deploy-on-windows. Note that before installing the Office plugin, you must import the certificate into the "Trusted Root Certification Authorities."
4. To install the WPS plugin, you can use the offline installation script. The offline installation script can be found in the WPS add-in section in the backend, and it supports both Windows and Mac.