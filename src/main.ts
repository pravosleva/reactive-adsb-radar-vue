import 'leaflet/dist/leaflet.css'
import './styles.css'
import { createApp } from 'vue'
import { ReactiveEngine } from '@pravosleva/reactive-engine'
import { FlightRadarService } from './FlightRadarService'
import App from './App.vue'

const engine = new ReactiveEngine()
const radarService = engine.inject(FlightRadarService)

const app = createApp(App)
app.provide('ReactiveEngine', engine)
app.provide('FlightRadarService', radarService)
app.mount('#radar-app')
