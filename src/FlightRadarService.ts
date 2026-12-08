import L from 'leaflet'
import { BaseREServiceEnhanced, withLongPolling, type Resource } from '@pravosleva/reactive-engine'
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

export class FlightRadarService extends BaseREServiceEnhanced {
  public pollTick = this.engine.signal<number>(0)
  public isPaused = this.engine.signal<boolean>(false)
  public isHudCollapsed = this.engine.signal<boolean>(false)
  public isSidebarCollapsed = this.engine.signal<boolean>(false)
  public showOnlyPinned = this.engine.signal<boolean>(false)

  public modeLabel = this.engine.signal<string>('CONNECTING...')
  public backoffMs = this.engine.signal<number>(0)
  public centerLat = this.engine.signal<number>(40.6413)
  public centerLng = this.engine.signal<number>(-73.7781)

  public selectedHex = this.engine.signal<string | null>(null)
  public searchQuery = this.engine.signal<string>('')
  public pinnedHexes = this.engine.signal<Set<string>>(new Set())
  public planes = this.engine.signal<PlaneDto[]>(SEED_PLANES)
  public routeInfo = this.engine.signal<string | null>(null)

  private map: L.Map | null = null
  private markers = new Map<string, L.Marker>()
  private abortController = new AbortController()
  private radarResource: Resource<PlaneDto[]> | null = null

  public selectedPlane = this.engine.computed<PlaneDto | null>(() => {
    const hex = this.selectedHex.value
    if (!hex) return null
    return this.planes.value.find((p) => p.hex === hex) ?? null
  })

  public filteredPlanes = this.engine.computed<PlaneDto[]>(() => {
    const q = this.searchQuery.value.trim().toUpperCase()
    const onlyPinned = this.showOnlyPinned.value
    const pinned = this.pinnedHexes.value
    let list = this.planes.value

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

  public onInit(): void {
    this.initMap()

    const pollingFetcher = withLongPolling<
      { tick: number; lat: number; lng: number },
      PlaneDto[]
    >(
      async (params, signal) => {
        if (this.isPaused.value) {
          return this.planes.value
        }

        const lat = params?.lat ?? this.centerLat.value
        const lng = params?.lng ?? this.centerLng.value
        const zoom = this.map ? this.map.getZoom() : 9
        const radiusNm = zoom <= 6 ? 250 : zoom <= 8 ? 150 : 80

        const host = 'api.' + 'adsb.lol'
        const res = await fetch(`https://${host}/v2/point/${lat}/${lng}/${radiusNm}`, { signal })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const json = await res.json()

        const pinned = this.pinnedHexes.value
        const selected = this.selectedHex.value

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

        this.modeLabel.value = 'LIVE ADS-B (adsb.lol)'
        this.backoffMs.value = 0
        return parsed.length > 0 ? parsed : this.planes.value
      },
      {
        delay: 4000,
        errorInitialDelay: 2500,
        errorMaxDelay: 12000,
        externalSignal: this.abortController.signal,
        onNextTick: () => {
          if (!this.isPaused.value) {
            this.pollTick.value += 1
          }
        },
        onError: (delayMs, increaseDelay) => {
          this.modeLabel.value = `BACKOFF (${delayMs}ms)`
          this.backoffMs.value = delayMs
          increaseDelay()
        },
      }
    )

    const pollingSource = this.engine.computed(
      () => ({
        tick: this.pollTick.value,
        lat: this.centerLat.value,
        lng: this.centerLng.value,
      }),
      {
        name: 'adsb:pollingSource',
        equals: (prev, next) =>
          prev.tick === next.tick &&
          Math.abs(prev.lat - next.lat) < 0.05 &&
          Math.abs(prev.lng - next.lng) < 0.05,
      }
    )

    this.radarResource = this.engine.resource(pollingFetcher, pollingSource, 'adsb:radarResource')

    this.engine.effect(() => {
      const fresh = this.radarResource?.data
      if (Array.isArray(fresh) && fresh.length > 0) {
        this.planes.value = fresh
        this.syncMarkers(fresh)
      }
    })

    // Автоскролл выбранного рейса в середину правой панели
    this.engine.effect(() => {
      const hex = this.selectedHex.value
      if (!hex) return
      queueMicrotask(() => {
        const rowEl = document.querySelector(`.plane-list li[data-hex="${hex}"]`)
        rowEl?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      })
    })
  }

  private initMap(): void {
    this.map = L.map('map', { zoomControl: false }).setView([40.6413, -73.7781], 9)
    const host = 'server.' + 'arcgisonline.com'
    const tileUrl = `https://${host}/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}`

    L.tileLayer(tileUrl, {
      attribution: '&copy; Esri, OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(this.map)

    this.map.on('moveend', () => {
      if (!this.map) return
      const c = this.map.getCenter()
      this.engine.batch(() => {
        this.centerLat.value = Number(c.lat.toFixed(4))
        this.centerLng.value = Number(c.lng.toFixed(4))
      })
    })

    this.syncMarkers(this.planes.value)
  }

  private syncMarkers(list: PlaneDto[]): void {
    if (!this.map) return
    const activeHexes = new Set(list.map((p) => p.hex))

    for (const [hex, marker] of this.markers.entries()) {
      if (!activeHexes.has(hex)) {
        marker.remove()
        this.markers.delete(hex)
      }
    }

    const selected = this.selectedHex.value
    const pinnedSet = this.pinnedHexes.value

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

      let marker = this.markers.get(plane.hex)
      if (!marker) {
        marker = L.marker([plane.lat, plane.lng], { icon }).addTo(this.map)
        marker.on('click', () => this.selectPlane(plane))
        this.markers.set(plane.hex, marker)
      } else {
        marker.setLatLng([plane.lat, plane.lng])
        marker.setIcon(icon)
      }
    }
  }

  public selectPlane = async (plane: PlaneDto): Promise<void> => {
    this.selectedHex.value = plane.hex
    this.routeInfo.value = 'Loading route...'
    this.syncMarkers(this.planes.value)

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
      this.routeInfo.value =
        item?._airports?.map((a: { iata?: string; icao?: string }) => a.iata || a.icao).join(' → ') ||
        'Route N/A'
    } catch {
      this.routeInfo.value = 'Route N/A'
    }
  }

  public togglePin = (hex: string, event?: Event): void => {
    event?.stopPropagation()
    const next = new Set(this.pinnedHexes.value)
    if (next.has(hex)) {
      next.delete(hex)
    } else {
      next.add(hex)
    }
    this.pinnedHexes.value = next
    if (next.size === 0) {
      this.showOnlyPinned.value = false
    }
    this.syncMarkers(this.planes.value)
  }

  public togglePause = (): void => {
    this.isPaused.value = !this.isPaused.value
    if (!this.isPaused.value) {
      this.pollTick.value += 1
    }
  }

  public toggleHud = (): void => {
    this.isHudCollapsed.value = !this.isHudCollapsed.value
  }

  public toggleSidebar = (): void => {
this.isSidebarCollapsed.value = !this.isSidebarCollapsed.value
}
public toggleOnlyPinned = (): void => {
this.showOnlyPinned.value = !this.showOnlyPinned.value
}
public destroy(): void {
this.abortController.abort()
this.radarResource?.destroy()
this.map?.remove()
}
}