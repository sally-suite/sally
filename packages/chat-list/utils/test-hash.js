function hashString(str) {
    let hash = 0;
    for (let i = 0, len = str.length; i < len; i++) {
        let chr = str.charCodeAt(i);
        hash = (hash << 5) - hash + chr;
        hash |= 0; 
    }
    return Math.abs(hash).toString(36);
}
const largeString = 'A'.repeat(1000000); // 1 million chars
console.time('hash');
console.log(hashString(largeString));
console.timeEnd('hash');
