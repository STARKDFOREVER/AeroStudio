<script setup lang="ts">
import { useAeroForgeStore } from './stores/aeroforge';
const store = useAeroForgeStore();
</script>

<template>
  <div class="af-shell">
    <header class="af-bar">
      <strong>AeroForge Vue 3 Hardware &amp; Simulation Webview</strong>
      <span>MCU: {{ store.mcu }} | OS: {{ store.targetOs }} | ROS Plugins: {{ store.activeRosPlugins.join(', ') || 'None' }}</span>
    </header>
    <main class="af-grid">
      <section>4-Layer PCB &amp; SPICE Canvas (Mounted via Three.js / WebGL2)</section>
      <section>URDF 3D Airframe &amp; Aerodynamics Panel</section>
    </main>
  </div>
</template>
