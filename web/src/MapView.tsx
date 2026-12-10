import { useEffect, useRef } from 'react'
import * as maplibregl from 'maplibre-gl'
import type { Map as MapLibre, Marker } from 'maplibre-gl'
// MapLibre 6 draws the tiles in a worker of its own, shipped as a separate file
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import type { PointSummary } from './api.ts'
import { lang } from './texts.ts'
import { deg, icon, topLevel } from './weather.ts'

// The map: OpenFreeMap's vector tiles (OpenStreetMap data, no key), a pin per
// point. A pin shows today's weather, and its ring the worst warning of the
// next three days.

maplibregl.setWorkerUrl(workerUrl)

const STYLE = 'https://tiles.openfreemap.org/styles/liberty'
const BULGARIA: [[number, number], [number, number]] = [[22.3, 41.2], [28.7, 44.3]]
/** Below this zoom the pins' names would cover each other, so they are hidden. */
const NAMES_FROM = 7.5
const RING = { 0: '#10b981', 1: '#f59e0b', 2: '#ef4444' } as const

export interface MapApi {
  centre(): { lat: number; lon: number }
  flyTo(lat: number, lon: number): void
}

export function MapView({ points, selected, onSelect, onReady, padBottom }: {
  points: PointSummary[]
  selected: number | null
  onSelect(id: number): void
  onReady(api: MapApi): void
  /** How much of the bottom a sheet covers, so a pin flown to stays in view. */
  padBottom: boolean
}) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<MapLibre | null>(null)
  const markers = useRef(new Map<number, Marker>())
  const select = useRef(onSelect)
  select.current = onSelect
  const pad = useRef(padBottom)
  pad.current = padBottom

  useEffect(() => {
    const instance = new maplibregl.Map({
      container: box.current!,
      style: STYLE,
      bounds: BULGARIA,
      fitBoundsOptions: { padding: 30 },
      attributionControl: { compact: true },
      dragRotate: false,
      pitchWithRotate: false
    })
    instance.touchZoomRotate.disableRotation()
    const names = () => box.current?.classList.toggle('hide-pin-names', instance.getZoom() < NAMES_FROM)
    instance.on('zoomend', names)
    names()
    // place names in the reader's language where OpenStreetMap has them
    instance.on('style.load', () => {
      const tag = `name:${lang()}`
      for (const layer of instance.getStyle().layers) {
        if (layer.type === 'symbol' && instance.getLayoutProperty(layer.id, 'text-field')) {
          instance.setLayoutProperty(layer.id, 'text-field', ['coalesce', ['get', tag], ['get', 'name']])
        }
      }
    })
    instance.addControl(new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: false }), 'bottom-right')
    map.current = instance
    onReady({
      centre: () => { const c = instance.getCenter(); return { lat: c.lat, lon: c.lng } },
      flyTo: (lat, lon) => instance.flyTo({
        center: [lon, lat],
        zoom: Math.max(instance.getZoom(), 10),
        padding: pad.current && window.innerWidth < 768 ? { bottom: window.innerHeight * 0.55, top: 0, left: 0, right: 0 } : { right: window.innerWidth >= 768 ? 440 : 0, top: 0, bottom: 0, left: 0 },
        duration: 900
      })
    })
    return () => { instance.remove(); map.current = null; markers.current.clear() }
    // the map is made once; onReady only hands out its functions
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const instance = map.current
    if (!instance) return
    const seen = new Set<number>()
    for (const point of points) {
      seen.add(point.id)
      const level = topLevel(point.risk)
      const pending = point.status !== 'approved'
      const html = `
        <span class="pin-face ${pending ? 'pin-pending' : ''}" style="--ring:${pending ? '#94a3b8' : RING[level]}">
          <span class="pin-icon">${pending ? '⏳' : point.now ? icon(point.now.symbol) : '📍'}</span>
          ${point.now && !pending ? `<span class="pin-temp">${deg(point.now.temp)}</span>` : ''}
        </span>
        <span class="pin-name">${escapeHtml(point.name)}</span>`
      let marker = markers.current.get(point.id)
      if (!marker) {
        const element = document.createElement('button')
        element.type = 'button'
        element.className = 'pin'
        element.addEventListener('click', event => { event.stopPropagation(); select.current(point.id) })
        const made = new maplibregl.Marker({ element, anchor: 'bottom' }).setLngLat([point.lon, point.lat]).addTo(instance)
        markers.current.set(point.id, made)
        marker = made
      }
      const element = marker.getElement()
      element.innerHTML = html
      element.setAttribute('aria-label', point.name)
      element.classList.toggle('pin-selected', point.id === selected)
      element.classList.toggle('pin-warning', level === 2 && !pending)
      marker.setLngLat([point.lon, point.lat])
    }
    for (const [id, marker] of markers.current) {
      if (!seen.has(id)) { marker.remove(); markers.current.delete(id) }
    }
  }, [points, selected])

  // MapLibre makes its container position: relative, so it fills a wrapper instead
  return <div className="absolute inset-0"><div ref={box} className="h-full w-full" /></div>
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!))
}
