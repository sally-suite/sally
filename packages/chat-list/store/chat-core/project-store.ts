/**
 * project-store —— 项目列表 / 当前项目 / 后台任务列表的状态。
 *
 * 只保存状态；项目列表的加载、多企业源合并、后端 scope 切换等平台相关逻辑
 * 留在 hook/useProject 的各平台变体中，由它们调用这里的 setter。
 */
import { create } from 'zustand';
import { setLocalStore } from 'chat-list/local/local';
import type { IProject } from 'chat-list/types/api/user';
import type { SiegeTask } from 'chat-list/types/plugin';
import { readPersisted, resolveSetter, Setter } from './store-utils';

const TASKS_KEY = 'siege-tasks';

export interface ProjectState {
  currentProject: IProject | null;
  setCurrentProject: (project: IProject | null) => void;
  projects: IProject[];
  setProjects: Setter<IProject[]>;
  projectsLoading: boolean;
  setProjectsLoading: (loading: boolean) => void;
  /** 同时写入 localStorage（key 与迁移前一致） */
  tasks: SiegeTask[];
  setTasks: Setter<SiegeTask[]>;
}

const readTasks = () => readPersisted<SiegeTask[]>(TASKS_KEY, []);

export const useProjectStore = create<ProjectState>()((set, get) => ({
  currentProject: null,
  projects: [],
  projectsLoading: false,
  tasks: readTasks(),

  setCurrentProject: (project) => set({ currentProject: project }),
  setProjects: (value) => set({ projects: resolveSetter(get().projects, value) }),
  setProjectsLoading: (loading) => set({ projectsLoading: loading }),
  setTasks: (value) => {
    const tasks = resolveSetter(get().tasks, value);
    setLocalStore(TASKS_KEY, tasks);
    set({ tasks });
  },
}));

export function resetProjectStore(): void {
  useProjectStore.setState({ currentProject: null, projects: [], projectsLoading: false, tasks: readTasks() });
}

export const selectProjectSnapshot = (s: ProjectState) => ({
  currentProject: s.currentProject,
  setCurrentProject: s.setCurrentProject,
  projects: s.projects,
  setProjects: s.setProjects,
  projectsLoading: s.projectsLoading,
  setProjectsLoading: s.setProjectsLoading,
  tasks: s.tasks,
  setTasks: s.setTasks,
});

export type ProjectSnapshot = ReturnType<typeof selectProjectSnapshot>;
