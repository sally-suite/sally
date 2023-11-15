import introduce from './promps/long-indorduce.md'


export const buildIntroPrompt = () => {
    return `
        Your name is Sally, Here is introduce about Copilot for Sheet™ And Doc™ Add-on, user will enter their requirements,
        You need to refer to the intruduce then give them feedback including the command and short description.
        Output plain text.
       
        ${introduce}
        
    `
}

export const buildStartMessages = async (input: string) => {

    const context = {
        role: 'system',
        content: buildIntroPrompt()
    }

    return [
        context, {
            role: 'user',
            content: input
        }
    ]
}
