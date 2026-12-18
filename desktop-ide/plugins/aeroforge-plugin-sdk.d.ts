/**
 * AeroForge FC Studio v9.0 — Official Extension & Agent Tool SDK
 * Compatible with Eclipse Theia & VS Code Extension Host API.
 */
export interface AeroForgePluginContext {
  readonly mcu: string;
  readonly targetOs: string;
  registerCommand(id: string, handler: (...args: unknown[]) => Promise<unknown>): void;
  registerMcpTool(tool: {
    name: string;
    description: string;
    inputSchema: Record<string, unknown>;
    execute: (params: Record<string, unknown>) => Promise<Record<string, unknown>>;
  }): void;
  registerWebviewPanel(id: string, title: string, vueBundleUrl: string): void;
  emitDiagnostic(severity: 'ERROR' | 'WARNING', source: string, message: string): void;
}
