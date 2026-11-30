import { Injectable } from '@nestjs/common';

export interface IssPosition {
    latitude: number;
    longitude: number;
    altitude: number;
    velocity: number;
    timestamp: number;
}

@Injectable()
export class IssService {
    private readonly url = 'https://api.wheretheiss.at/v1/satellites/25544';
    async getPosition(): Promise<IssPosition>{
        const response = await fetch(this.url);
        if(!response.ok){
            throw new Error(`ISS API respondeu com status ${response.status}`);
        }
        const data: IssPosition = await response.json();
        return{
            latitude: data.latitude,
            longitude: data.longitude,
            altitude: data.altitude,
            velocity: data.velocity,
            timestamp: data.timestamp,
        };
    }
}
