
export interface IAgent {
    id?: number | string;
    type?: string;
    action?: string;
    avatar: string;
    name: string;
    description: string;
    introduce?: string;
    instruction: string;
    tools: string[];
    agents?: string[];
    visibility?: 'private' | 'public';
    status?: 'active' | 'inactive';
    isBuiltin?: boolean;
    version?: string;
    dataAsContext?: boolean;
    tags?: string[];
    acitions?: string[];
}
