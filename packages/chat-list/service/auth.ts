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

// Enterprise / self-hosted login: email + password -> JWT token.
export const loginByEmail = async (email: string, password: string) => {
    const response = await fetch(`${SHEET_CHAT_SITE}/auth/login`, {
        method: 'POST',
        body: JSON.stringify({
            email,
            password
        })
    });
    const result = await response.json();
    if (result.code === 0) {
        return result.data;
    } else {
        throw new Error(result.message);
    }
}

// Enterprise / self-hosted registration.
export const registerByEmail = async (email: string, password: string, name?: string) => {
    const response = await fetch(`${SHEET_CHAT_SITE}/auth/register`, {
        method: 'POST',
        body: JSON.stringify({
            email,
            password,
            name
        })
    });
    const result = await response.json();
    if (result.code === 0) {
        return result.data;
    } else {
        throw new Error(result.message);
    }
}

// Whether the server currently allows self-registration.
// The enterprise /auth/register GET handler returns { data: { enabled } }.
export const isRegisterEnabled = async (): Promise<boolean> => {
    try {
        const response = await fetch(`${SHEET_CHAT_SITE}/auth/register`, {
            method: 'GET'
        });
        const result = await response.json();
        return !!(result.data && result.data.enabled);
    } catch (e) {
        return false;
    }
}