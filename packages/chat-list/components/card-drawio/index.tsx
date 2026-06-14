"use client";

/**
 * DiagramPreview
 * 离线图表预览组件，支持 draw.io XML 和 Mermaid 两种格式
 *
 * 依赖安装：
 *   npm install @maxgraph/core mermaid lucide-react
 *   npx shadcn@latest add button badge card tooltip
 *
 * 使用方式：
 *   <DiagramPreview type="xml" content={xmlString} />
 *   <DiagramPreview type="mermaid" content={mermaidString} />
 */

import { useEffect, useRef, useState, useCallback, useId } from "react";
import {
    ZoomIn,
    ZoomOut,
    Maximize2,
    Copy,
    Check,
    RefreshCw,
    AlertCircle,
    Edit2,
    FileOutput,
} from "lucide-react";
import { Button } from "chat-list/components/ui/button";
import { Badge } from "chat-list/components/ui/badge";
import { Card, CardContent } from "chat-list/components/ui/card";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "chat-list/components/ui/tooltip";
import { cn } from "chat-list/lib/utils";
import React from "react";
import IconButton from "chat-list/components/icon-button";
import { useTranslation } from "react-i18next";
import useChatState from "chat-list/hook/useChatState";
import { generateDrawioUrl } from "chat-list/utils/drawio";
import { openUrl } from "chat-list/utils";
import { svgAsPng } from "chat-list/utils";
import html2canvas from "html2canvas";
import sheetApi from "@api/sheet";
import docApi from "@api/doc";
import slideApi from "@api/slide";

// ─── 类型 ─────────────────────────────────────────────────────────────────────

export type DiagramType = "xml" | "mermaid";

export interface DiagramPreviewProps {
    /** 图表内容：draw.io mxGraph XML 字符串 或 Mermaid 语法字符串 */
    content: string;
    /** 图表类型 */
    type: DiagramType;
    /** 组件高度，默认 400 */
    height?: number;
    /** 是否显示工具栏，默认 true */
    showToolbar?: boolean;
    /** 图表标题（显示在工具栏） */
    title?: string;
    /** 额外 className */
    className?: string;
}

type RenderStatus = "idle" | "loading" | "success" | "error";

function normalizeMxGraphXml(content: string): string {
    const xml = content.trim();
    if (!xml) return xml;
    if (xml.startsWith("<mxGraphModel")) return xml;
    if (!xml.includes("<mxfile")) return xml;

    try {
        const parser = new DOMParser();
        const doc = parser.parseFromString(xml, "text/xml");
        const graphModel = doc.querySelector("mxGraphModel");
        if (graphModel) {
            return graphModel.outerHTML;
        }
        const diagram = doc.querySelector("diagram");
        const diagramText = diagram?.textContent?.trim();
        if (diagramText && diagramText.startsWith("<mxGraphModel")) {
            return diagramText;
        }
    } catch (error) {
        console.error("[DiagramPreview] normalize xml error:", error);
    }

    return xml;
}

// ─── Mermaid 渲染器 ───────────────────────────────────────────────────────────

async function renderMermaid(container: HTMLDivElement, content: string, id: string) {
    const mermaid = (await import("mermaid")).default;

    mermaid.initialize({
        startOnLoad: false,
        theme: "neutral",
        fontFamily: "inherit",
        fontSize: 14,
        flowchart: { htmlLabels: true, curve: "basis" },
        securityLevel: "loose",
    });

    container.innerHTML = "";
    const { svg } = await mermaid.render(`mermaid-${id}`, content.trim());
    container.innerHTML = svg;

    // 让 SVG 自适应宽度
    const svgEl = container.querySelector("svg");
    if (svgEl) {
        svgEl.style.width = "100%";
        svgEl.style.height = "auto";
        svgEl.style.maxHeight = "100%";
    }
}

// ─── mxGraph XML 渲染器 ───────────────────────────────────────────────────────

async function renderMxGraph(
    container: HTMLDivElement,
    content: string,
    interactive: boolean
): Promise<{ zoomIn: () => void; zoomOut: () => void; fit: () => void } | null> {
    // FitPlugin 在新版 @maxgraph/core 中承载了 fit 方法
    const { Graph, ModelXmlSerializer, FitPlugin } = await import("@maxgraph/core");

    container.innerHTML = "";

    const graph = new Graph(container);

    if (!interactive) {
        graph.setEnabled(false);
        graph.popupMenuHandler?.setEnabled(false);
    }

    // 导入 XML
    const serializer = new ModelXmlSerializer((graph as any).model);
    serializer.import(normalizeMxGraphXml(content));

    // 统一 fit 执行器，三级降级
    const doFit = () => {
        // 方式 1：FitPlugin（新版推荐）
        const fitPlugin = graph.getPlugin<InstanceType<typeof FitPlugin>>("FitPlugin");
        if (fitPlugin && typeof (fitPlugin as any).fit === "function") {
            (fitPlugin as any).fit();
            return;
        }
        // 方式 2：graph.fit() 直接存在（Graph 类默认挂载时）
        if (typeof (graph as any).fit === "function") {
            (graph as any).fit();
            (graph as any).center?.();
            return;
        }
        // 方式 3：纯手动 —— 根据图内容边界缩放 view
        const view = graph.getView();
        const bounds = graph.getGraphBounds();
        if (!bounds || bounds.width === 0 || bounds.height === 0) return;
        const cw = container.clientWidth || 800;
        const ch = container.clientHeight || 600;
        const scale = Math.min(cw / bounds.width, ch / bounds.height) * 0.9;
        view.setScale(scale);
        view.setTranslate(
            (cw - bounds.width * scale) / 2 / scale - bounds.x,
            (ch - bounds.height * scale) / 2 / scale - bounds.y
        );
    };

    doFit();

    return {
        zoomIn: () => graph.zoomIn(),
        zoomOut: () => graph.zoomOut(),
        fit: () => doFit(),
    };
}

// ─── 主组件 ──────────────────────────────────────────────────────────────────

export function DiagramPreview({
    content,
    type,
    height = 400,
    showToolbar = true,
    title,
    className,
}: DiagramPreviewProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const graphControlsRef = useRef<{ zoomIn: () => void; zoomOut: () => void; fit: () => void } | null>(null);

    const [status, setStatus] = useState<RenderStatus>("idle");
    const [errorMsg, setErrorMsg] = useState("");
    const [copied, setCopied] = useState(false);
    const [renderKey, setRenderKey] = useState(0); // 用于强制重渲染
    const { docType } = useChatState();
    const { t } = useTranslation();

    const uid = useId().replace(/:/g, "");

    // 渲染逻辑
    const render = useCallback(async () => {
        if (!containerRef.current || !content.trim()) return;

        setStatus("loading");
        setErrorMsg("");
        graphControlsRef.current = null;

        try {
            if (type === "mermaid") {
                await renderMermaid(containerRef.current, content, uid);
            } else {
                const controls = await renderMxGraph(containerRef.current, content, false);
                graphControlsRef.current = controls;
            }
            setStatus("success");
        } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            setErrorMsg(msg);
            setStatus("error");
            console.error("[DiagramPreview] render error:", err);
        }
    }, [content, type, uid]);

    // content / type 变化时重新渲染
    useEffect(() => {
        render();
        return () => {
            if (containerRef.current) {
                containerRef.current.innerHTML = "";
            }
            graphControlsRef.current = null;
        };
    }, [render, renderKey]);

    // 复制原始内容
    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(content);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            // fallback：创建临时 textarea
            const ta = document.createElement("textarea");
            ta.value = content;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand("copy");
            document.body.removeChild(ta);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        }
    };

    const handleInsert = async () => {
        if (!containerRef.current || docType === "chat") return;
        let dataUrl = "";
        let width = 0;
        let height = 0;

        if (type === "mermaid") {
            const svg = containerRef.current.querySelector("svg");
            if (svg) {
                const svgResult = await svgAsPng(svg, 4);
                dataUrl = svgResult.data;
                width = svgResult.width;
                height = svgResult.height;
            }
        }

        if (!dataUrl) {
            const element = containerRef.current;
            const prevOverflow = element.style.overflow;
            const prevHeight = element.style.height;
            const prevWidth = element.style.width;

            element.style.overflow = "visible";
            element.style.height = "auto";
            element.style.width = "auto";

            const captureWidth = Math.max(element.scrollWidth, element.clientWidth);
            const captureHeight = Math.max(element.scrollHeight, element.clientHeight);
            const canvas = await html2canvas(element, {
                backgroundColor: "#ffffff",
                width: captureWidth,
                height: captureHeight,
                windowWidth: captureWidth,
                windowHeight: captureHeight,
                scrollX: 0,
                scrollY: 0,
            });

            element.style.overflow = prevOverflow;
            element.style.height = prevHeight;
            element.style.width = prevWidth;

            dataUrl = canvas.toDataURL("image/png");
            width = canvas.width;
            height = canvas.height;
        }

        if (docType === "sheet") {
            await sheetApi.insertImage(dataUrl, width, height);
        } else if (docType === "doc") {
            if (height > width * 1.5) {
                await docApi.insertImage(dataUrl, width, height);
            } else {
                await docApi.insertImage(dataUrl);
            }
        } else if (docType === "slide") {
            await slideApi.insertImage(dataUrl, width, height);
        }
    };

    const handleEdit = () => {
        const url = generateDrawioUrl(content, type, {
            lightbox: false,
            dark: "auto",
        });
        openUrl(url);
    };

    const isXml = type === "xml";
    const hasZoomControls = isXml && status === "success";

    return (
        <TooltipProvider delayDuration={300}>
            <Card className={cn("overflow-hidden", className)}>
                {/* ── 工具栏 ── */}
                {showToolbar && (
                    <div className="flex items-center justify-between px-3 py-2 border-b bg-muted/30">
                        {/* 左侧：类型徽章 + 标题 */}
                        <div className="flex items-center gap-2 min-w-0">
                            <Badge
                                variant="secondary"
                                className={cn(
                                    "text-[10px] font-mono px-1.5 py-0 h-5 shrink-0",
                                    type === "xml"
                                        ? "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300"
                                        : "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300"
                                )}
                            >
                                {type === "xml" ? "mxGraph XML" : "Mermaid"}
                            </Badge>
                            {title && (
                                <span className="text-sm text-muted-foreground truncate">{title}</span>
                            )}
                        </div>

                        {/* 右侧：操作按钮 */}
                        <div className="flex items-center gap-1 shrink-0">
                            {/* XML 专属：缩放控制 */}
                            {hasZoomControls && (
                                <>
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-7 w-7"
                                                onClick={() => graphControlsRef.current?.zoomIn()}
                                                aria-label="放大"
                                            >
                                                <ZoomIn size={15} />
                                            </Button>
                                        </TooltipTrigger>
                                        <TooltipContent side="bottom">放大</TooltipContent>
                                    </Tooltip>

                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-7 w-7"
                                                onClick={() => graphControlsRef.current?.zoomOut()}
                                                aria-label="缩小"
                                            >
                                                <ZoomOut size={15} />
                                            </Button>
                                        </TooltipTrigger>
                                        <TooltipContent side="bottom">缩小</TooltipContent>
                                    </Tooltip>

                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className="h-7 w-7"
                                                onClick={() => graphControlsRef.current?.fit()}
                                                aria-label="适应窗口"
                                            >
                                                <Maximize2 size={15} />
                                            </Button>
                                        </TooltipTrigger>
                                        <TooltipContent side="bottom">适应窗口</TooltipContent>
                                    </Tooltip>

                                    <div className="w-px h-4 bg-border mx-0.5" />
                                </>
                            )}

                            {/* 复制原始内容 */}
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-7 w-7"
                                        onClick={handleCopy}
                                        aria-label="复制内容"
                                    >
                                        {copied ? <Check size={15} className="text-green-500" /> : <Copy size={15} />}
                                    </Button>
                                </TooltipTrigger>
                                <TooltipContent side="bottom">
                                    {copied ? "已复制！" : "复制内容"}
                                </TooltipContent>
                            </Tooltip>

                            {/* 重新渲染 */}
                            <Tooltip>
                                <TooltipTrigger asChild>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-7 w-7"
                                        onClick={() => setRenderKey((k) => k + 1)}
                                        disabled={status === "loading"}
                                        aria-label="重新渲染"
                                    >
                                        <RefreshCw
                                            size={15}
                                            className={cn(status === "loading" && "animate-spin")}
                                        />
                                    </Button>
                                </TooltipTrigger>
                                <TooltipContent side="bottom">重新渲染</TooltipContent>
                            </Tooltip>
                        </div>
                    </div>
                )}

                {/* ── 图表区域 ── */}
                <CardContent className="p-0 relative overflow-hidden bg-white dark:bg-zinc-950" style={{ height }}>
                    {/* 实际渲染容器 */}
                    <div
                        ref={containerRef}
                        className="w-full h-full p-4"
                        style={{
                            // mxGraph 需要 relative 父容器
                            position: "relative",
                            // Mermaid SVG 居中
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            overflow: "auto",
                        }}
                    />

                    {/* 加载遮罩 */}
                    {status === "loading" && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/80 backdrop-blur-sm">
                            <div className="flex gap-1.5">
                                {[0, 1, 2].map((i) => (
                                    <div
                                        key={i}
                                        className="w-2 h-2 rounded-full bg-muted-foreground/40 animate-bounce"
                                        style={{ animationDelay: `${i * 0.15}s` }}
                                    />
                                ))}
                            </div>
                            <span className="text-xs text-muted-foreground">
                                {type === "xml" ? "渲染 mxGraph XML…" : "渲染 Mermaid 图…"}
                            </span>
                        </div>
                    )}

                    {/* 错误状态 */}
                    {status === "error" && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-destructive/5 p-6">
                            <div className="flex items-center gap-2 text-destructive">
                                <AlertCircle size={18} />
                                <span className="text-sm font-medium">渲染失败</span>
                            </div>
                            <p className="text-xs text-muted-foreground text-center max-w-xs font-mono bg-muted px-3 py-2 rounded">
                                {errorMsg || "未知错误，请检查图表内容格式"}
                            </p>
                            <Button
                                variant="outline"
                                size="sm"
                                className="h-7 text-xs"
                                onClick={() => setRenderKey((k) => k + 1)}
                            >
                                重试
                            </Button>
                        </div>
                    )}

                    {/* 空内容提示 */}
                    {status === "idle" && !content.trim() && (
                        <div className="absolute inset-0 flex items-center justify-center">
                            <p className="text-sm text-muted-foreground">暂无图表内容</p>
                        </div>
                    )}
                </CardContent>
            </Card>
            <div className="mt-2 flex items-center gap-2">
                {docType !== "chat" && (
                    <IconButton
                        onClick={handleInsert}
                        className="w-auto mr-1 px-1 py-3"
                        icon={FileOutput}
                    >
                        {t("common.insert")}
                    </IconButton>
                )}
                <IconButton
                    onClick={handleEdit}
                    className="w-auto px-1 py-3 mr-1"
                    icon={Edit2}
                >
                    {t("common.edit")}
                </IconButton>
            </div>
        </TooltipProvider>
    );
}

// ─── 使用示例 ─────────────────────────────────────────────────────────────────

const DEMO_XML = `<mxGraphModel>
  <root>
    <mxCell id="0" />
    <mxCell id="1" parent="0" />
    <mxCell id="2" value="开始" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#d5e8d4;strokeColor=#82b366;" vertex="1" parent="1">
      <mxGeometry x="340" y="40" width="120" height="60" as="geometry" />
    </mxCell>
    <mxCell id="3" value="条件判断" style="rhombus;whiteSpace=wrap;html=1;fillColor=#fff2cc;strokeColor=#d6b656;" vertex="1" parent="1">
      <mxGeometry x="310" y="160" width="180" height="80" as="geometry" />
    </mxCell>
    <mxCell id="4" value="处理 A" style="rounded=0;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1">
      <mxGeometry x="160" y="300" width="120" height="60" as="geometry" />
    </mxCell>
    <mxCell id="5" value="处理 B" style="rounded=0;whiteSpace=wrap;html=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1">
      <mxGeometry x="520" y="300" width="120" height="60" as="geometry" />
    </mxCell>
    <mxCell id="6" value="结束" style="rounded=1;whiteSpace=wrap;html=1;fillColor=#f8cecc;strokeColor=#b85450;" vertex="1" parent="1">
      <mxGeometry x="340" y="420" width="120" height="60" as="geometry" />
    </mxCell>
    <mxCell id="7" edge="1" source="2" target="3" parent="1"><mxGeometry relative="1" as="geometry" /></mxCell>
    <mxCell id="8" value="是" edge="1" source="3" target="4" parent="1"><mxGeometry relative="1" as="geometry" /></mxCell>
    <mxCell id="9" value="否" edge="1" source="3" target="5" parent="1"><mxGeometry relative="1" as="geometry" /></mxCell>
    <mxCell id="10" edge="1" source="4" target="6" parent="1"><mxGeometry relative="1" as="geometry" /></mxCell>
    <mxCell id="11" edge="1" source="5" target="6" parent="1"><mxGeometry relative="1" as="geometry" /></mxCell>
  </root>
</mxGraphModel>`;

const DEMO_MERMAID = `flowchart TD
  A([开始]) --> B{条件判断}
  B -->|是| C[处理 A]
  B -->|否| D[处理 B]
  C --> E([结束])
  D --> E`;

export function DiagramPreviewDemo() {
    const [activeType, setActiveType] = useState<DiagramType>("xml");
    const [content, setContent] = useState(DEMO_XML);
    const [inputValue, setInputValue] = useState(DEMO_XML);

    const switchType = (type: DiagramType) => {
        setActiveType(type);
        const next = type === "xml" ? DEMO_XML : DEMO_MERMAID;
        setContent(next);
        setInputValue(next);
    };

    const handleApply = () => setContent(inputValue);

    return (
        <div className="max-w-3xl mx-auto p-6 space-y-4">
            <div className="flex items-center gap-2">
                <Button
                    variant={activeType === "xml" ? "default" : "outline"}
                    size="sm"
                    onClick={() => switchType("xml")}
                >
                    mxGraph XML
                </Button>
                <Button
                    variant={activeType === "mermaid" ? "default" : "outline"}
                    size="sm"
                    onClick={() => switchType("mermaid")}
                >
                    Mermaid
                </Button>
            </div>

            <DiagramPreview
                type={activeType}
                content={content}
                title="流程图示例"
                height={420}
            />

            <div className="space-y-2">
                <p className="text-xs text-muted-foreground">编辑内容后点击应用：</p>
                <textarea
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    rows={8}
                    className="w-full font-mono text-xs p-3 rounded-md border bg-muted/30 resize-y focus:outline-none focus:ring-1 focus:ring-ring"
                />
                <Button size="sm" onClick={handleApply}>应用</Button>
            </div>
        </div>
    );
}
export default DiagramPreviewDemo;
