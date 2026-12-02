/**
 * 移动端左菜单顶部的「企业端切换器」。
 *
 * 交互语义（与已批准方案一致）：**多 Profile / 单激活**。
 * - 任意时刻只有一个激活企业端；
 * - 切换 = 前置清理（current_project / 中继执行面）+ token 镜像 + location.reload()，
 *   因为 SHEET_CHAT_SITE 是 import 期常量（见 config/site.mobile.ts），不重载不生效；
 * - token 按 Profile 隔离，切换企业端不会把另一个企业端的登录态带过去。
 *
 * 面板做成**抽屉内联展开**而不是浮层：左抽屉宽度有限（min(300px, 85vw)）且本身可滚动，
 * 浮层在小屏上会被裁切，还要处理 z-index 与点击外部关闭。
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    Check,
    ChevronDown,
    ChevronUp,
    Loader2,
    LogIn,
    LogOut,
    Pencil,
    Plus,
    Server,
    Trash2,
    X,
} from 'lucide-react';
import {
    adoptGlobalToken,
    createProfile,
    deleteProfile,
    ensureDefaultProfile,
    getActiveProfileId,
    isProfileSignedIn,
    listProfiles,
    loginProfile,
    logoutActive,
    probeServer,
    ServerProfile,
    switchProfile,
    updateProfile,
} from 'chat-list/service/server-profiles';

type View = 'list' | 'add' | 'edit' | 'login';

const hostOf = (baseUrl: string) => {
    try {
        return new URL(baseUrl).host;
    } catch (e) {
        return baseUrl;
    }
};

const ServerSwitcher = () => {
    const { t } = useTranslation(['base']);
    const [profiles, setProfiles] = useState<ServerProfile[]>(() => {
        ensureDefaultProfile();
        return listProfiles();
    });
    const [activeId, setActiveId] = useState<string>(() => getActiveProfileId());
    const [open, setOpen] = useState(false);
    const [view, setView] = useState<View>('list');
    const [editing, setEditing] = useState<ServerProfile | null>(null);
    const [label, setLabel] = useState('');
    const [baseUrl, setBaseUrl] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const [reachable, setReachable] = useState('');

    const active = useMemo(
        () => profiles.find((p) => p.id === activeId) || profiles[0] || null,
        [activeId, profiles]
    );

    const resetForm = useCallback(() => {
        setLabel('');
        setBaseUrl('');
        setEmail('');
        setPassword('');
        setError('');
        setReachable('');
        setView('list');
    }, []);

    // 每次展开面板先收编一次全局 token：本次会话内从登录页拿到的 token
    // 只写了全局 user-token，不收编的话徽章会一直显示「未登录」。
    useEffect(() => {
        if (open) adoptGlobalToken(activeId);
    }, [open, activeId]);

    // 切换 / 登录 / 登出 / 删除激活项都要重载：让 site.mobile 重新求值常量
    const reload = () => window.location.reload();

    const onPick = (profile: ServerProfile) => {
        if (profile.id === activeId) {
            setOpen(false);
            return;
        }
        try {
            switchProfile(profile.id);
            reload();
        } catch (e: any) {
            setError(e?.message || String(e));
        }
    };

    const onTest = async () => {
        setBusy('test');
        setError('');
        setReachable('');
        const res = await probeServer(baseUrl);
        setBusy('');
        if (res.ok) {
            setReachable(res.version ? `${t('common.connected', '已连通')} · ${res.version}` : t('common.connected', '已连通'));
        } else {
            setError(res.message || t('common.unreachable', '无法连接该企业端'));
        }
    };

    const onSaveAdd = () => {
        setBusy('save');
        setError('');
        try {
            const created = createProfile({ label, baseUrl });
            switchProfile(created.id);
            reload();
        } catch (e: any) {
            setError(e?.message || String(e));
            setBusy('');
        }
    };

    const onOpenEdit = (profile: ServerProfile) => {
        setEditing(profile);
        setLabel(profile.label);
        setBaseUrl(profile.baseUrl);
        setEmail(profile.email);
        setPassword('');
        setError('');
        setReachable('');
        setView('edit');
    };

    const onSaveEdit = async () => {
        if (!editing) return;
        setBusy('save');
        setError('');
        try {
            const next = updateProfile(editing.id, { label, baseUrl });
            // 地址变了必须重载：旧地址上的请求与中继执行面都已失效
            if (next.id === activeId && next.baseUrl !== editing.baseUrl) {
                reload();
                return;
            }
            setProfiles(listProfiles());
            resetForm();
            setBusy('');
        } catch (e: any) {
            setError(e?.message || String(e));
            setBusy('');
        }
    };

    const onDelete = (profile: ServerProfile) => {
        setBusy('delete');
        setError('');
        try {
            const nextActive = deleteProfile(profile.id);
            if (nextActive.id !== activeId) {
                reload();
                return;
            }
            setActiveId(nextActive.id);
            setProfiles(listProfiles());
            setBusy('');
        } catch (e: any) {
            setError(e?.message || String(e));
            setBusy('');
        }
    };

    const onLogin = async () => {
        const target = view === 'login' && editing ? editing.id : activeId;
        if (!target) return;
        setBusy('login');
        setError('');
        try {
            await loginProfile(target, email, password);
            switchProfile(target);
            reload();
        } catch (e: any) {
            setError(e?.message || String(e));
            setBusy('');
        }
    };

    const onLogout = () => {
        logoutActive();
        reload();
    };

    const onProbeActive = async () => {
        if (!active) return;
        setBusy('probe');
        setError('');
        setReachable('');
        const res = await probeServer(active.baseUrl);
        setBusy('');
        if (res.ok) {
            setReachable(
                res.version
                    ? `${t('common.connected', '已连通')} · ${res.version}`
                    : t('common.connected', '已连通')
            );
        } else {
            setError(res.message || t('common.unreachable', '无法连接该企业端'));
        }
    };

    const inputCls =
        'w-full px-2.5 py-2 text-sm rounded-lg border border-gray-300 bg-white outline-none focus:border-primary dark:border-input dark:bg-muted dark:text-foreground';

    const renderList = () => (
        <div className="flex flex-col gap-1">
            {profiles.map((p) => {
                const isActive = p.id === activeId;
                const signedIn = isProfileSignedIn(p.id);
                return (
                    <div
                        key={p.id}
                        className={`group flex items-center gap-1 rounded-lg px-2 py-1.5 cursor-pointer transition-colors ${
                            isActive
                                ? 'bg-primary/10 text-primary'
                                : 'hover:bg-gray-200 dark:hover:bg-accent'
                        }`}
                        onClick={() => onPick(p)}
                    >
                        <Server size={14} className="flex-shrink-0" />
                        <div className="flex-1 min-w-0">
                            <div className="text-sm truncate">{p.label}</div>
                            <div className="text-[11px] text-gray-500 truncate dark:text-muted-foreground">
                                {hostOf(p.baseUrl)}
                                {signedIn ? '' : ` · ${t('common.not_signed_in', '未登录')}`}
                            </div>
                        </div>
                        {isActive && <Check size={14} className="flex-shrink-0" />}
                        <button
                            className="p-1 opacity-70 hover:opacity-100 active:opacity-100 hover:text-primary"
                            onClick={(e) => {
                                e.stopPropagation();
                                setEditing(p);
                                setLabel(p.label);
                                setBaseUrl('');
                                setEmail(p.email);
                                setPassword('');
                                setError('');
                                setReachable('');
                                setView('login');
                            }}
                        >
                            <LogIn size={13} />
                        </button>
                        <button
                            className="p-1 opacity-70 hover:opacity-100 active:opacity-100 hover:text-primary"
                            onClick={(e) => {
                                e.stopPropagation();
                                onOpenEdit(p);
                            }}
                        >
                            <Pencil size={13} />
                        </button>
                        {profiles.length > 1 && (
                            <button
                                className="p-1 opacity-70 hover:opacity-100 active:opacity-100 hover:text-red-500"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onDelete(p);
                                }}
                            >
                                <Trash2 size={13} />
                            </button>
                        )}
                    </div>
                );
            })}
            <div className="mt-1 flex items-center justify-between">
                <button
                    className="flex items-center gap-1 px-2 py-1.5 text-sm text-primary"
                    onClick={() => {
                        resetForm();
                        setView('add');
                    }}
                >
                    <Plus size={14} />
                    {t('common.add_server', '添加企业端')}
                </button>
                <button
                    className="px-2 py-1.5 text-sm text-gray-500 dark:text-muted-foreground"
                    onClick={onProbeActive}
                    disabled={busy === 'probe'}
                >
                    {busy === 'probe' ? <Loader2 size={14} className="animate-spin" /> : t('common.test_connection', '测试连接')}
                </button>
            </div>
            {/* 列表视图也必须显示探测结果：之前只在表单视图渲染，
                导致点「测试连接」成功/失败都毫无反馈 */}
            {error && <div className="px-2 pt-1 text-[11px] text-red-500 break-all">{error}</div>}
            {reachable && <div className="px-2 pt-1 text-[11px] text-green-600 break-all">{reachable}</div>}
        </div>
    );

    const renderForm = () => {
        const isLogin = view === 'login';
        const isEdit = view === 'edit';
        return (
            <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">
                        {isLogin
                            ? t('common.sign_in_to_server', '登录该企业端')
                            : isEdit
                                ? t('common.edit_server', '编辑企业端')
                                : t('common.add_server', '添加企业端')}
                    </span>
                    <button className="p-1" onClick={resetForm}>
                        <X size={14} />
                    </button>
                </div>
                {isLogin ? (
                    <>
                        <div className="text-[11px] text-gray-500 dark:text-muted-foreground">
                            {editing?.label} · {editing ? hostOf(editing.baseUrl) : ''}
                        </div>
                        <input
                            className={inputCls}
                            type="email"
                            placeholder={t('common.email', '邮箱')}
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                        />
                        <input
                            className={inputCls}
                            type="password"
                            placeholder={t('common.password', '密码')}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                        />
                    </>
                ) : (
                    <>
                        <input
                            className={inputCls}
                            placeholder={t('common.server_name', '名称')}
                            value={label}
                            onChange={(e) => setLabel(e.target.value)}
                        />
                        <input
                            className={inputCls}
                            inputMode="url"
                            autoCapitalize="none"
                            placeholder="https://chat.example.com"
                            value={baseUrl}
                            onChange={(e) => {
                                setBaseUrl(e.target.value);
                                setReachable('');
                            }}
                        />
                    </>
                )}
                {error && <div className="text-[11px] text-red-500 break-all">{error}</div>}
                {reachable && <div className="text-[11px] text-green-600">{reachable}</div>}
                <div className="flex items-center gap-2">
                    {!isLogin && (
                        <button
                            className="flex-1 px-2 py-1.5 text-sm rounded-lg border border-gray-300 dark:border-input"
                            onClick={onTest}
                            disabled={busy === 'test' || !baseUrl}
                        >
                            {busy === 'test' ? <Loader2 size={14} className="animate-spin mx-auto" /> : t('common.test_connection', '测试连接')}
                        </button>
                    )}
                    <button
                        className="flex-1 px-2 py-1.5 text-sm rounded-lg bg-primary text-white flex items-center justify-center gap-1"
                        onClick={isLogin ? onLogin : isEdit ? onSaveEdit : onSaveAdd}
                        disabled={
                            busy === 'save' ||
                            busy === 'login' ||
                            (isLogin ? !email || !password : !baseUrl)
                        }
                    >
                        {(busy === 'save' || busy === 'login') && <Loader2 size={14} className="animate-spin" />}
                        {isLogin ? t('common.sign_in', '登录') : isEdit ? t('common.save', '保存') : t('common.save_and_switch', '保存并切换')}
                    </button>
                </div>
            </div>
        );
    };

    return (
        <div className="mt-2 flex-shrink-0">
            <div
                className={`flex items-center gap-1 px-2 py-1.5 rounded-lg cursor-pointer hover:bg-gray-200 active:bg-gray-200 dark:hover:bg-accent ${
                    open ? 'bg-gray-200 dark:bg-accent' : ''
                }`}
                onClick={() => setOpen(!open)}
            >
                <Server size={14} className="flex-shrink-0 text-primary" />
                <div className="flex-1 min-w-0">
                    <div className="text-sm truncate">{active?.label || t('common.server', '企业端')}</div>
                    <div className="text-[11px] text-gray-500 truncate dark:text-muted-foreground">
                        {active ? hostOf(active.baseUrl) : ''}
                    </div>
                </div>
                {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </div>
            {open && (
                <div className="mt-1 rounded-lg border border-gray-200 bg-gray-50/80 p-2 dark:border-input dark:bg-muted/40">
                    {view === 'list' ? renderList() : renderForm()}
                    {view === 'list' && active && isProfileSignedIn(active.id) && (
                        <button
                            className="mt-1 flex items-center gap-1 px-2 py-1.5 text-sm text-gray-500 dark:text-muted-foreground"
                            onClick={onLogout}
                        >
                            <LogOut size={13} />
                            {t('common.sign_out', '退出登录')}
                        </button>
                    )}
                </div>
            )}
        </div>
    );
};

export default ServerSwitcher;
