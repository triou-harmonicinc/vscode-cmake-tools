/**
 * Module for running CMake tasks using VS Code's TerminalShellIntegration
 * for colorized output
 */

import * as vscode from 'vscode';
import * as nls from 'vscode-nls';
import { createLogger } from '@cmt/logging';
import * as proc from '@cmt/proc';
import * as util from '@cmt/util';

nls.config({ messageFormat: nls.MessageFormat.bundle, bundleFormat: nls.BundleFormat.standalone })();
const localize: nls.LocalizeFunc = nls.loadMessageBundle();
const log = createLogger('terminalTaskRunner');

/**
 * Configuration options for terminal task execution
 */
export interface TerminalTaskOptions {
    /**
     * Working directory for the command
     */
    cwd?: string;
    
    /**
     * Environment variables to use
     */
    environment?: proc.BuildCommand['build_env'];
    
    /**
     * Name for the terminal
     */
    terminalName?: string;
    
    /**
     * Whether to show the terminal
     */
    show?: boolean;
    
    /**
     * Timeout in milliseconds
     */
    timeout?: number;
}

/**
 * Result of executing a task in a terminal
 */
export interface TerminalTaskResult {
    /**
     * Exit code of the command
     */
    exitCode: number | undefined;
    
    /**
     * The terminal where the command was executed
     */
    terminal: vscode.Terminal;
    
    /**
     * Whether shell integration was available
     */
    hadShellIntegration: boolean;
}

/**
 * Class for running commands in a terminal with shell integration support
 */
export class TerminalTaskRunner implements vscode.Disposable {
    private terminals: Map<string, vscode.Terminal> = new Map();
    private disposables: vscode.Disposable[] = [];
    
    constructor() {
        // Clean up terminals when they are closed
        this.disposables.push(
            vscode.window.onDidCloseTerminal(terminal => {
                for (const [key, term] of this.terminals.entries()) {
                    if (term === terminal) {
                        this.terminals.delete(key);
                        break;
                    }
                }
            })
        );
    }
    
    /**
     * Execute a command using terminal shell integration if available
     * @param command The command to execute
     * @param args Arguments for the command
     * @param options Execution options
     * @returns Promise with the result
     */
    async executeCommand(
        command: string,
        args: string[],
        options?: TerminalTaskOptions
    ): Promise<TerminalTaskResult> {
        const terminalName = options?.terminalName || 'CMake Task';
        const show = options?.show ?? true;
        
        // Get or create terminal
        let terminal = this.terminals.get(terminalName);
        if (!terminal || terminal.exitStatus !== undefined) {
            terminal = vscode.window.createTerminal({
                name: terminalName,
                cwd: options?.cwd,
                env: options?.environment
            });
            this.terminals.set(terminalName, terminal);
        }
        
        if (show) {
            terminal.show(true);
        }
        
        // Try to use shell integration
        let exitCode: number | undefined;
        let hadShellIntegration = false;
        
        // Wait a bit for shell integration to be available on new terminals
        if (!terminal.shellIntegration) {
            await new Promise(resolve => setTimeout(resolve, 500));
        }
        
        if (terminal.shellIntegration) {
            hadShellIntegration = true;
            log.info(localize('using.shell.integration', 'Using shell integration to execute: {0}', 
                proc.buildCmdStr(command, args)));
            
            try {
                const execution = terminal.shellIntegration.executeCommand(command, args);
                
                // Set up timeout if specified
                let timeoutHandle: NodeJS.Timeout | undefined;
                const timeoutPromise = options?.timeout 
                    ? new Promise<void>((_, reject) => {
                        timeoutHandle = setTimeout(() => {
                            reject(new Error(localize('command.timeout', 'Command timed out after {0}ms', options.timeout)));
                        }, options.timeout);
                    })
                    : Promise.resolve();
                
                // Wait for command to complete
                try {
                    exitCode = await Promise.race([
                        execution.exitCode,
                        timeoutPromise.then(() => undefined)
                    ]);
                } finally {
                    if (timeoutHandle) {
                        clearTimeout(timeoutHandle);
                    }
                }
                
                log.info(localize('command.finished', 'Command finished with exit code: {0}', exitCode));
            } catch (error) {
                log.error(localize('shell.integration.error', 'Error using shell integration: {0}', error));
                // Fall back to sendText
                hadShellIntegration = false;
            }
        }
        
        // Fallback to sendText if shell integration is not available
        if (!hadShellIntegration) {
            log.info(localize('using.sendtext', 'Shell integration not available, falling back to sendText for: {0}', 
                proc.buildCmdStr(command, args)));
            
            // Change directory if needed
            if (options?.cwd) {
                if (process.platform === 'win32') {
                    terminal.sendText(`cd /d "${options.cwd}"`);
                } else {
                    terminal.sendText(`cd "${options.cwd}"`);
                }
            }
            
            // Build the command string
            const cmdStr = this.buildCommandString(command, args, options?.environment);
            terminal.sendText(cmdStr, true);
            
            // We can't get the exit code when using sendText
            exitCode = undefined;
        }
        
        return {
            exitCode,
            terminal,
            hadShellIntegration
        };
    }
    
    /**
     * Build a command string with environment variables
     */
    private buildCommandString(command: string, args: string[], env?: proc.BuildCommand['build_env']): string {
        let cmdParts: string[] = [];
        
        // Add environment variables (platform-specific)
        if (env) {
            if (process.platform === 'win32') {
                for (const [key, value] of Object.entries(env)) {
                    if (value !== null && value !== undefined) {
                        cmdParts.push(`set "${key}=${value}" &&`);
                    }
                }
            } else {
                for (const [key, value] of Object.entries(env)) {
                    if (value !== null && value !== undefined) {
                        cmdParts.push(`${key}="${value}"`);
                    }
                }
            }
        }
        
        // Quote command if it contains spaces
        const quotedCommand = /[ \t]/.test(command) ? `"${command}"` : command;
        cmdParts.push(quotedCommand);
        
        // Add arguments (properly quoted)
        for (const arg of args) {
            const quotedArg = this.quoteArgument(arg);
            cmdParts.push(quotedArg);
        }
        
        return cmdParts.join(' ');
    }
    
    /**
     * Quote an argument for shell execution
     */
    private quoteArgument(arg: string): string {
        // If argument contains special characters, quote it
        if (/[ \t\n\r\f;]/.test(arg) && !arg.includes('"') && !arg.includes("'")) {
            return `"${arg}"`;
        }
        return arg;
    }
    
    /**
     * Dispose of all terminals
     */
    dispose() {
        for (const terminal of this.terminals.values()) {
            terminal.dispose();
        }
        this.terminals.clear();
        
        for (const disposable of this.disposables) {
            disposable.dispose();
        }
        this.disposables = [];
    }
}
