"use client";

import { useState, useEffect, useRef } from "react";

const SITE_NAME = "HZX";

export default function LoadingCover() {
  const [isVisible, setIsVisible] = useState(true);
  const [phase, setPhase] = useState("init");
  const [progress, setProgress] = useState(0);
  const [isHidden, setIsHidden] = useState(false);
  const rafRef = useRef<number | null>(null);
  const hasCompletedRef = useRef(false);
  const pageReadyRef = useRef(false);

  useEffect(() => {
    document.body.style.overflow = "hidden";

    // ── 检测页面是否真正渲染完成 ──
    const checkPageReady = () => {
      // 检查主要内容区域是否有实际内容
      const mainEl = document.querySelector("main");
      if (mainEl && mainEl.textContent && mainEl.textContent.trim().length > 50) {
        pageReadyRef.current = true;
        return true;
      }
      // 检查 h1 或文章标题是否渲染
      const heading = document.querySelector("h1");
      if (heading && heading.textContent && heading.textContent.trim().length > 0) {
        pageReadyRef.current = true;
        return true;
      }
      return false;
    };

    // ── 进度动画 ──
    const MIN_DURATION = 2000; // 至少展示 2s
    const start = Date.now();

    const animateProgress = () => {
      const elapsed = Date.now() - start;

      // 页面已就绪 + 已过最少时间 → 冲 100%
      let pct;
      if (pageReadyRef.current && elapsed > MIN_DURATION) {
        pct = 100;
      } else {
        // 页面未就绪时，进度停在 85%
        pct = Math.min((elapsed / MIN_DURATION) * 85, 85);
      }
      setProgress(pct);

      if (pct >= 100 && !hasCompletedRef.current) {
        hasCompletedRef.current = true;
        setPhase("complete"); // READY

        setTimeout(() => {
          setPhase("sweeping"); // 白色扫屏
          setTimeout(() => {
            // 扫屏后直接隐藏，不经过黑屏
            document.body.style.overflow = "";
            setIsHidden(true);
            setTimeout(() => setIsVisible(false), 50);
          }, 1000); // 扫屏动画 0.8s + 停留 0.2s
        }, 500);
        return;
      }

      rafRef.current = requestAnimationFrame(animateProgress);
    };
    rafRef.current = requestAnimationFrame(animateProgress);

    // ── 轮询检测页面是否渲染完成 ──
    // MutatonObserver 监听 DOM 变化
    const observer = new MutationObserver(() => {
      checkPageReady();
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });

    // 同时每隔 500ms 轮询检查
    const pollTimer = setInterval(() => {
      checkPageReady();
    }, 500);

    // 兜底：最长 15s 强制结束
    const forceTimer = setTimeout(() => {
      pageReadyRef.current = true;
    }, 15000);

    // 初始检查一次
    checkPageReady();

    return () => {
      clearInterval(pollTimer);
      clearTimeout(forceTimer);
      observer.disconnect();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      document.body.style.overflow = "";
    };
  }, []);

  if (!isVisible) return null;

  return (
    <div
      className={`fixed inset-0 z-[99999] flex items-center justify-center bg-[#0f1419]`}
      style={{
        opacity: isHidden ? 0 : 1,
        transition: "opacity 0.3s ease",
        pointerEvents: isHidden ? "none" : "auto",
      }}
    >
      <div
        className="sweep-overlay"
        style={{
          position: "absolute",
          inset: 0,
          background: "var(--endspace-accent)",
          zIndex: 100,
          pointerEvents: "none",
          transform: phase === "sweeping" ? "translateX(0)" : "translateX(-100%)",
          transition: phase === "sweeping" ? "transform 0.8s ease-in-out" : "none",
        }}
      />

      {/* 左侧进度条 */}
      <div className="absolute left-0 top-0 h-full w-[8px] bg-white/10">
        <div
          className="absolute left-0 top-0 w-full transition-all duration-75"
          style={{
            height: `${progress}%`,
            background: "var(--endspace-accent)",
          }}
        />
      </div>

      {/* 中央内容 */}
      <div className="relative z-10 text-center" style={{ fontFamily: "'JetBrains Mono', 'Consolas', monospace" }}>
        <div className="mb-4 text-5xl font-bold tracking-[0.15em] text-white">
          {SITE_NAME}
        </div>
        <div className="mb-2 text-2xl font-bold tracking-wider" style={{ color: "var(--endspace-accent)" }}>
          {Math.floor(progress)}%
        </div>
        <div className="flex items-center justify-center gap-2">
          <span
            className="inline-block h-1.5 w-1.5 animate-pulse rounded-full"
            style={{ backgroundColor: "var(--endspace-accent)" }}
          />
          <span className="text-xs tracking-[0.2em] text-white/60">
            {phase === "sweeping" ? "LAUNCHING" : progress >= 100 ? "READY" : phase === "init" ? "INITIALIZING" : "LOADING"}
          </span>
        </div>
      </div>
    </div>
  );
}
