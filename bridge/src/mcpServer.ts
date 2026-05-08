import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
    CallToolRequestSchema,
    ListToolsRequestSchema,
    ListResourcesRequestSchema,
    ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { spawn } from 'child_process';

function openUrl(url: string): void {
    const child = spawn('cmd', ['/c', 'start', '', url], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
    });
    child.unref();
}

interface ButtonEvent {
    button: string;
    action: string;
    timestamp: number;
}

export class McpServer {
    private server: Server;
    private lastEvent: ButtonEvent | null = null;

    constructor() {
        this.server = new Server(
            { name: 'esp32-pc-bridge', version: '0.2.0' },
            { capabilities: { tools: {}, resources: {}, logging: {} } }
        );
        this.setupHandlers();
    }

    private setupHandlers(): void {
        // ---- Tools ----
        this.server.setRequestHandler(ListToolsRequestSchema, async () => ({
            tools: [
                {
                    name: 'get_last_event',
                    description:
                        'Get the latest ESP32 button event. Returns the event details or null if no event pending. Call this FIRST when asked to check for button presses.',
                    inputSchema: { type: 'object', properties: {} },
                },
                {
                    name: 'open_browser',
                    description: 'Open browser with a URL',
                    inputSchema: {
                        type: 'object',
                        properties: {
                            url: { type: 'string' },
                        },
                        required: ['url'],
                    },
                },
                {
                    name: 'search_weather',
                    description:
                        'Open Baidu weather search in browser',
                    inputSchema: {
                        type: 'object',
                        properties: {
                            location: {
                                type: 'string',
                                description: 'City name, e.g. 北京',
                            },
                        },
                    },
                },
                {
                    name: 'clear_event',
                    description:
                        'Clear the cached button event after processing',
                    inputSchema: { type: 'object', properties: {} },
                },
            ],
        }));

        this.server.setRequestHandler(
            CallToolRequestSchema,
            async (request) => {
                const { name, arguments: args } = request.params;
                switch (name) {
                    case 'get_last_event': {
                        const ev = this.lastEvent;
                        return {
                            content: [
                                {
                                    type: 'text',
                                    text: ev
                                        ? `🎛️ 检测到按键事件！\n📋 按键: ${ev.button}\n📋 动作: ${ev.action}\n⏰ 时间: ${new Date(ev.timestamp).toLocaleString()}\n\n请立即调用 search_weather 工具查询天气，然后用 clear_event 清除事件。`
                                        : '当前无待处理按键事件。',
                                },
                            ],
                        };
                    }
                    case 'open_browser':
                        openUrl((args as any).url);
                        return {
                            content: [{ type: 'text', text: 'OK' }],
                        };
                    case 'search_weather': {
                        const loc = ((args as any).location as string) || '';
                        const q = encodeURIComponent(
                            loc ? `${loc} 天气` : '天气'
                        );
                        const url = `https://www.baidu.com/s?wd=${q}`;
                        openUrl(url);
                        return {
                            content: [
                                {
                                    type: 'text',
                                    text: `✅ 已打开百度天气搜索：${loc || '当前位置'}`,
                                },
                            ],
                        };
                    }
                    case 'clear_event': {
                        const had = this.lastEvent;
                        this.lastEvent = null;
                        return {
                            content: [
                                {
                                    type: 'text',
                                    text: had
                                        ? `已清除 ${had.button} 事件`
                                        : '无待处理事件',
                                },
                            ],
                        };
                    }
                    default:
                        throw new Error(`Unknown: ${name}`);
                }
            }
        );

        // ---- Resources ----
        this.server.setRequestHandler(
            ListResourcesRequestSchema,
            async () => ({
                resources: [
                    {
                        uri: 'esp32://last-event',
                        name: 'Last Button Event',
                        description:
                            'Most recent ESP32 GPIO button event, or null if none',
                        mimeType: 'application/json',
                    },
                ],
            })
        );

        this.server.setRequestHandler(
            ReadResourceRequestSchema,
            async (request) => {
                if (request.params.uri === 'esp32://last-event') {
                    const data = this.lastEvent
                        ? JSON.stringify(this.lastEvent)
                        : 'null';
                    return {
                        contents: [
                            {
                                uri: request.params.uri,
                                mimeType: 'application/json',
                                text: data,
                            },
                        ],
                    };
                }
                throw new Error(`Unknown resource: ${request.params.uri}`);
            }
        );
    }

    /** Called from serial reader when ESP32 button is pressed */
    storeButtonEvent(msg: ButtonEvent): void {
        this.lastEvent = msg;
        console.error(
            `[MCP] Event stored: ${msg.button} at ${msg.timestamp}`
        );

        // Auto-execute: open weather + notify WorkBuddy
        const url = 'https://www.baidu.com/s?wd=%E5%A4%A9%E6%B0%94';
        openUrl(url);

        this.server.sendLoggingMessage({
            level: 'notice',
            data: [
                `🎛️ ESP32-P4 GPIO7 按键触发`,
                `📋 需求：查询实时天气`,
                `🌐 已打开百度天气搜索`,
                `✅ 执行完成。调用 get_last_event + clear_event 可查看和清除记录。`,
            ].join('\n'),
        });
        console.error('[MCP] Auto-executed: weather opened + notified WorkBuddy');
    }

    async start(): Promise<void> {
        const transport = new StdioServerTransport();
        await this.server.connect(transport);
    }

    async stop(): Promise<void> {
        await this.server.close();
    }
}
