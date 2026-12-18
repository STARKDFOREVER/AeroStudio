import { ContainerModule } from '@theia/core/shared/inversify';
import { CommandContribution, MenuContribution } from '@theia/core/lib/common';
import { AeroForgeContribution } from './aeroforge-contribution';

export default new ContainerModule(bind => {
    bind(AeroForgeContribution).toSelf().inSingletonScope();
    bind(CommandContribution).toService(AeroForgeContribution);
    bind(MenuContribution).toService(AeroForgeContribution);
});
