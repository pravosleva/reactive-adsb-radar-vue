import { computed, onMounted, onUnmounted, ref, shallowRef, watchEffect } from 'vue'
import L from 'leaflet'
import type { PlaneDto } from './types'

const SEED_PLANES: PlaneDto[] = [
  { hex: 'a43718', callsign: 'XAA3718', lat: 41.331172, lng: -73.891047, alt: 12400, gs: 310, track: 165 },
  { hex: 'a64123', callsign: 'EDV5015', lat: 39.978689, lng: -73.888987, alt: 18200, gs: 365, track: 35 },
  { hex: 'a19283', callsign: 'AAL2927', lat: 40.773365, lng: -73.880676, alt: 4200, gs: 195, track: 220 },
  { hex: 'a88211', callsign: 'DAL934', lat: 40.38658, lng: -73.881559, alt: 9800, gs: 280, track: 45 },
  { hex: 'a55102', callsign: 'JBU281', lat: 40.619659, lng: -73.856079, alt: 2100, gs: 160, track: 130 },
  { hex: 'a77401', callsign: 'DLH400', lat: 40.639766, lng: -73.792919, alt: 34000, gs: 485, track: 62 },
  { hex: 'a99120', callsign: 'ITY608', lat: 40.642827, lng: -73.791873, alt: 29500, gs: 460, track: 58 },
  { hex: 'a33019', callsign: 'CPA831', lat: 40.649356, lng: -73.788331, alt: 36000, gs: 510, track: 340 },
  { hex: 'a66128', callsign: 'ELY10', lat: 40.632294, lng: -73.769464, alt: 31000, gs: 475, track: 75 },
  { hex: 'a11092', callsign: 'SWA4433', lat: 39.827545, lng: -73.651269, alt: 24000, gs: 410, track: 15 },
]

export function createFlightRadarStore() {
  const pollTick = ref(0)
  const isPaused = ref(false)
  const isHudCollapsed = ref(false)
  const isSidebarCollapsed = ref(false)
  const showOnlyPinned = ref(false)

  const modeLabel = ref('CONNECTING...')
  const backoffMs = ref(0)
  const centerLat = ref(40.6413)
  const centerLng = ref(-73.7781)

  const selectedHex = ref<string | null>(null)
  const searchQuery = ref('')
  const pinnedHexes = shallowRef<Set<string>>(new Set())
  const planes = shallowRef<PlaneDto[]>(SEED_PLANES)
  const routeInfo = ref<string | null>(null)

  let map: L.Map | null = null
  const markers = new Map<string, L.Marker>()
  let errorDelay = 2500

  const selectedPlane = computed<PlaneDto | null>(() => {
    const hex = selectedHex.value
    if (!hex) return null
    return planes.value.find((p) => p.hex === hex) ?? null
  })

  const filteredPlanes = computed<PlaneDto[]>(() => {
    const q = searchQuery.value.trim().toUpperCase()
    const onlyPinned = showOnlyPinned.value
    const pinned = pinnedHexes.value
    let list = planes.value

    if (onlyPinned) {
      list = list.filter((p) => pinned.has(p.hex))
    }
    if (q) {
      list = list.filter(
        (p) => p.callsign.toUpperCase().includes(q) || p.hex.toUpperCase().includes(q)
      )
    }
    return list
  })

  function syncMarkers(list: PlaneDto[]): void {
    if (!map) return
    const activeHexes = new Set(list.map((p) => p.hex))

    for (const [hex, marker] of markers.entries()) {
      if (!activeHexes.has(hex)) {
        marker.remove()
        markers.delete(hex)
      }
    }

    const selected = selectedHex.value
    const pinnedSet = pinnedHexes.value

    for (const plane of list) {
      const isSelected = plane.hex === selected
      const isPinned = pinnedSet.has(plane.hex)
      const size: [number, number] = isPinned ? [28, 28] : [24, 24]
      const anchor: [number, number] = isPinned ? [14, 14] : [12, 12]

      const icon = L.divIcon({
        className: '',
        html: `<div class="plane-marker ${isSelected ? 'active' : ''} ${isPinned ? 'pinned' : ''}" style="transform: rotate(${plane.track}deg)">✈</div>`,
        iconSize: size,
        iconAnchor: anchor,
      })

      let marker = markers.get(plane.hex)
      if (!marker) {
        marker = L.marker([plane.lat, plane.lng], { icon }).addTo(map)
        marker.on('click', () => selectPlane(plane))
        markers.set(plane.hex, marker)
      } else {
        marker.setLatLng([plane.lat, plane.lng])
        marker.setIcon(icon)
      }
    }
  }

  async function selectPlane(plane: PlaneDto): Promise<void> {
    selectedHex.value = plane.hex
    routeInfo.value = 'Loading route...'
    syncMarkers(planes.value)

    try {
      const host = 'api.' + 'adsb.lol'
      const res = await fetch(`https://${host}/api/0/routeset`, {
        method: 'POST',
        body: JSON.stringify({
          planes: [{ callsign: plane.callsign, lat: plane.lat, lng: plane.lng }],
        }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      const item = Array.isArray(data) ? data[0] : null
      routeInfo.value =
        item?._airports?.map((a: { iata?: string; icao?: string }) => a.iata || a.icao).join(' → ') ||
        'Route N/A'
    } catch {
      routeInfo.value = 'Route N/A'
    }
  }

  function togglePin(hex: string, event?: Event): void {
    event?.stopPropagation()
    const next = new Set(pinnedHexes.value)
    if (next.has(hex)) {
      next.delete(hex)
    } else {
      next.add(hex)
    }
    pinnedHexes.value = next
    if (next.size === 0) {
      showOnlyPinned.value = false
    }
    syncMarkers(planes.value)
  }

  function togglePause(): void {
    isPaused.value = !isPaused.value
    if (!isPaused.value) {
      pollTick.value += 1
    }
  }

  function toggleHud(): void {
    isHudCollapsed.value = !isHudCollapsed.value
  }

  function toggleSidebar(): void {
    isSidebarCollapsed.value = !isSidebarCollapsed.value
  }

  function toggleOnlyPinned(): void {
    showOnlyPinned.value = !showOnlyPinned.value
  }

  onMounted(() => {
    map = L.map('map', { zoomControl: false }).setView([40.6413, -73.7781], 9)
    const host = 'server.' + 'arcgisonline.com'
    const tileUrl = `https://${host}/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}`

    L.tileLayer(tileUrl, {
      attribution: '&copy; Esri, OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map)

    map.on('moveend', () => {
      if (!map) return
      const c = map.getCenter()
      const nextLat = Number(c.lat.toFixed(4))
      const nextLng = Number(c.lng.toFixed(4))
      if (
        Math.abs(centerLat.value - nextLat) >= 0.05 ||
        Math.abs(centerLng.value - nextLng) >= 0.05
      ) {
        centerLat.value = nextLat
        centerLng.value = nextLng
      }
    })

    syncMarkers(planes.value)
  })

  // Нативный поллинг через watchEffect с onCleanup
  watchEffect((onCleanup) => {
    const tick = pollTick.value
    const lat = centerLat.value
    const lng = centerLng.value
    const paused = isPaused.value
    void tick

    if (paused) return

    const controller = new AbortController()
    let timerId: number | undefined

    const runFetch = async () => {
      try {
        const zoom = map ? map.getZoom() : 9
        const radiusNm = zoom <= 6 ? 250 : zoom <= 8 ? 150 : 80
        const host = 'api.' + 'adsb.lol'
        const res = await fetch(`https://${host}/v2/point/${lat}/${lng}/${radiusNm}`, {
          signal: controller.signal,
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const json = await res.json()

        const pinned = pinnedHexes.value
        const selected = selectedHex.value

        const parsed: PlaneDto[] = (json.ac || [])
          .filter((a: Record<string, unknown>) => typeof a.lat === 'number' && typeof a.lon === 'number')
          .map((a: Record<string, unknown>) => ({
            hex: String(a.hex ?? ''),
            callsign: String(a.flight || a.hex || 'UNKNOWN').trim(),
            lat: Number(a.lat),
            lng: Number(a.lon),
            alt: typeof a.alt_baro === 'number' ? a.alt_baro : String(a.alt_baro ?? 'GND'),
            gs: Math.round(Number(a.gs ?? 0)),
            track: Math.round(Number(a.track ?? 0)),
          }))
          .sort((a: PlaneDto, b: PlaneDto) => {
            const aPrio = pinned.has(a.hex) || a.hex === selected ? 0 : 1
            const bPrio = pinned.has(b.hex) || b.hex === selected ? 0 : 1
            return aPrio - bPrio
          })
          .slice(0, 1500)

        errorDelay = 2500
        modeLabel.value = 'LIVE ADS-B (adsb.lol)'
        backoffMs.value = 0
        if (parsed.length > 0) {
          planes.value = parsed
          syncMarkers(parsed)
        }

        timerId = window.setTimeout(() => {
          if (!isPaused.value) {
            pollTick.value += 1
          }
        }, 4000)
      } catch (err) {
        if ((err as Error).name === 'AbortError') return
        const delay = errorDelay
        modeLabel.value = `BACKOFF (${delay}ms)`
        backoffMs.value = delay
        errorDelay = Math.min(delay * 2, 12000)
        timerId = window.setTimeout(() => {
          if (!isPaused.value) {
            pollTick.value += 1
          }
        }, delay)
      }
    }

    runFetch()
    onCleanup(() => {
      controller.abort()
      if (timerId !== undefined) clearTimeout(timerId)
    })
  })

  // Автоскролл выбранного рейса
  watchEffect(() => {
    const hex = selectedHex.value
    if (!hex) return
    queueMicrotask(() => {
      const rowEl = document.querySelector(`.plane-list li[data-hex="${hex}"]`)
      rowEl?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
  })

  onUnmounted(() => {
    map?.remove()
    map = null
  })

  return {
    pollTick,
    isPaused,
    isHudCollapsed,
    isSidebarCollapsed,
    showOnlyPinned,
    modeLabel,
    backoffMs,
    selectedHex,
    searchQuery,
    pinnedHexes,
    planes,
    routeInfo,
    selectedPlane,
    filteredPlanes,
    selectPlane,
    togglePin,
    togglePause,
    toggleHud,
    toggleSidebar,
    toggleOnlyPinned,
  }
}

export type FlightRadarStore = ReturnType<typeof createFlightRadarStore>
