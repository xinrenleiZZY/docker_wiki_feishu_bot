"use client";

import { useCallback, useEffect, useState } from "react";

interface StatusData {
  running: boolean;
  stopped: boolean;
  last_heartbeat: string;
}

export default function MonitorControl() {
  const [status, setStatus] = useState<StatusData | null>(null);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [message, setMessage] = useState("");

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/monitor/status");
      const data = await res.json();
      setStatus(data);
    } catch {
      setStatus({ running: false, stopped: false, last_heartbeat: "" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
    const timer = setInterval(fetchStatus, 10000);
    return () => clearInterval(timer);
  }, [fetchStatus]);

  const doAction = useCallback(async (action: "start" | "stop") => {
    setActing(true);
    setMessage("");
    try {
      const res = await fetch("/api/monitor/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      setMessage(data.message || (res.ok ? "操作成功" : "操作失败"));
      // 延迟刷新状态
      setTimeout(fetchStatus, 3000);
    } catch {
      setMessage("网络错误");
    } finally {
      setActing(false);
    }
  }, [fetchStatus]);

  if (loading) {
    return (
      <div className="flex items-center gap-3">
        <div className="w-3 h-3 rounded-full bg-gray-400 animate-pulse" />
        <span className="text-sm" style={{ color: "var(--text-tertiary)" }}>检测监控状态...</span>
      </div>
    );
  }

  const isRunning = status?.running ?? false;
  const isStopped = status?.stopped ?? false;

  return (
    <div className="hzx-card">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          {/* 状态指示灯 */}
          <span className="relative flex h-3 w-3">
            {isRunning ? (
              <>
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75" style={{ backgroundColor: "var(--accent-green)" }} />
                <span className="relative inline-flex rounded-full h-3 w-3" style={{ backgroundColor: "var(--accent-green)" }} />
              </>
            ) : (
              <span className="relative inline-flex rounded-full h-3 w-3" style={{ backgroundColor: "var(--text-tertiary)" }} />
            )}
          </span>
          <div>
            <span className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>
              群监控守护进程
            </span>
            <span className="text-xs ml-2" style={{ color: isRunning ? "var(--accent-green)" : "var(--text-tertiary)" }}>
              {isRunning ? "运行中" : isStopped ? "已停止" : "未启动"}
            </span>
          </div>
          {status?.last_heartbeat && (
            <span className="text-xs" style={{ color: "var(--text-tertiary)" }}>
              心跳: {status.last_heartbeat.split(" ")[1]}
            </span>
          )}
        </div>

        <div className="flex gap-2">
          {isRunning ? (
            <button
              onClick={() => doAction("stop")}
              disabled={acting}
              className="px-4 py-1.5 rounded-lg text-sm font-medium text-white transition-opacity disabled:opacity-50"
              style={{ backgroundColor: "var(--accent-red)" }}
            >
              {acting ? "执行中..." : "停止监控"}
            </button>
          ) : (
            <button
              onClick={() => doAction("start")}
              disabled={acting}
              className="px-4 py-1.5 rounded-lg text-sm font-medium text-white transition-opacity disabled:opacity-50"
              style={{ backgroundColor: "var(--accent-green)" }}
            >
              {acting ? "执行中..." : "启动监控"}
            </button>
          )}
        </div>
      </div>

      {message && (
        <div
          className="mt-3 px-3 py-2 rounded-lg text-xs"
          style={{
            backgroundColor: message.includes("成功") || message.includes("已发送")
              ? "rgba(63,185,80,0.15)"
              : "rgba(248,81,73,0.15)",
            color: message.includes("成功") || message.includes("已发送")
              ? "var(--accent-green)"
              : "var(--accent-red)",
          }}
        >
          {message}
        </div>
      )}
    </div>
  );
}
