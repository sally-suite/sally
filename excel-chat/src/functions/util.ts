export function flattenArray(arr: any[]) {
    return arr.reduce((acc, cur) => {
        if (Array.isArray(cur)) {
            return acc.concat(flattenArray(cur));
        } else {
            return acc.concat(cur);
        }
    }, []);
}
