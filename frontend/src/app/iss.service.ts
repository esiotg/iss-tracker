import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

export interface IssPosition {
  latitude: number;
  longitude: number;
  altitude: number;
  velocity: number;
  timestamp: number;
}

@Injectable({ providedIn: 'root' })
export class IssService {
  private readonly http = inject(HttpClient);

  getPosition(): Observable<IssPosition> {
    return this.http.get<IssPosition>('http://localhost:3000/iss/position');
  }
}
