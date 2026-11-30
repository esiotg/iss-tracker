import { DecimalPipe } from '@angular/common';
import { Component, DestroyRef, NgZone, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import * as L from 'leaflet';
import { IssPosition, IssService } from './iss.service';

interface OrbitalModel {
  ascendingNode: number;
  epochPhase: number;
  epochTimestamp: number;
  angularRate: number;
  inclination: number;
}

const earthRadiusKm = 6371;
const earthRotationRate = 7.2921159e-5;
const trackSampleSeconds = 2;

@Component({
  host: { '[class.dark-mode]': 'darkMode()' },
  imports: [DecimalPipe],
  selector: 'app-root',
  styleUrl: './iss-dashboard.css',
  templateUrl: './iss-dashboard.html',
})
export class App {
  private readonly issService = inject(IssService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly zone = inject(NgZone);

  protected readonly title = signal('frontend');
  protected readonly position = signal<IssPosition | null>(null);
  protected readonly panelOpen = signal(false);
  protected readonly darkMode = signal(false);
  protected readonly activeView = signal<'map' | 'history'>('map');
  protected readonly selectedStory = signal(0);
  protected readonly stories = [
    {
      date: '20 NOV 1998',
      title: 'O primeiro módulo entra em órbita',
      summary: 'Zarya inaugura a construção da estação.',
      detail: 'Lançado do Cosmódromo de Baikonur, o módulo de controle Zarya foi a primeira peça da ISS. Duas semanas depois, o Unity se conectou a ele em órbita.',
      tag: 'CONSTRUÇÃO',
    },
    {
      date: '12 JUL 2000',
      title: 'Zvezda torna a estação habitável',
      summary: 'O módulo de serviço russo traz suporte à vida.',
      detail: 'Com alojamentos, sistemas de suporte à vida e propulsão, Zvezda preparou a ISS para receber a primeira tripulação residente alguns meses depois.',
      tag: 'VIDA EM ÓRBITA',
    },
    {
      date: '2 NOV 2000',
      title: 'A estação ganha seus primeiros moradores',
      summary: 'A Expedição 1 inicia a presença humana contínua.',
      detail: 'O astronauta William Shepherd e os cosmonautas Yuri Gidzenko e Sergei Krikalev chegaram a bordo da Soyuz TM-31. Desde então, a humanidade nunca deixou de viver na órbita baixa da Terra.',
      tag: 'PRESENÇA HUMANA',
    },
    {
      date: '11 FEV 2008',
      title: 'Chega o laboratório europeu Columbus',
      summary: 'A pesquisa científica ganha um novo laboratório.',
      detail: 'Instalado durante a missão STS-122, Columbus ampliou a capacidade de pesquisa em microgravidade da Europa, com experimentos em biologia, física e ciência dos materiais.',
      tag: 'CIÊNCIA',
    },
    {
      date: '2 NOV 2010',
      title: 'Dez anos habitada sem interrupção',
      summary: 'A ISS completa uma década como casa em órbita.',
      detail: 'De expedição em expedição, equipes internacionais mantiveram a estação operando continuamente. A ISS tornou-se um dos maiores projetos de cooperação científica da história.',
      tag: 'MARCO ORBITAL',
    },
    {
      date: '2 NOV 2020',
      title: 'Vinte anos de presença humana contínua',
      summary: 'Mais de 240 pessoas já haviam visitado a estação.',
      detail: 'A estação celebrou vinte anos de ocupação permanente, servindo como laboratório, observatório da Terra e plataforma para preparar futuras missões de exploração.',
      tag: 'PRESENÇA HUMANA',
    },
    {
      date: '2 NOV 2025',
      title: 'Um quarto de século como laboratório orbital',
      summary: 'A pesquisa em órbita segue conectando países.',
      detail: 'Vinte e cinco anos após a chegada da Expedição 1, a ISS continua permitindo pesquisas que não seriam possíveis na superfície terrestre e testando tecnologias para voos mais distantes.',
      tag: 'CIÊNCIA',
    },
  ];
  protected readonly currentStory = computed(() => this.stories[this.selectedStory()]!);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly utcTime = signal(this.formatUtc(new Date()));
  protected readonly lastUpdate = signal('--:--:-- UTC');

  private map?: L.Map;
  private mapTileLayer?: L.TileLayer;
  private marker?: L.Marker;
  private traveledLine?: L.Polyline;
  private projectedLine?: L.Polyline;
  private orbitalModel?: OrbitalModel;
  private lastApiPosition?: IssPosition;
  private readonly traveledSegments: L.LatLng[][] = [[]];
  private mapResizeObserver?: ResizeObserver;
  private refreshTimer?: number;
  private clockTimer?: number;
  private animationFrameId?: number;
  private lastTrackPointAt = 0;
  private lastProjectionAt = 0;
  private lastUiPositionAt = 0;

  ngAfterViewInit(): void {
    this.initMap();
    this.refresh();

    const mapContainer = this.map?.getContainer();
    if (mapContainer && typeof ResizeObserver !== 'undefined') {
      this.mapResizeObserver = new ResizeObserver((entries) => {
        if (entries.some(({ contentRect }) => contentRect.width > 0 && contentRect.height > 0)) {
          this.map?.invalidateSize({ pan: false });
        }
      });
      this.mapResizeObserver.observe(mapContainer);
    }

    window.requestAnimationFrame(() => this.map?.invalidateSize());

    this.zone.runOutsideAngular(() => {
      this.refreshTimer = window.setInterval(() => this.zone.run(() => this.refresh()), 10_000);
      this.clockTimer = window.setInterval(() => {
        this.utcTime.set(this.formatUtc(new Date()));
      }, 1_000);
    });
  }

  ngOnDestroy(): void {
    window.clearInterval(this.refreshTimer);
    window.clearInterval(this.clockTimer);
    if (this.animationFrameId !== undefined) window.cancelAnimationFrame(this.animationFrameId);
    this.mapResizeObserver?.disconnect();
    this.map?.remove();
  }

  protected refresh(): void {
    this.loading.set(true);
    this.error.set('');

    this.issService
      .getPosition()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (position) => {
          this.orbitalModel = this.createOrbitalModel(position, this.lastApiPosition);
          this.lastApiPosition = position;
          const currentPosition = this.positionAt(this.orbitalModel, Date.now() / 1000);
          this.position.set(currentPosition);
          this.loading.set(false);
          this.lastUpdate.set(this.formatUtc(new Date(position.timestamp * 1000)));
          this.updateMap(currentPosition);
          this.recordTrack(currentPosition, Date.now() / 1000, true);
          this.updateProjectedOrbit(Date.now() / 1000);
          this.updateOrbitStyle();
          this.startAnimation();
        },
        error: () => {
          this.loading.set(false);
          this.error.set('Não foi possível obter a posição atual da ISS.');
        },
      });
  }

  protected closePanel(): void {
    this.panelOpen.set(false);
  }

  protected togglePanel(): void {
    this.panelOpen.set(!this.panelOpen());
  }

  protected toggleTheme(): void {
    this.darkMode.set(!this.darkMode());
    this.updateOrbitStyle();
  }

  protected showMap(): void {
    this.activeView.set('map');
  }

  protected showHistory(): void {
    this.activeView.set('history');
  }

  protected selectStory(index: number): void {
    this.selectedStory.set(index);
  }

  protected previousStory(): void {
    this.selectedStory.update((index) => Math.max(0, index - 1));
  }

  protected nextStory(): void {
    this.selectedStory.update((index) => Math.min(this.stories.length - 1, index + 1));
  }

  protected locateIss(): void {
    if (!this.map || !this.marker) return;
    const coordinates = this.marker.getLatLng();
    this.map.flyTo(coordinates, Math.max(this.map.getZoom(), 5), { duration: 1 });
  }

  private initMap(): void {
    this.map = L.map('iss-map', {
      center: [0, 0],
      zoom: 3,
      minZoom: 2,
      worldCopyJump: true,
      zoomControl: true,
    });

    this.mapTileLayer = L.tileLayer('https://tile.openstreetmap.de/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(this.map);

    this.map.zoomControl.setPosition('bottomright');
  }

  private updateMap(position: IssPosition): void {
    if (!this.map) return;

    const coordinates: L.LatLngExpression = [position.latitude, position.longitude];
    const icon = L.divIcon({
      className: 'iss-marker-wrap',
      html: `<div class="iss-station" aria-label="Abrir informações da ISS">
        <svg viewBox="0 0 136 72" aria-hidden="true">
          <g stroke="#244e60" stroke-width="2" stroke-linejoin="round">
            <path d="M12 19h34v34H12z" fill="#78b9d1"/><path d="M17 19v34M24 19v34M31 19v34M38 19v34M12 27h34M12 36h34M12 45h34" fill="none" stroke="#d5f1f5" stroke-width="1"/>
            <path d="M90 19h34v34H90z" fill="#78b9d1"/><path d="M95 19v34M102 19v34M109 19v34M116 19v34M90 27h34M90 36h34M90 45h34" fill="none" stroke="#d5f1f5" stroke-width="1"/>
            <path d="M46 31h44v18H46z" fill="#f0c77d"/><path d="M53 31v18M61 31v18M69 31v18M77 31v18M85 31v18" fill="none" stroke="#fff1cd" stroke-width="1"/>
            <path d="M60 24h18v7H60zM64 49h10v8H64zM68 19v5" fill="#f1f5f2"/>
            <path d="M6 36h6M124 36h6" fill="none" stroke="#244e60" stroke-width="3"/>
          </g>
        </svg>
        <span class="station-pulse"></span>
      </div>`,
      iconSize: [136, 72],
      iconAnchor: [68, 36],
    });

    if (!this.marker) {
      this.marker = L.marker(coordinates, { icon, keyboard: true, title: 'Estação Espacial Internacional' }).addTo(this.map);
      this.marker.on('click', () => {
        this.panelOpen.set(true);
        this.activeView.set('map');
        const currentCoordinates = this.marker?.getLatLng();
        if (currentCoordinates) this.map?.flyTo(currentCoordinates, Math.max(this.map.getZoom(), 4), { duration: 0.8 });
      });
      this.map.flyTo(coordinates, 4, { duration: 1.2 });
    } else {
      this.marker.setLatLng(coordinates);
      this.marker.setIcon(icon);
    }

    if (this.traveledLine) this.traveledLine.setLatLngs(this.traveledSegments);
  }

  private createOrbitalModel(position: IssPosition, previous?: IssPosition): OrbitalModel {
    const inclination = 51.6 * Math.PI / 180;
    const latitude = position.latitude * Math.PI / 180;
    const phaseSin = Math.max(-1, Math.min(1, Math.sin(latitude) / Math.sin(inclination)));
    const ascending = previous ? position.latitude >= previous.latitude : true;
    const principalPhase = Math.asin(phaseSin);
    const epochPhase = ascending ? principalPhase : Math.PI - principalPhase;
    const epochTimestamp = position.timestamp;
    const earthAngle = (earthRotationRate * epochTimestamp) % (2 * Math.PI);
    const inertialLongitude = position.longitude * Math.PI / 180 + earthAngle;
    const orbitalLongitude = Math.atan2(
      Math.cos(inclination) * Math.sin(epochPhase),
      Math.cos(epochPhase),
    );

    return {
      ascendingNode: inertialLongitude - orbitalLongitude,
      epochPhase,
      epochTimestamp,
      angularRate: (position.velocity / 3600) / (earthRadiusKm + position.altitude),
      inclination,
    };
  }

  private positionAt(model: OrbitalModel, timestamp: number): IssPosition {
    const phase = model.epochPhase + model.angularRate * (timestamp - model.epochTimestamp);
    const x = Math.cos(model.ascendingNode) * Math.cos(phase)
      - Math.sin(model.ascendingNode) * Math.cos(model.inclination) * Math.sin(phase);
    const y = Math.sin(model.ascendingNode) * Math.cos(phase)
      + Math.cos(model.ascendingNode) * Math.cos(model.inclination) * Math.sin(phase);
    const z = Math.sin(model.inclination) * Math.sin(phase);
    const latitude = Math.asin(Math.max(-1, Math.min(1, z))) * 180 / Math.PI;
    const earthAngle = (earthRotationRate * timestamp) % (2 * Math.PI);
    const longitude = this.wrapLongitude((Math.atan2(y, x) - earthAngle) * 180 / Math.PI);
    const latest = this.lastApiPosition ?? this.position();

    return {
      latitude,
      longitude,
      altitude: latest?.altitude ?? 0,
      velocity: latest?.velocity ?? 0,
      timestamp,
    };
  }

  private wrapLongitude(longitude: number): number {
    return ((longitude + 540) % 360) - 180;
  }

  private startAnimation(): void {
    if (this.animationFrameId !== undefined) return;

    this.zone.runOutsideAngular(() => {
      const animate = () => {
        this.animationFrameId = window.requestAnimationFrame(animate);
        if (!this.orbitalModel || !this.map) return;

        const now = Date.now() / 1000;
        const currentPosition = this.positionAt(this.orbitalModel, now);
        this.marker?.setLatLng([currentPosition.latitude, currentPosition.longitude]);

        if (now - this.lastTrackPointAt >= trackSampleSeconds) {
          this.recordTrack(currentPosition, now);
        }
        if (now - this.lastProjectionAt >= 8) {
          this.updateProjectedOrbit(now);
        }
        if (now - this.lastUiPositionAt >= 1) {
          this.lastUiPositionAt = now;
          this.zone.run(() => this.position.set(currentPosition));
        }
      };

      this.animationFrameId = window.requestAnimationFrame(animate);
    });
  }

  private recordTrack(position: IssPosition, timestamp: number, force = false): void {
    if (!force && timestamp - this.lastTrackPointAt < trackSampleSeconds) return;
    const point = L.latLng(position.latitude, position.longitude);
    let segment = this.traveledSegments[this.traveledSegments.length - 1]!;
    const previousPoint = segment[segment.length - 1];

    if (previousPoint && Math.abs(previousPoint.lng - point.lng) > 180) {
      segment = [];
      this.traveledSegments.push(segment);
    }

    if (!previousPoint || previousPoint.distanceTo(point) > 100) segment.push(point);
    this.lastTrackPointAt = timestamp;

    let totalPoints = this.traveledSegments.reduce((total, points) => total + points.length, 0);
    while (totalPoints > 900) {
      const oldest = this.traveledSegments[0]!;
      oldest.shift();
      totalPoints--;
      if (oldest.length === 0 && this.traveledSegments.length > 1) this.traveledSegments.shift();
    }

    if (!this.map) return;
    const colors = this.orbitColors();
    const style: L.PolylineOptions = { color: colors.traveled, weight: 3, opacity: 0.9 };
    if (this.traveledLine) {
      this.traveledLine.setLatLngs(this.traveledSegments);
      this.traveledLine.setStyle(style);
    } else {
      this.traveledLine = L.polyline(this.traveledSegments, style).addTo(this.map);
    }
  }

  private updateProjectedOrbit(timestamp: number): void {
    if (!this.map || !this.orbitalModel) return;

    const segments: L.LatLng[][] = [[]];
    const projectionHorizon = this.orbitalModel.angularRate > 0
      ? (2 * Math.PI) / this.orbitalModel.angularRate
      : 45 * 60;
    for (let seconds = 0; seconds <= projectionHorizon; seconds += 20) {
      const predicted = this.positionAt(this.orbitalModel, timestamp + seconds);
      const point = L.latLng(predicted.latitude, predicted.longitude);
      let segment = segments[segments.length - 1]!;
      const previousPoint = segment[segment.length - 1];

      if (previousPoint && Math.abs(previousPoint.lng - point.lng) > 180) {
        segment = [];
        segments.push(segment);
      }
      segment.push(point);
    }

    const colors = this.orbitColors();
    const style: L.PolylineOptions = {
      color: colors.projected,
      weight: 2.5,
      opacity: 0.92,
      dashArray: '8 7',
    };
    if (this.projectedLine) {
      this.projectedLine.setLatLngs(segments);
      this.projectedLine.setStyle(style);
    } else {
      this.projectedLine = L.polyline(segments, style).addTo(this.map);
    }
    this.lastProjectionAt = timestamp;
  }

  private orbitColors(): { traveled: string; projected: string } {
    return this.darkMode()
      ? { traveled: '#ffb376', projected: '#78dfff' }
      : { traveled: '#c25527', projected: '#075f7b' };
  }

  private updateOrbitStyle(): void {
    const colors = this.orbitColors();
    this.traveledLine?.setStyle({ color: colors.traveled });
    this.projectedLine?.setStyle({ color: colors.projected });
  }

  private formatUtc(date: Date): string {
    return `${date.toISOString().slice(11, 19)} UTC`;
  }
}
