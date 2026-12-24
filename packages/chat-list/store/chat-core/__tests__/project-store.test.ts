import { beforeEach, describe, expect, it } from 'vitest';
import { resetProjectStore, useProjectStore } from '../project-store';

const local = window.localStorage;
const project = (id: number) => ({ id, name: `p${id}`, description: '', email: '', storage: 'local', path: '/' }) as any;
const task = (id: string) => ({ id, conversationId: 'c', description: id, status: 'pending' }) as any;

beforeEach(() => {
  local.clear();
  resetProjectStore();
});

describe('project-store', () => {
  it('初始为空列表、无当前项目、不在加载中', () => {
    const state = useProjectStore.getState();
    expect(state.currentProject).toBeNull();
    expect(state.projects).toEqual([]);
    expect(state.projectsLoading).toBe(false);
  });

  it('setCurrentProject / setProjects / setProjectsLoading 更新状态', () => {
    const store = useProjectStore.getState();
    store.setCurrentProject(project(1));
    store.setProjects([project(0), project(1)]);
    store.setProjectsLoading(true);
    const state = useProjectStore.getState();
    expect(state.currentProject.id).toBe(1);
    expect(state.projects).toHaveLength(2);
    expect(state.projectsLoading).toBe(true);
  });

  it('setProjects 兼容函数式更新', () => {
    useProjectStore.getState().setProjects([project(0)]);
    useProjectStore.getState().setProjects((prev) => [...prev, project(2)]);
    expect(useProjectStore.getState().projects.map((p) => p.id)).toEqual([0, 2]);
  });

  it('tasks 初值来自 localStorage', () => {
    local.setItem('siege-tasks', JSON.stringify([task('t1')]));
    resetProjectStore();
    expect(useProjectStore.getState().tasks.map((t) => t.id)).toEqual(['t1']);
  });

  it('setTasks 兼容函数式更新并写回 localStorage', () => {
    useProjectStore.getState().setTasks([task('t1'), task('t2')]);
    useProjectStore.getState().setTasks((prev) => prev.filter((t) => t.id !== 't2'));
    expect(useProjectStore.getState().tasks.map((t) => t.id)).toEqual(['t1']);
    expect(JSON.parse(local.getItem('siege-tasks')!)).toEqual([task('t1')]);
  });
});
