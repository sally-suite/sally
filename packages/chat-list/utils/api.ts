import http, { RequestConfig, StreamCallback, StreamRequestConfig } from 'chat-list/utils/request';
const apiPrefix = '/api';

const objectToQueryString = (obj: Record<string, unknown>) => {
    const params = new URLSearchParams();
    for (const key in obj) {
        const value = obj[key];
        if (value === undefined || value === null) continue;
        params.append(key, String(value));
    }
    return params.toString();
};

/** Replace `/path/:id` segments from params; return leftover params for query/body. */
function applyPathParams(
    baseUrl: string,
    params?: Record<string, unknown>
): { url: string; rest: Record<string, unknown> } {
    let tarUrl = baseUrl;
    const rest: Record<string, unknown> = { ...(params || {}) };
    if (!params) return { url: tarUrl, rest };

    for (const key of Object.keys(params)) {
        const token = `:${key}`;
        if (!tarUrl.includes(token)) continue;
        tarUrl = tarUrl.split(token).join(encodeURIComponent(String(params[key])));
        delete rest[key];
    }
    return { url: tarUrl, rest };
}

export const gen = (option: string) => {
    let url = option;
    let method = 'GET';

    const paramsArray = option.split(' ');
    if (paramsArray.length === 2) {
        method = paramsArray[0];
        url = paramsArray[1];
    }

    if (!url.startsWith('http')) {
        url = apiPrefix + url;
    }

    return function (params?: { [x: string]: any }, config: RequestConfig | StreamRequestConfig = {}, callback?: StreamCallback) {
        const { url: resolvedUrl, rest } = applyPathParams(url, params);
        let tarUrl = resolvedUrl;
        let body: string | undefined;
        if (method === 'GET') {
            const queryString = objectToQueryString(rest);
            if (queryString) {
                tarUrl = `${resolvedUrl}?${queryString}`;
            }
        } else {
            if (Object.keys(rest).length > 0) {
                body = JSON.stringify(rest);
            } else {
                body = JSON.stringify({});
            }
        }

        if (method === 'STREAM') {
            return http.interceptFetchByStream(tarUrl, {
                ...config,
                body,
                method,
            }, callback);
        }
        if (method === 'STREAMLINE') {
            return http.interceptFetchByStreamLine(tarUrl, {
                ...config,
                body,
                method,
            }, callback);
        }
        if (method === 'PROXY') {
            return http.fetch(tarUrl, {
                ...config,
                body,
                method,
            });
        }
        return http.interceptFetch(tarUrl, {
            ...config,
            body,
            method,
        });
    };
};