<script setup lang="ts">
import { inject } from 'vue'
import type { FlightRadarStore } from '../useFlightRadar'

const radar = inject<FlightRadarStore>('FlightRadarStore')!
const { isHudCollapsed, backoffMs, modeLabel, planes, pollTick, isPaused } = radar
</script>

<template>
  <div class="hud-top" :class="{ collapsed: isHudCollapsed }">
    <div class="hud-header">
      <span>🛰️ <strong>ADS-B RADAR (VUE 3.5)</strong></span>
      <span
        v-if="isHudCollapsed"
        :class="backoffMs > 0 ? 'badge-warn' : 'badge-live'"
        style="font-size: 11px"
      >
        ({{ planes.length }})
      </span>
    </div>

    <div v-if="!isHudCollapsed" class="hud-metrics">
      <span class="hud-item">
        STATUS:
        <span :class="backoffMs > 0 ? 'badge-warn' : 'badge-live'">
          {{ modeLabel }}
        </span>
      </span>
      <span class="hud-item">
        AIRCRAFT: <strong>{{ planes.length }}</strong>
      </span>
      <span class="hud-item">TICK: #{{ pollTick }}</span>
    </div>

    <div class="hud-controls">
      <button
        v-if="!isHudCollapsed"
        type="button"
        :class="{ paused: isPaused }"
        @click="radar.togglePause()"
      >
        {{ isPaused ? '▶ Resume' : '⏸ Pause' }}
      </button>
      <button
        type="button"
        class="btn-ghost"
        :title="isHudCollapsed ? 'Expand HUD' : 'Collapse HUD'"
        @click="radar.toggleHud()"
      >
        {{ isHudCollapsed ? '▾' : '▴' }}
      </button>
    </div>
  </div>
</template>
