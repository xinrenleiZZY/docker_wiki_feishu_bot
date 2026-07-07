# HZX采购管理系统 - 群监控守护进程
FROM python:3.12-slim

WORKDIR /app

# 安装监控脚本依赖
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# 监控脚本需要 lark-oapi WebSocket 客户端
RUN pip install --no-cache-dir lark-oapi python-dotenv requests requests-toolbelt

# 复制所有项目文件（运行时从宿主机挂载覆盖）
# 实际运行文件通过 volume 挂载
COPY . .

CMD ["python", "record_product.py"]
