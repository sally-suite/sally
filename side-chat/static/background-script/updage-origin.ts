/* eslint-disable @typescript-eslint/ban-ts-comment */

export const updateOrigin = async (domain: string) => {
    const url = new URL(domain)
    const domains = [url.hostname]
    const origin = `${url.protocol}//${url.hostname}`;

    const rules = [
        {
            id: 1,
            priority: 1,
            condition: {
                requestDomains: domains
            },
            action: {
                type: "modifyHeaders",
                requestHeaders: [
                    {
                        header: "Origin",
                        operation: "set",
                        value: origin
                    }
                ]
            }
        }
    ]
    // @ts-ignore
    await browser.declarativeNetRequest.updateDynamicRules({
        removeRuleIds: rules.map((r) => r.id),
        addRules: rules
    })

}