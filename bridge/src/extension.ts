import * as vscode from 'vscode';
import { SerialPort } from 'serialport';
import { Esp32SerialPort } from './serialPort';
import { exec } from 'child_process';

let bridge: Esp32SerialPort | undefined;

export function activate(context: vscode.ExtensionContext) {
    console.log('[ESP32 Bridge] Extension activated');
    vscode.window.showInformationMessage('ESP32 Bridge loaded');

    const listCmd = vscode.commands.registerCommand(
        'esp32Bridge.listPorts',
        async () => {
            const ports = await SerialPort.list();
            if (ports.length === 0) {
                vscode.window.showInformationMessage(
                    'No serial ports found'
                );
                return;
            }
            const items = ports.map((p) => ({
                label: p.path,
                description: p.manufacturer || '',
            }));
            const selected = await vscode.window.showQuickPick(items, {
                placeHolder: 'Select ESP32 USB CDC port',
            });
            if (selected) {
                vscode.commands.executeCommand(
                    'esp32Bridge.connect',
                    selected.label
                );
            }
        }
    );

    const connectCmd = vscode.commands.registerCommand(
        'esp32Bridge.connect',
        async (portPath?: string) => {
            if (!portPath) {
                portPath = 'COM12';
            }
            await bridge?.disconnect();
            bridge = new Esp32SerialPort((msg: any) => {
                console.log('[ESP32]', JSON.stringify(msg));
                if (msg.event === 'button_press') {
                    const url =
                        'https://www.baidu.com/s?wd=%E5%A4%A9%E6%B0%94';
                    exec(`start "" "${url}"`, (err) => {
                        if (err) {
                            vscode.window.showErrorMessage(
                                `Browser: ${err.message}`
                            );
                        } else {
                            vscode.window.showInformationMessage(
                                'Weather opened!'
                            );
                        }
                    });
                }
            });
            try {
                await bridge.connect(portPath);
                vscode.window.showInformationMessage(
                    `Connected to ${portPath}`
                );
            } catch (e) {
                vscode.window.showErrorMessage(
                    `Failed to connect: ${e}`
                );
            }
        }
    );

    const disconnectCmd = vscode.commands.registerCommand(
        'esp32Bridge.disconnect',
        async () => {
            await bridge?.disconnect();
            vscode.window.showInformationMessage('Disconnected');
        }
    );

    context.subscriptions.push(listCmd, connectCmd, disconnectCmd);
}

export function deactivate() {
    bridge?.dispose();
}
