const API_BASE = process.env.API_BASE_URL || "http://localhost:7501";

async function fetchAPI<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    next: { revalidate: 5 },
  });
  if (!res.ok) {
    throw new Error(`API error: ${res.status} ${res.statusText}`);
  }
  return res.json();
}

export interface ReminderOverview {
  total_logs: number;
  total_sent: number;
  total_updated: number;
  today_logs: number;
}

export interface ScheduleRule {
  id: number;
  hour: number;
  minute: number;
  mode: string;
  name: string;
  enabled: boolean;
  day_of_week: string;
  day_of_week_label: string;
  cron_expr: string;
}

export interface PersonSetting {
  id: number;
  name: string;
  role: string;
  open_id: string;
  enabled: boolean;
  mode1: boolean;
  mode2: boolean;
  mode3: boolean;
  mode4: boolean;
}

export interface AbnormalReportItem {
  id: number;
  report_date: string;
  week_label: string;
  trigger_time: string;
  mode: string;
  total_count: number;
  overdue_count: number;
  no_reason_count: number;
  pending_count: number;
  sent_chats: number;
}

export interface AbnormalReportDetail extends AbnormalReportItem {
  summary: any;
}

export interface ReminderLog {
  id: number;
  trigger_time: string;
  mode: string;
  mode_name: string;
  status: string;
  total_records: number;
  active_tasks: number;
  sent_count: number;
  updated_count: number;
}

export interface PersonStats {
  name: string;
  role: string;
  total: number;
}

export interface DailyStats {
  date: string;
  count: number;
  sent: number;
}

// 产品部 API
export function getReminderOverview(): Promise<ReminderOverview> {
  return fetchAPI("/api/product/logs/stats/overview");
}
export function getScheduleRules(): Promise<ScheduleRule[]> {
  return fetchAPI("/api/product/schedules");
}
export function createSchedule(data: Partial<ScheduleRule>): Promise<{id: number; msg: string}> {
  return fetchAPI("/api/product/schedules", {method: "POST", body: JSON.stringify(data), headers: {"Content-Type": "application/json"}});
}
export function updateSchedule(id: number, data: Partial<ScheduleRule>): Promise<{msg: string}> {
  return fetchAPI(`/api/product/schedules/${id}`, {method: "PUT", body: JSON.stringify(data), headers: {"Content-Type": "application/json"}});
}
export function deleteSchedule(id: number): Promise<{msg: string}> {
  return fetchAPI(`/api/product/schedules/${id}`, {method: "DELETE"});
}
export function getPersons(): Promise<PersonSetting[]> {
  return fetchAPI("/api/product/reminders/persons");
}
export function createPerson(data: Partial<PersonSetting>): Promise<{id: number; msg: string}> {
  return fetchAPI("/api/product/reminders/persons", {method: "POST", body: JSON.stringify(data), headers: {"Content-Type": "application/json"}});
}
export function updatePerson(id: number, data: Partial<PersonSetting>): Promise<{msg: string}> {
  return fetchAPI(`/api/product/reminders/persons/${id}`, {method: "PUT", body: JSON.stringify(data), headers: {"Content-Type": "application/json"}});
}
export function deletePerson(id: number): Promise<{msg: string}> {
  return fetchAPI(`/api/product/reminders/persons/${id}`, {method: "DELETE"});
}
export function getReminderLogs(page = 1, pageSize = 20): Promise<{total: number; items: ReminderLog[]}> {
  return fetchAPI(`/api/product/logs?page=${page}&page_size=${pageSize}`);
}
export function getPersonStats(): Promise<PersonStats[]> {
  return fetchAPI("/api/product/logs/stats/by-person");
}
export function getDailyStats(days = 14): Promise<DailyStats[]> {
  return fetchAPI(`/api/product/logs/stats/daily?days=${days}`);
}
export function triggerReminder(mode: string, dryRun = false): Promise<any> {
  return fetchAPI(`/api/product/reminders/trigger?mode=${mode}&dry_run=${dryRun}`, {method: "POST"});
}

// 异常任务清单 API
export function getAbnormalReports(date?: string): Promise<AbnormalReportItem[]> {
  const q = date ? `?date=${date}` : "";
  return fetchAPI(`/api/product/abnormal/reports${q}`);
}
export function getAbnormalReportDetail(id: number): Promise<AbnormalReportDetail> {
  return fetchAPI(`/api/product/abnormal/reports/${id}`);
}
export function triggerAbnormalReport(dryRun = false): Promise<any> {
  return fetchAPI(`/api/product/abnormal/trigger?dry_run=${dryRun}`, {method: "POST"});
}
export function triggerMarkYellow(): Promise<any> {
  return fetchAPI("/api/product/abnormal/mark-yellow", {method: "POST"});
}
export function getAbnormalExportUrl(date?: string, reportId?: number): string {
  const params = new URLSearchParams();
  if (date) params.set("date", date);
  if (reportId) params.set("report_id", String(reportId));
  const q = params.toString();
  return `${API_BASE}/api/product/abnormal/export${q ? `?${q}` : ""}`;
}

export { fetchAPI, API_BASE };
