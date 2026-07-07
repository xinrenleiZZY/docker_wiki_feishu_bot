"""诊断飞书电子表格数据状态"""
import sys, json
sys.path.insert(0, '/app')
from feishu_client import FeishuClient

WIKI = 'S2cMwtohQipN6ukpt4OcdoNCncg'
client = FeishuClient()
sp_token, _ = client.resolve_wiki_sheet(WIKI)
meta = client.get_sheet_meta(sp_token)
sheets = meta.get('data', {}).get('sheets', [])

print('=== 所有工作表 ===')
for s in sheets:
    title = s['title']
    sid = s['sheetId']
    rc = s.get('rowCount', 0)
    cc = s.get('columnCount', 0)
    print(f'  标题="{title}"  sheetId={sid}  rowCount={rc}  colCount={cc}')

print()
print('=== 工作表「产品」数据 ===')
for s in sheets:
    if s['title'] == '产品':
        sid = s['sheetId']
        vals = client.get_sheet_values(sp_token, sid, 'A1:D20')
        for i, row in enumerate(vals):
            has = any(str(c).strip() for c in row if c)
            if has:
                print(f'  行{i+1}: {row}')
            else:
                print(f'  行{i+1}: (空)')
        break

print()
print('=== 检查 cg_wiki_sheet.json ===')
try:
    with open('/app/cg_wiki_sheet.json', 'r', encoding='utf-8') as f:
        j = json.load(f)
    rows = j.get('data', {}).get('rows', [])
    print(f'  JSON中数据行数: {len(rows)}')
    for i, r in enumerate(rows[:10]):
        print(f'  [{i}] {r}')
except Exception as e:
    print(f'  读取失败: {e}')
