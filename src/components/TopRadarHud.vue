<script setup lang="ts">
import { computed, inject } from 'vue'
import { useReactiveValue } from '@pravosleva/reactive-engine/vue'
import type { ISignalLike } from '@pravosleva/reactive-engine'
import { FlightRadarService } from '../FlightRadarService'

const radar = inject<FlightRadarService>('FlightRadarService')!

const bind = <T>(sig: ISignalLike<T>) => {
  const raw = useReactiveValue(sig)
  return computed(() => raw.value)
}

const isHudCollapsed = bind(radar.isHudCollapsed)
const backoffMs = bind(radar.backoffMs)
const modeLabel = bind(radar.modeLabel)
const planes = bind(radar.planes)
const pollTick = bind(radar.pollTick)
const isPaused = bind(radar.isPaused)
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
