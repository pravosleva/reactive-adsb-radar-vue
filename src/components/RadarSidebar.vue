<script setup lang="ts">
import { computed, inject } from 'vue'
import { useReactiveValue } from '@pravosleva/reactive-engine/vue'
import { FlightRadarService } from '../FlightRadarService'

const radar = inject<FlightRadarService>('FlightRadarService')!

const rawSidebarCollapsed = useReactiveValue(radar.isSidebarCollapsed)
const rawFilteredPlanes = useReactiveValue(radar.filteredPlanes)
const rawPinnedHexes = useReactiveValue(radar.pinnedHexes)
const rawSearchQuery = useReactiveValue(radar.searchQuery)
const rawShowOnlyPinned = useReactiveValue(radar.showOnlyPinned)
const rawSelectedPlane = useReactiveValue(radar.selectedPlane)
const rawRouteInfo = useReactiveValue(radar.routeInfo)
const rawSelectedHex = useReactiveValue(radar.selectedHex)

const isSidebarCollapsed = computed(() => rawSidebarCollapsed.value)
const filteredPlanes = computed(() => rawFilteredPlanes.value)
const pinnedHexes = computed(() => rawPinnedHexes.value)
const searchQuery = computed(() => rawSearchQuery.value)
const showOnlyPinned = computed(() => rawShowOnlyPinned.value)
const selectedPlane = computed(() => rawSelectedPlane.value)
const routeInfo = computed(() => rawRouteInfo.value)
const selectedHex = computed(() => rawSelectedHex.value)

const headerTitle = computed(() =>
  isSidebarCollapsed.value
    ? `Flights (${filteredPlanes.value.length})`
    : 'Tracked Flights'
)

const pinnedCount = computed(() => pinnedHexes.value.size)

function onSearchInput(event: Event): void {
  radar.searchQuery.value = (event.target as HTMLInputElement).value
}
</script>

<template>
  <aside class="sidebar" :class="{ collapsed: isSidebarCollapsed }">
    <div class="sidebar-header">
      <div style="display: flex; align-items: center; gap: 8px; white-space: nowrap">
        <strong style="font-size: 13px">
          {{ headerTitle }}
        </strong>
        <span
          v-if="pinnedCount > 0"
          style="font-size: 11px; color: #f85149; font-weight: 700"
        >
          ● {{ pinnedCount }}
        </span>
      </div>

      <button
        type="button"
        class="btn-ghost"
        :title="isSidebarCollapsed ? 'Expand list' : 'Collapse list'"
        @click="radar.toggleSidebar()"
      >
        {{ isSidebarCollapsed ? '▴' : '▾' }}
      </button>
    </div>

    <div
      v-if="!isSidebarCollapsed"
      style="display: flex; flex-direction: column; flex: 1; min-height: 0"
    >
      <div class="search-row">
        <input
          type="text"
          class="search-box"
          placeholder="Search callsign..."
          :value="searchQuery"
          @input="onSearchInput"
        />
        <button
          type="button"
          class="filter-pill"
          :class="{ active: showOnlyPinned }"
          title="Show only pinned flights"
          @click="radar.toggleOnlyPinned()"
        >
          ● {{ pinnedCount }}
        </button>
      </div>

      <div v-if="selectedPlane" class="details-card">
        <div>FLIGHT: <strong>{{ selectedPlane.callsign }}</strong></div>
        <div>ROUTE: <span>{{ routeInfo }}</span></div>
        <div>ALT: {{ selectedPlane.alt }} ft | GS: {{ selectedPlane.gs }} kt</div>
        <div>POS: {{ selectedPlane.lat.toFixed(3) }}, {{ selectedPlane.lng.toFixed(3) }}</div>
      </div>

      <ul class="plane-list">
        <li
          v-for="p in filteredPlanes"
          :key="p.hex"
          :data-hex="p.hex"
          class="plane-item"
          :class="{ selected: selectedHex === p.hex }"
          @click="radar.selectPlane(p)"
        >
          <label class="pin-label" @click.stop>
            <input
              type="checkbox"
              class="pin-checkbox"
              title="Track aircraft on map"
              :checked="pinnedHexes.has(p.hex)"
              @change="radar.togglePin(p.hex, $event)"
            />
            <span>✈ <strong>{{ p.callsign }}</strong></span>
          </label>
          <span style="color: #8b949e">{{ p.alt }} ft</span>
        </li>
      </ul>
    </div>
  </aside>
</template>
