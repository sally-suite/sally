import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import userApi from '@api/user';
import api from '@api/index';
import { IProject } from 'chat-list/types/api/user';
import {
    DEFAULT_CHAT_PROJECT_ID,
    resolveChatProjectIdFromLocation,
} from 'chat-list/utils/chat-project-path';
import {
    applyProjectRelayScope,
    isRelayDevicePaired,
    restoreRelayScopeFromStorage,
} from 'chat-list/service/relay-scope';

const DEFAULT_PROJECT_ID = DEFAULT_CHAT_PROJECT_ID;
// Enterprise: the default project is stored on the server (per-user sandbox
// at {DATA_DIR}/workspaces/{user}/default). storage must be 'local' so that
// getProjectFileService() routes file operations to the server instead of
// IndexedDB.
const DEFAULT_PROJECT: IProject = {
    id: DEFAULT_PROJECT_ID,
    name: 'Default Project',
    description: 'Default workspace for file uploads and documents',
    email: '',
    storage: 'local',
    path: '/',
    isDefault: true,
};

const normalizeProjectList = (list: IProject[]): IProject[] => {
    const filtered = list.filter((project) => project.id !== DEFAULT_PROJECT_ID);
    return [DEFAULT_PROJECT, ...filtered];
};

/**
 * 项目唯一匹配（主项目列表只含企业云端项目）。桌面端项目不并入主列表，
 * 只在「我的电脑」设备列表里展示与切换（见 components/relay-device-list）。
 */
function matchProject(list: IProject[], saved: IProject | null | undefined): IProject | undefined {
    if (!saved || saved.backend === 'desktop') return undefined;
    return list.find((p) => p.id === saved.id && p.backend !== 'desktop');
}

export default function useProject() {
    const { t } = useTranslation(['base']);
    const [currentProject, setCurrentProjectState] = useState<IProject | null>(null);
    const [projects, setProjects] = useState<IProject[]>([]);
    const [loading, setLoading] = useState(false);
    const reqIdRef = useRef(0);
    const isLatestReq = (reqId: number) => reqId === reqIdRef.current;

    const loadProjects = async () => {
        const reqId = ++reqIdRef.current;
        setLoading(true);
        try {
            const list = await userApi.getProjects(null);
            const verifiedList = list || [];
            // 主项目列表只含企业云端项目；桌面端项目走「我的电脑」设备列表入口
            const normalizedList = normalizeProjectList(verifiedList);

            if (!isLatestReq(reqId)) return;
            setProjects(normalizedList);

            const defaultProject: IProject = {
                ...DEFAULT_PROJECT,
                name: t('common.default_project', 'Default Project'),
            };
            // Enterprise: prefer the server-provided default project so the
            // real sandbox path is reflected locally. Fall back to the
            // hardcoded value if the request fails — the server maps id 0 to
            // the user's sandbox default directory regardless of path.
            try {
                const remote: any = await (api as any).getDefaultProject();
                const remoteProject = remote?.data || remote;
                if (remoteProject && remoteProject.storage) {
                    Object.assign(defaultProject, {
                        storage: remoteProject.storage || defaultProject.storage,
                        path: remoteProject.path || defaultProject.path,
                    });
                }
            } catch {
                // Keep hardcoded defaults — server resolves the sandbox itself.
            }

            // 优先恢复上次选择的项目（desktop 项目按 deviceId+id 精确匹配），
            // 其次 URL 中的项目 id，最后回退默认项目。
            let saved: IProject | null = null;
            try {
                const savedRaw = localStorage.getItem('current_project');
                if (savedRaw) saved = JSON.parse(savedRaw) as IProject;
            } catch { /* ignore */ }
            const preferredId = resolveChatProjectIdFromLocation();
            // 上次选择的是桌面项目：先跟服务端确认这台电脑仍与当前账号配对再恢复
            //（项目对象自含 deviceId/id，不依赖主列表匹配），保证刷新页面后执行面
            // 仍指向对应电脑。换账号登录时旧账号留下的 desktop 项目会被这里拦下；
            // 同机多账号并发（桌面端连了多个云端账号）时各账号都有自己的配对行，
            // 都能正常恢复，互不影响（docs 6.4 / 14.2 A#10）。
            if (saved?.backend === 'desktop') {
                const paired = await isRelayDevicePaired(saved.deviceId);
                if (paired === false && isLatestReq(reqId)) {
                    localStorage.removeItem('current_project');
                    applyProjectRelayScope(null);
                    saved = null;
                }
            }
            const savedMatch = (saved
                && (saved.backend === 'desktop'
                    ? saved
                    : matchProject(normalizedList, saved))) || undefined;
            const preferredMatch = normalizedList.find(
                (p) => p.id === preferredId && p.backend !== 'desktop');
            let selected =
                savedMatch ??
                preferredMatch ??
                normalizedList.find((p) => p.id === DEFAULT_PROJECT_ID) ??
                defaultProject;

            if (selected.id === DEFAULT_PROJECT_ID) {
                selected = { ...defaultProject, ...selected, name: defaultProject.name };
            }
            if (selected.id === DEFAULT_PROJECT_ID && !selected.path) {
                try {
                    const res = await api.fileProjectPath({ projectId: 0 });
                    selected = { ...selected, path: res?.path ?? '' };
                } catch {
                    /* server resolves sandbox */
                }
            }

            if (!isLatestReq(reqId)) return;
            setCurrentProjectState(selected);
            applyProjectRelayScope(selected);
            localStorage.setItem('current_project', JSON.stringify(selected));
            return selected;
        } catch (error) {
            console.error('Failed to load projects:', error);
            return null;
        } finally {
            if (isLatestReq(reqId)) setLoading(false);
        }
    };

    const setCurrentProject = useCallback((project: IProject | null) => {
        // No reqId bump here: an in-flight loadProjects would become "stale"
        // and skip its own setLoading(false) in `finally`, leaving the project
        // list stuck on Loading (e.g. when deep-linking to /#/p/:id and the
        // URL sync picks the project before the list request finishes).
        setCurrentProjectState(project);
        applyProjectRelayScope(project);
        if (project) {
            localStorage.setItem('current_project', JSON.stringify(project));
        } else {
            localStorage.removeItem('current_project');
        }
    }, []);

    // Initial load is triggered from ChatProvider after auth (chatContext.enter).

    // 启动时恢复 desktop 项目对应的中继作用域（早于首次请求发出）
    useEffect(() => {
        restoreRelayScopeFromStorage();
    }, []);

    return {
        currentProject,
        setCurrentProject,
        projects,
        setProjects,
        loading,
        loadProjects,
    };
}
