import AccessKey from "../models/access_key"
import crypto from 'crypto'


export function validateAccessKey(accessKey: string, salt: string, email: string) {
    const saltedData = JSON.stringify({ email }) + salt;
    const hashedAccessKey = crypto.createHash('sha256').update(saltedData).digest('hex');

    return accessKey === hashedAccessKey;
}



export const insertAccessKey = async (email: string, key: string) => {
    // delete all old key
    await AccessKey.destroy({
        where: {
            email: email
        }
    })

    const result = await AccessKey.create({
        email: email,
        key: key,
        salt: ''
    })
    return result;
}

export const getAccessKey = async (email: string) => {
    const result = await AccessKey.findOne({
        where: {
            email: email
        }
    })
    return result?.key;
}

export const deleteAccessKey = async (email: string) => {
    await AccessKey.destroy({
        where: {
            email: email
        }
    })
}