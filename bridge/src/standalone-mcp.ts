import { SerialPort } from 'serialport';
import { ReadlineParser } from '@serialport/parser-readline';
import { McpServer } from './mcpServer';

const ESP32_PORT = process.env.ESP32_PORT || 'COM12';

async function main() {
    const mcp = new McpServer();
    await mcp.start();
    console.error(`[MCP] Opening ${ESP32_PORT}...`);

    const port = new SerialPort({ path: ESP32_PORT, baudRate: 115200 });
    const parser = port.pipe(new ReadlineParser({ delimiter: '\n' }));

    parser.on('data', (line: string) => {
        try {
            const msg = JSON.parse(line.trim());
            if (msg.event === 'button_press') {
                // Just store — let WorkBuddy poll and decide
                mcp.storeButtonEvent({
                    button: msg.button,
                    action: msg.action,
                    timestamp: Date.now(),
                });
                console.error(
                    `[MCP] Event stored for WorkBuddy: ${msg.button}`
                );
            }
        } catch {
            // skip non-JSON
        }
    });

    await new Promise<void>((resolve, reject) => {
        port.on('open', () => {
            console.error(`[MCP] ${ESP32_PORT} open, ready`);
            resolve();
        });
        port.on('error', reject);
    });

    port.on('error', (err) =>
        console.error(`[MCP] Serial error: ${err.message}`)
    );

    process.on('SIGINT', async () => {
        console.error('[MCP] Shutdown');
        port.close();
        await mcp.stop();
        process.exit(0);
    });
}

main().catch((err) => {
    console.error(`[MCP] FATAL: ${err.message}`);
    process.exit(1);
});
