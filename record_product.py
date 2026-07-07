"""
飞书群消息监听 - 提取 @机器人 + "记录品名：" 的消息
自动查领星补全 SKU / 产品类型，合并到云文档

流程:
  1. 收到群消息 → 解析品名 + 价格
  2. 调用领星 API 查询 SKU 和 is_combo
  3. 读取飞书电子表格现有数据
  4. 按品名合并（更新已有行，追加新行）
  5. 写入 cg_wiki_sheet.json
  6. 调用 import_cg_work.py 导入云文档

用法:
    pip install lark-oapi
    python record_product.py
"""

import json
import os
import re
import subprocess
import sys
from datetime import datetime

from dotenv import load_dotenv
from lark_oapi import EventDispatcherHandler, LogLevel
from lark_oapi.api.im.v1.model.p2_im_message_receive_v1 import P2ImMessageReceiveV1
from lark_oapi.ws import Client as WSClient

from feishu_api_bot import send_text, upload_file, send_file
from feishu_client import FeishuClient
from scrape_lingxing import load_config as load_lx_config, search_product

load_dotenv()

APP_ID = os.getenv("FEISHU_APP_ID", "")
APP_SECRET = os.getenv("FEISHU_APP_SECRET", "")

# 从 settings.json 读取发送人 ID（Web 设置页可配置）
_settings_path = os.path.join(os.path.dirname(__file__), "HZX-应用框架", "settings.json")
try:
    with open(_settings_path, "r", encoding="utf-8") as _f:
        _saved = json.load(_f)
except Exception:
    _saved = {}
BOT_USER_ID = _saved.get("bot_user_id", os.getenv("BOT_USER_ID", "ou_e74a526ec3d8eca74236a24b1b5ef396"))
GJP_USER_ID = _saved.get("gjp_user_id", os.getenv("GJP_USER_ID", "ou_ef0c9fc904f967e047e37ac90a5ea399"))
WIKI_NODE_TOKEN = "S2cMwtohQipN6ukpt4OcdoNCncg"
JSON_PATH = os.path.join(os.path.dirname(__file__), "cg_wiki_sheet.json")
HEADERS = ["*SKU", "品名", "产品类型", "单位加工费"]

# 群聊白名单（只处理这些群的消息）
ALLOWED_CHAT_IDS = {
    "oc_f57489fe7119d84bcb45567432bb8ae7",   # 测试群
    "oc_3a541bc4d7dad80f7834195eb4c7b19d",   # 亚马逊财务费用群
}

# 守护进程控制文件
_HEARTBEAT_FILE = os.path.join(os.path.dirname(__file__), ".monitor_heartbeat")
_STOP_FILE = os.path.join(os.path.dirname(__file__), ".monitor_stop")

import threading as _threading

# ===== 详细运行日志（按天轮转，Web UI 可查看） =====
_LOG_DIR = os.path.join(os.path.dirname(__file__), "log")

def _daily_log_path() -> str:
    """返回今天的日志文件路径：log/monitor_detail_YYYYMMDD.log"""
    today = datetime.now().strftime("%Y%m%d")
    try:
        os.makedirs(_LOG_DIR, exist_ok=True)
    except Exception:
        pass
    return os.path.join(_LOG_DIR, f"monitor_detail_{today}.log")

def log(msg: str):
    """写日志到文件 + stdout（docker logs 可见）"""
    print(f"[LOG] {msg}", flush=True)
    try:
        ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        log_path = _daily_log_path()
        with open(log_path, "a", encoding="utf-8") as f:
            f.write(f"[{ts}] {msg}\n")
    except Exception:
        pass


def _heartbeat_loop():
    """后台线程：每 30 秒写入心跳文件"""
    while True:
        try:
            with open(_HEARTBEAT_FILE, "w") as f:
                f.write(datetime.now().strftime("%Y-%m-%d %H:%M:%S"))
        except Exception:
            pass
        # 检查是否需要停止
        if os.path.exists(_STOP_FILE):
            write_monitor_log({"type": "daemon_stop", "chat_id": "system", "msg": "收到停止信号，退出"})
            try:
                os.remove(_HEARTBEAT_FILE)
            except Exception:
                pass
            os._exit(0)
        _threading.Event().wait(30)

# 已处理 message_id 持久化文件，防止重启后重复处理旧消息
_PROCESSED_FILE = os.path.join(os.path.dirname(__file__), ".processed_ids.json")

# 监控日志文件（JSON Lines，供 Web Dashboard 读取）
MONITOR_LOG = os.path.join(os.path.dirname(__file__), "monitor_logs.jsonl")

def write_monitor_log(entry: dict):
    """写入一条监控日志到 JSON Lines 文件"""
    try:
        entry["_ts"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        with open(MONITOR_LOG, "a", encoding="utf-8") as f:
            f.write(json.dumps(entry, ensure_ascii=False) + "\n")
        try:
            with open(MONITOR_LOG, "r", encoding="utf-8") as f:
                lines = f.readlines()
            if len(lines) > 500:
                with open(MONITOR_LOG, "w", encoding="utf-8") as f:
                    f.writelines(lines[-500:])
        except Exception:
            pass
    except Exception:
        pass

def _load_processed() -> set:
    if os.path.exists(_PROCESSED_FILE):
        try:
            with open(_PROCESSED_FILE, "r") as f:
                return set(json.load(f))
        except Exception:
            pass
    return set()

def _save_processed(ids: set):
    try:
        with open(_PROCESSED_FILE, "w") as f:
            json.dump(list(ids), f)
    except Exception:
        pass

_processed = _load_processed()
lx_config = None
lx_ready = False


def get_product_type(is_combo: int) -> str:
    return "组合产品" if is_combo == 1 else "普通产品"


def read_existing_sheet() -> list[list]:
    """读取飞书电子表格现有数据行"""
    client = FeishuClient()
    try:
        spreadsheet_token, _ = client.resolve_wiki_sheet(WIKI_NODE_TOKEN)
        meta = client.get_sheet_meta(spreadsheet_token)
        sheets = meta.get("data", {}).get("sheets", [])
        target = None
        for sh in sheets:
            if sh["title"] == "产品":
                target = sh
                break
        if not target:
            log("  [WARN] 未找到工作表「产品」，视为空表")
            return []

        sheet_id = target["sheetId"]
        row_c = target.get("rowCount", 200)
        col_letter = "D"
        values = client.get_sheet_values(spreadsheet_token, sheet_id, f"A1:{col_letter}{row_c}")
        return values[1:] if values else []
    except Exception as e:
        log(f"  [WARN] 读取现有数据失败: {e}")
        return []


def send_csv_to_gjp():
    """调用 download_wiki.py 下载 xlsx 并发送给 GJP_USER_ID"""
    if not GJP_USER_ID:
        log("  [SKIP] 未配置 GJP_USER_ID，跳过发送文件")
        write_monitor_log({"type": "send_skip", "chat_id": "system", "msg": "未配置 GJP_USER_ID，跳过发送文件"})
        return

    script_dir = os.path.dirname(__file__)
    download_script = os.path.join(script_dir, "download_wiki.py")

    log("  正在下载 CSV...")
    result = subprocess.run(
        [sys.executable, download_script, WIKI_NODE_TOKEN],
        capture_output=True, text=True, cwd=script_dir,
    )
    for line in result.stdout.strip().split("\n"):
        line = line.strip()
        if line:
            log(f"    {line}")
    if result.stderr:
        log(f"    [STDERR] {result.stderr}")
    if result.returncode != 0:
        msg = f"下载 xlsx 失败: {result.stderr or result.stdout or '未知错误'}"
        log(f"  [ERR] {msg}")
        write_monitor_log({"type": "send_error", "chat_id": "system", "msg": msg})
        return

    # 解析输出的文件路径（从 download_wiki 输出中提取重命名后的路径）
    xlsx_path = None
    for line in result.stdout.strip().split("\n"):
        if "重命名" in line and ".xlsx" in line:
            m = re.search(r"→ (.+\.xlsx)", line)
            if m:
                xlsx_path = m.group(1).strip()
                break
    if not xlsx_path:
        for line in result.stdout.strip().split("\n"):
            if "已下载" in line and ".xlsx" in line:
                m = re.search(r"→ (.+\.xlsx)", line)
                if m:
                    xlsx_path = m.group(1).strip()
                    break

    if not xlsx_path or not os.path.exists(xlsx_path):
        msg = "未找到下载的 xlsx 文件"
        log(f"  [ERR] {msg}")
        write_monitor_log({"type": "send_error", "chat_id": "system", "msg": msg})
        return

    log(f"  找到 xlsx: {xlsx_path}")

    success, file_key = upload_file(xlsx_path, app_id=APP_ID, app_secret=APP_SECRET)
    if not success:
        msg = f"上传文件失败: {file_key}"
        log(f"  [ERR] {msg}")
        write_monitor_log({"type": "send_error", "chat_id": "system", "msg": msg})
        return
    log(f"  上传成功, file_key: {file_key}")

    success, msg = send_file(GJP_USER_ID, file_key, app_id=APP_ID, app_secret=APP_SECRET)
    if success:
        log(f"  [OK] 已发送 xlsx 给 {GJP_USER_ID}")
        write_monitor_log({"type": "send_ok", "chat_id": "system", "msg": f"已发送 xlsx 给 {GJP_USER_ID}", "file_key": file_key})
        log("=" * 50)
        log(f"  ✅✅✅ 发送文件成功 → GJP_USER_ID: {GJP_USER_ID}")
        log(f"  ✅✅✅ file_key: {file_key}")
        log("=" * 50)
    else:
        log(f"  [ERR] 发送文件失败: {msg}")
        write_monitor_log({"type": "send_error", "chat_id": "system", "msg": f"发送文件失败: {msg}"})

    try:
        os.remove(xlsx_path)
        log(f"  [OK] 已删除临时文件: {xlsx_path}")
    except Exception as e:
        log(f"  [WARN] 删除临时文件失败: {e}")


def merge_and_save(items_with_sku: list[dict], chat_id: str):
    """全量替换：只用本次消息的数据写入云文档（清除旧数据）"""
    log("=" * 50)
    log("开始 merge_and_save（全量覆盖模式）...")

    # 本次消息的数据行
    new_rows = []
    for item in items_with_sku:
        new_rows.append([
            item.get("sku", ""),
            item["product_name"],
            get_product_type(item.get("is_combo", 0)),
            item.get("unit_price", ""),
        ])

    log(f"  本次数据: {len(new_rows)} 行")

    # 直接写入 JSON（只保留本次数据，不合并旧数据）
    payload = {
        "name": "产品",
        "type": "sheet",
        "data": {
            "headers": HEADERS,
            "rows": new_rows,
        },
    }
    with open(JSON_PATH, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=4)
    log(f"  写入 cg_wiki_sheet.json: {len(new_rows)} 行（全量覆盖）")

    # 调用 import_cg_work.py
    log("  正在导入云文档...")
    script_dir = os.path.dirname(__file__)
    result = subprocess.run(
        [sys.executable, os.path.join(script_dir, "import_cg_work.py")],
        capture_output=True, text=True, cwd=script_dir,
    )
    for line in result.stdout.strip().split("\n"):
        line = line.strip()
        if line:
            log(f"    {line}")
    if result.stderr:
        log(f"    [STDERR] {result.stderr}")
    if result.returncode != 0:
        log(f"  [ERR] 云文档导入失败 (returncode={result.returncode}): {result.stderr or result.stdout}")
        write_monitor_log({"type": "import_error", "chat_id": chat_id,
                          "msg": f"云文档导入失败: {result.stderr or result.stdout or '未知错误'}"})
        return

    log("  [OK] 云文档导入成功")
    write_monitor_log({
        "type": "import_ok",
        "chat_id": chat_id,
        "msg": f"云文档导入成功",
    })

    # 立即回复群消息（不依赖后续文件发送是否成功）
    matched_count = sum(1 for it in items_with_sku if it.get("sku"))
    send_text(chat_id, f"✅ 完成！已处理 {len(items_with_sku)} 条数据并更新到云文档（匹配 {matched_count} 条）",
              app_id=APP_ID, app_secret=APP_SECRET)

    # 下载 xlsx 并发送给 GJP_USER_ID（后台异步执行，不阻塞主流程）
    log("  [STEP] >>> 启动后台线程 send_csv_to_gjp()")
    t = _threading.Thread(target=_safe_send_csv, daemon=False, name="send-csv")
    t.start()
    log("  [STEP] <<< 后台线程已启动，主流程继续")


def _safe_send_csv():
    """在线程中安全执行 send_csv_to_gjp，确保日志可见"""
    try:
        send_csv_to_gjp()
        log("  [STEP] <<< 后台线程 send_csv_to_gjp() 执行完毕")
    except Exception as e:
        log(f"  [ERR] 后台线程 send_csv_to_gjp() 异常: {e}")


def process_items(items: list[dict], chat_id: str):
    """处理提取到的品名列表：查领星 → 合并 → 导入"""
    global lx_config, lx_ready
    if not items:
        return

    # 初始化领星配置
    if not lx_ready:
        try:
            lx_config = load_lx_config()
            lx_ready = True
        except Exception as e:
            log(f"  [ERR] 领星登录失败: {e}")
            send_text(chat_id, "❌ 领星登录过期，请重新登录后重试",
                      app_id=APP_ID, app_secret=APP_SECRET)
            return

    # 逐个查询 SKU
    items_with_sku = []
    for item in items:
        name = item["product_name"]
        try:
            results = search_product(lx_config, name)
        except SystemExit:
            log(f"  [ERR] 领星查询进程退出（sys.exit），可能是登录过期或找不到页面")
            send_text(chat_id, "❌ 领星查询失败（登录可能过期），请重新登录", app_id=APP_ID, app_secret=APP_SECRET)
            return
        except Exception as e:
            log(f"  [ERR] 领星查询异常: {e}")
            continue
        matched = None
        for r in results:
            if r["product_name"] == name:
                matched = r
                break
        if matched:
            items_with_sku.append({
                "product_name": name,
                "sku": matched["sku"],
                "is_combo": matched["is_combo"],
                "unit_price": item.get("unit_price", ""),
            })
            log(f"  ✓ {name} → SKU: {matched['sku']}, combo: {matched['is_combo']}")
        else:
            items_with_sku.append({
                "product_name": name,
                "sku": "",
                "is_combo": 0,
                "unit_price": item.get("unit_price", ""),
            })
            log(f"  ⚠ {name} → 未在领星找到")

    # 合并并导入
    merge_and_save(items_with_sku, chat_id)

    # 记录处理完成日志
    matched = sum(1 for it in items_with_sku if it.get("sku"))
    write_monitor_log({
        "type": "process_complete",
        "chat_id": chat_id,
        "total": len(items_with_sku),
        "matched": matched,
        "unmatched": len(items_with_sku) - matched,
        "items": items_with_sku,
    })


def on_message_receive(event: P2ImMessageReceiveV1):
    data = event.event
    if not data or not data.message:
        return

    msg = data.message
    sender = data.sender
    chat_type = msg.chat_type or ""
    content_raw = msg.content or ""
    mentions = msg.mentions or []
    msg_id = msg.message_id or ""
    chat_id = msg.chat_id or ""

    if chat_type != "group":
        return
    if chat_id not in ALLOWED_CHAT_IDS:
        log(f"  [SKIP] 群 {chat_id} 不在白名单中")
        return
    if msg_id in _processed:
        log(f"  [SKIP] 已处理过, msg_id={msg_id[:20]}...")
        return
    _processed.add(msg_id)
    _save_processed(_processed)
    if len(_processed) > 2000:
        _processed.clear()

    is_at_bot = any(True for m in mentions if m.id and m.id.open_id == BOT_USER_ID)
    if not is_at_bot:
        return

    content_text = ""
    try:
        content = json.loads(content_raw) if content_raw else {}
        content_text = content.get("text", "") if isinstance(content, dict) else content_raw
    except (json.JSONDecodeError, TypeError):
        content_text = content_raw

    clean_text = re.sub(r'<at[^>]*>.*?</at>', '', content_text).strip()
    clean_text = re.sub(r'@_user_\d+', '', clean_text).strip()

    if "记录品名：" not in clean_text:
        return

    sender_id = sender.sender_id.open_id if sender and sender.sender_id else ""
    now = datetime.now().strftime("%H:%M:%S")

    text_after = clean_text.split("记录品名：", 1)[1].strip()
    lines = text_after.strip().split("\n")
    items = []
    for line in lines:
        line = line.strip()
        if not line:
            continue
        # 从行尾提取价格（支持 1.2、(0.75)、0.65、空格或制表符分隔）
        price_match = re.search(r"([+-]?\d+\.?\d*|\(\d+\.?\d*\))\s*$", line)
        if price_match:
            unit_price = price_match.group(1)
            product_name = line[:price_match.start()].strip()
        else:
            unit_price = ""
            product_name = line
        items.append({"product_name": product_name, "unit_price": unit_price})

    log(f"[{now}] {'='*60}")
    log(f"  发送者: {sender_id}")
    log(f"  品名数: {len(items)}")
    for it in items:
        log(f"    - {it['product_name']}  ({it['unit_price']})")

    write_monitor_log({
        "type": "message_received",
        "chat_id": chat_id,
        "sender_id": sender_id,
        "msg_id": msg_id,
        "product_count": len(items),
        "products": [{"name": it["product_name"], "price": it["unit_price"]} for it in items],
    })

    send_text(chat_id, "收到！正在查询领星并更新云文档...",
              app_id=APP_ID, app_secret=APP_SECRET)

    try:
        process_items(items, chat_id)
        log(f"[{now}] 全部处理完成")
    except Exception as e:
        import traceback
        tb = traceback.format_exc()
        log(f"[{now}] ❌❌❌ process_items 异常: {e}")
        for line in tb.split("\n"):
            log(f"    {line}")
        write_monitor_log({
            "type": "process_error",
            "chat_id": chat_id,
            "msg": f"process_items 异常: {e}",
        })
        try:
            send_text(chat_id, f"❌ 处理失败: {e}", app_id=APP_ID, app_secret=APP_SECRET)
        except Exception:
            pass

    log("=" * 60)


def main():
    log("=" * 60)
    log("飞书群消息监听启动")
    log(f"APP_ID: {APP_ID[:20]}...")
    log(f"BOT_USER_ID: {BOT_USER_ID}")
    log(f"GJP_USER_ID: {GJP_USER_ID}")
    log("流程: 收到记录品名 → 查领星 → 合并 → 更新云文档\n")

    if os.path.exists(_STOP_FILE):
        try:
            os.remove(_STOP_FILE)
        except Exception:
            pass

    t = _threading.Thread(target=_heartbeat_loop, daemon=True)
    t.start()
    log("  心跳线程已启动\n")

    handler = (
        EventDispatcherHandler.builder("", "")
        .register_p2_im_message_receive_v1(on_message_receive)
        .build()
    )
    cli = WSClient(APP_ID, APP_SECRET, event_handler=handler, log_level=LogLevel.INFO)

    write_monitor_log({"type": "daemon_start", "chat_id": "system", "msg": "群监控守护进程启动"})

    try:
        cli.start()
    except KeyboardInterrupt:
        log("\n  已退出")


if __name__ == "__main__":
    main()
