import { injectable, inject } from '@theia/core/shared/inversify';
import { CommandContribution, CommandRegistry, MenuContribution, MenuModelRegistry, MessageService } from '@theia/core/lib/common';
import { CommonMenus } from '@theia/core/lib/browser';

export const AeroForgeCommands = {
    OPEN_EDA_VIEW: { id: 'aeroforge.openEdaView', label: 'AeroForge: Open Vue 3 PCB / Pinmux / URDF Workbench' },
    RUN_PINMUX_CHECK: { id: 'aeroforge.runPinmuxCheck', label: 'AeroForge: Validate STM32 Pinmux & DMA Streams' },
    BOOT_COMPANION_VM: { id: 'aeroforge.bootCompanionVm', label: 'AeroForge: Boot Companion Linux VM (QEMU)' }
};

@injectable()
export class AeroForgeContribution implements CommandContribution, MenuContribution {
    constructor(@inject(MessageService) private readonly messageService: MessageService) {}

    registerCommands(commands: CommandRegistry): void {
        commands.registerCommand(AeroForgeCommands.OPEN_EDA_VIEW, {
            execute: () => this.messageService.info('Mounting AeroForge Vue 3 Hardware/EDA/6-DoF Webview...')
        });
        commands.registerCommand(AeroForgeCommands.RUN_PINMUX_CHECK, {
            execute: () => this.messageService.info('Running core/osal/pinmux_validator across active board...')
        });
        commands.registerCommand(AeroForgeCommands.BOOT_COMPANION_VM, {
            execute: () => this.messageService.info('Launching companion/vm/launch_companion_vm.sh via QEMU...')
        });
    }

    registerMenus(menus: MenuModelRegistry): void {
        menus.registerMenuAction(CommonMenus.VIEW_VIEWS, { commandId: AeroForgeCommands.OPEN_EDA_VIEW.id });
    }
}
