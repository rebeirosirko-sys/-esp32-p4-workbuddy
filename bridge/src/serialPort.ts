import * as vscode from 'vscode';
import { SerialPort } from 'serialport';
import { ReadlineParser } from '@serialport/parser-readline';

export class Esp32SerialPort {
    private port: SerialPort | null = null;
    private statusBarItem: vscode.StatusBarItem;
    private onMessage: (msg: object) => void;

    constructor(onMessage: (msg: object) => void) {
        this.onMessage = onMessage;
        this.statusBarItem = vscode.window.createStatusBarItem(
            vscode.StatusBarAlignment.Left,
            100
        );
        this.statusBarItem.text = '$(circle-slash) ESP32: Disconnected';
        this.statusBarItem.show();
    }

    async connect(portPath: string): Promise<void> {
        this.port = new SerialPort({
            path: portPath,
            baudRate: 115200,
        });

        const parser = this.port.pipe(
            new ReadlineParser({ delimiter: '\n' })
        );

        parser.on('data', (line: string) => {
            try {
                const msg = JSON.parse(line.trim());
                this.onMessage(msg);
                vscode.window.showInformationMessage(
                    `ESP32 event: ${msg.event}`
                );
            } catch {
                // skip non-JSON lines
            }
        });

        await new Promise<void>((resolve, reject) => {
            this.port!.on('open', resolve);
            this.port!.on('error', reject);
        });

        this.statusBarItem.text = `$(plug) ESP32: ${portPath}`;
    }

    async disconnect(): Promise<void> {
        if (this.port?.isOpen) {
            await new Promise<void>((resolve) =>
                this.port!.close(() => resolve())
            );
        }
        this.statusBarItem.text = '$(circle-slash) ESP32: Disconnected';
    }

    dispose(): void {
        this.disconnect();
        this.statusBarItem.dispose();
    }
}
