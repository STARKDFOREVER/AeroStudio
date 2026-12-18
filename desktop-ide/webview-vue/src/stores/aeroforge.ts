import { defineStore } from 'pinia';

export const useAeroForgeStore = defineStore('aeroforge', {
  state: () => ({
    mcu: 'STM32H743',
    targetOs: 'Apache NuttX',
    activeRosPlugins: ['ros2-jazzy'] as string[],
    vmRunning: false,
    pinmuxErrors: 0
  }),
  actions: {
    toggleRosPlugin(pluginId: string) {
      const idx = this.activeRosPlugins.indexOf(pluginId);
      if (idx >= 0) this.activeRosPlugins.splice(idx, 1);
      else this.activeRosPlugins.push(pluginId);
    }
  }
});
