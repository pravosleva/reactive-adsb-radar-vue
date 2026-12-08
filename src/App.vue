<script setup lang="ts">
import { provide } from 'vue'
import { createFlightRadarStore } from './useFlightRadar'
import TopRadarHud from './components/TopRadarHud.vue'
import RadarSidebar from './components/RadarSidebar.vue'

const radar = createFlightRadarStore()
provide('FlightRadarStore', radar)
</script>

<template>
  <TopRadarHud />
  <RadarSidebar />
</template>
