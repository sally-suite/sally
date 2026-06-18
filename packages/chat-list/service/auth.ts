import { SHEET_CHAT_SITE } from "chat-list/config/site";

export const login = async (licenseKey: string) => {
    const response = await fetch(`${SHEET_CHAT_SITE}/auth/login`, {
        method: 'POST',
        body: JSON.stringify({
            licenseKey
        })
    });
    const result = await response.json();
    if (result.code === 0) {
        return result.data;
    } else {
        throw new Error(result.message);
    }
};

export const activate = async (licenseKey: string) => {
    const response = await fetch(`${SHEET_CHAT_SITE}/auth/activate`, {
        method: 'POST',
        body: JSON.stringify({
            licenseKey
        })
    });
    const result = await response.json();
    if (result.code === 0) {
        return result.data;
    } else {
        throw new Error(result.message);
    }
};


export const sendSms = async (phone: string) => {
    const response = await fetch(`${SHEET_CHAT_SITE}/auth/sms/send`, {
        method: 'POST',
        body: JSON.stringify({
            phone
        })
    });
    const result = await response.json();
    if (result.code === 0) {
        return result.data;
    } else {
        throw new Error(result.message);
    }
}

export const verifySms = async (phone: string, code: string, inviteCode?: string) => {
    const response = await fetch(`${SHEET_CHAT_SITE}/auth/sms/verify`, {
        method: 'POST',
        body: JSON.stringify({
            phone,
            code,
            inviteCode
        })
    });
    const result = await response.json();
    if (result.code === 0) {
        return result.data;
    } else {
        throw new Error(result.message);
    }
}