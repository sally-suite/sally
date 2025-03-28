// content_script.js
import { registMenu } from './regist-menu';
import { registMessage } from './regist-message';
import { updateOrigin } from './updage-origin';
function main() {
    registMenu();
    registMessage();

    // updateOrigin('http://127.0.0.1:11434');
}
main();