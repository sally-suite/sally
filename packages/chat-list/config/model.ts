export const VersionModelMapping: { [x: string]: string[] } = {
    'chrome': ['gpt-4o-mini', 'gpt-4o', 'deepseek-chat'],
    'excel': ['gpt-4o-mini', 'gpt-4o', 'deepseek-chat'],
    'powerpoint': ['gpt-4o-mini', 'gpt-4o', 'deepseek-chat'],
    'outlook': ['gpt-4o-mini', 'gpt-4o', 'deepseek-chat'],
    'word': ['gpt-4o-mini', 'gpt-4o', 'deepseek-chat'],
    'trial': ['gpt-4o-mini'],
    'free': ['gpt-4o-mini', 'deepseek-chat'],
    'basic': ['gpt-4o-mini', 'gpt-4o', 'deepseek-chat'],
    'standard': ['gpt-4o-mini', 'gpt-4o', 'o1-mini', 'deepseek-chat'],
    'pro': ['gpt-4o-mini', 'gpt-4o', 'o1-mini', 'claude-3.5-sonnet', 'deepseek-chat']
}

export const ModelTip: any = {
    'gpt-4o-mini': ['TRIAL', 'Fast+'],
    'deepseek-chat': ['TRIAL', 'Fast+'],
    'gpt-4o': ['BASIC+', ' Fast'],
    'o1-mini': ['STANDARD+', 'Slow'],
    'claude-3.5-sonnet': ['PRO', 'Slow'],
}