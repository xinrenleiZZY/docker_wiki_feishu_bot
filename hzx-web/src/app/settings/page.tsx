"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

interface Settings {
  theme?: string;
  err_report?: boolean;
  err_email?: string;
  [key: string]: unknown;
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errEmail, setErrEmail] = useState("");
  const [errReport, setErrReport] = useState(false);
  const [message, setMessage] = useState("");

  // 监控发送人配置
  const [monitorLoading, setMonitorLoading] = useState(true);
  const [monitorSaving, setMonitorSaving] = useState(false);
  const [botUserId, setBotUserId] = useState("");
  const [gjpUserId, setGjpUserId] = useState("");

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((data: Settings) => {
        setSettings(data);
        setErrEmail(data.err_email || "");
        setErrReport(data.err_report || false);
      })
      .catch(() => setMessage("加载设置失败"))
      .finally(() => setLoading(false));

    fetch("/api/settings/monitor")
      .then((r) => r.json())
      .then((data) => {
        setBotUserId(data.bot_user_id || "");
        setGjpUserId(data.gjp_user_id || "");
      })
      .catch(() => {})
      .finally(() => setMonitorLoading(false));
  }, []);

  const saveSettings = useCallback(async () => {
    setSaving(true);
    setMessage("");
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ err_email: errEmail, err_report: errReport }),
      });
      if (res.ok) {
        setMessage("设置已保存");
        setTimeout(() => setMessage(""), 3000);
      } else {
        setMessage("保存失败");
      }
    } catch {
      setMessage("网络错误");
    } finally {
      setSaving(false);
    }
  }, [errEmail, errReport]);

  const saveMonitorSettings = useCallback(async () => {
    setMonitorSaving(true);
    setMessage("");
    try {
      const res = await fetch("/api/settings/monitor", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bot_user_id: botUserId, gjp_user_id: gjpUserId }),
      });
      const data = await res.json();
      if (res.ok) {
        setMessage("监控配置已保存，重启监控服务后生效");
        setTimeout(() => setMessage(""), 4000);
      } else {
        setMessage(data.message || "保存失败");
      }
    } catch {
      setMessage("网络错误");
    } finally {
      setMonitorSaving(false);
    }
  }, [botUserId, gjpUserId]);

  if (loading) {
    return (
      <div className="text-center py-12" style={{ color: "var(--text-secondary)" }}>
        加载中...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold" style={{ color: "var(--text-primary)" }}>
          ⚙️ 设置
        </h1>
        <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>
          系统配置管理
        </p>
      </div>

      {message && (
        <div
          className="rounded-lg px-4 py-2 text-sm"
          style={{
            backgroundColor: message.includes("成功")
              ? "rgba(63,185,80,0.15)"
              : "rgba(248,81,73,0.15)",
            color: message.includes("成功")
              ? "var(--accent-green)"
              : "var(--accent-red)",
          }}
        >
          {message}
        </div>
      )}

      {/* 部门配置入口 */}
      <div
        className="rounded-xl p-6"
        style={{
          backgroundColor: "var(--card-bg)",
          border: "1px solid var(--border-color)",
          boxShadow: "var(--card-shadow)",
        }}
      >
        <h2 className="text-sm font-semibold mb-4" style={{ color: "var(--text-primary)" }}>
          🏢 部门配置
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { href: "/settings#procurement", label: "采购部配置", icon: "🏭", desc: "群监控发送人设置" },
            { href: "/product/persons", label: "产品部配置", icon: "📦", desc: "人员管理与提醒设置" },
            { href: "/product/schedules", label: "运营部配置", icon: "⚙️", desc: "定时任务规则" },
            { href: "/hr", label: "人事部配置", icon: "👥", desc: "功能开发中" },
          ].map((dept) => (
            <Link
              key={dept.href}
              href={dept.href}
              className="rounded-lg p-4 transition-all hover:opacity-80"
              style={{
                backgroundColor: "var(--bg-secondary)",
                border: "1px solid var(--border-color)",
              }}
            >
              <div className="text-2xl mb-2">{dept.icon}</div>
              <div className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>
                {dept.label}
              </div>
              <div className="text-xs mt-1" style={{ color: "var(--text-tertiary)" }}>
                {dept.desc}
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* 群监控发送人配置 */}
      <div
        className="rounded-xl p-6"
        style={{
          backgroundColor: "var(--card-bg)",
          border: "1px solid var(--border-color)",
          boxShadow: "var(--card-shadow)",
        }}
      >
        <h2 className="text-sm font-semibold mb-4" style={{ color: "var(--text-primary)" }}>
          📡 群监控发送人配置
        </h2>
        <div className="space-y-4">
          <div>
            <label className="block text-sm mb-1" style={{ color: "var(--text-secondary)" }}>
              机器人 open_id (BOT_USER_ID)
            </label>
            <input
              type="text"
              value={botUserId}
              onChange={(e) => setBotUserId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm outline-none transition-colors focus:ring-2 font-mono text-xs"
              style={{
                backgroundColor: "var(--bg-secondary)",
                border: "1px solid var(--border-color)",
                color: "var(--text-primary)",
              }}
              placeholder="ou_e74a526ec3d8eca74236a24b1b5ef396"
            />
            <p className="text-xs mt-1" style={{ color: "var(--text-tertiary)" }}>用于判断 @机器人 消息，需要与飞书机器人 open_id 一致</p>
          </div>
          <div>
            <label className="block text-sm mb-1" style={{ color: "var(--text-secondary)" }}>
              接收人 open_id (GJP_USER_ID)
            </label>
            <input
              type="text"
              value={gjpUserId}
              onChange={(e) => setGjpUserId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm outline-none transition-colors focus:ring-2 font-mono text-xs"
              style={{
                backgroundColor: "var(--bg-secondary)",
                border: "1px solid var(--border-color)",
                color: "var(--text-primary)",
              }}
              placeholder="空则不发送文件"
            />
            <p className="text-xs mt-1" style={{ color: "var(--text-tertiary)" }}>群监控处理完成后，将 xlsx 文件私聊发送给此用户（open_id）</p>
          </div>
          <button
            onClick={saveMonitorSettings}
            disabled={monitorSaving}
            className="px-4 py-2 rounded-lg text-sm font-medium text-white transition-opacity disabled:opacity-50"
            style={{ backgroundColor: "var(--accent-green)" }}
          >
            {monitorSaving ? "保存中..." : "保存发送人配置"}
          </button>
        </div>
      </div>

      {/* Error report settings */}
      <div
        className="rounded-xl p-6"
        style={{
          backgroundColor: "var(--card-bg)",
          border: "1px solid var(--border-color)",
          boxShadow: "var(--card-shadow)",
        }}
      >
        <h2 className="text-sm font-semibold mb-4" style={{ color: "var(--text-primary)" }}>
          错误报告
        </h2>
        <div className="space-y-4">
          <label className="flex items-center justify-between">
            <span className="text-sm" style={{ color: "var(--text-secondary)" }}>
              错误时自动发送报告
            </span>
            <button
              onClick={() => setErrReport(!errReport)}
              className={`relative w-10 h-5 rounded-full transition-colors ${
                errReport ? "bg-green-500" : "bg-gray-400"
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition-transform ${
                  errReport ? "translate-x-5" : ""
                }`}
              />
            </button>
          </label>
          <div>
            <label className="block text-sm mb-1" style={{ color: "var(--text-secondary)" }}>
              收件邮箱
            </label>
            <input
              type="email"
              value={errEmail}
              onChange={(e) => setErrEmail(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm outline-none transition-colors focus:ring-2"
              style={{
                backgroundColor: "var(--bg-secondary)",
                border: "1px solid var(--border-color)",
                color: "var(--text-primary)",
              }}
              placeholder="receipt@example.com"
            />
          </div>
          <button
            onClick={saveSettings}
            disabled={saving}
            className="px-4 py-2 rounded-lg text-sm font-medium text-white transition-opacity disabled:opacity-50"
            style={{ backgroundColor: "var(--accent-blue)" }}
          >
            {saving ? "保存中..." : "保存设置"}
          </button>
        </div>
      </div>

      {/* App info */}
      <div
        className="rounded-xl p-6"
        style={{
          backgroundColor: "var(--card-bg)",
          border: "1px solid var(--border-color)",
          boxShadow: "var(--card-shadow)",
        }}
      >
        <h2 className="text-sm font-semibold mb-4" style={{ color: "var(--text-primary)" }}>
          应用信息
        </h2>
        <dl className="space-y-2 text-sm">
          {[
            ["应用名称", "HZX采购管理系统"],
            ["版本", "V4.0.0"],
            ["开发人", "IT-钟"],
            ["联系电话", "18072740843"],
          ].map(([k, v]) => (
            <div key={k} className="flex gap-4">
              <dt className="w-20 shrink-0" style={{ color: "var(--text-secondary)" }}>
                {k}
              </dt>
              <dd style={{ color: "var(--text-primary)" }}>{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
