# ESP32-P4 WorkBuddy Bridge

ESP32-P4 GPIO7 按键 → 浏览器天气查询，支持 WorkBuddy MCP 集成。

## 结构
```
├── firmware/          # ESP32 固件 (ESP-IDF v5.5.4, esp32p4)
└── bridge/            # PC 端 MCP Server (Node.js)
```

## 硬件
- ESP32-P4 开发板
- GPIO7 → 按键 → GND（上拉输入）
- USB Serial JTAG (COM3) + USB OTG (COM12)

## 快速开始

### 1. 固件
```bash
cd firmware
idf.py set-target esp32p4
idf.py build
idf.py -p COM3 flash
```

### 2. MCP Server
```bash
cd bridge
npm install && npm run compile
node out/standalone-mcp.js
```

### 3. WorkBuddy (可选)
MCP 配置添加:
```json
{ "esp32-bridge": { "command": "node", "args": ["bridge/out/standalone-mcp.js"] } }
```
然后说"检查事件"查看 AI 执行链路。

## 流程
```
按键 → ESP32 (printf+CDC) → standalone-mcp.js (COM12) → 百度天气
                                                  ↘ WorkBuddy "检查事件" → AI 链路展示
```
