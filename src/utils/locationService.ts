import * as Location from 'expo-location';
import { ref, set, get } from 'firebase/database';
import { db } from '../../fireBaseConfig';

export interface LocationData {
  latitude: number;
  longitude: number;
  timestamp: number;
  accuracy?: number;
}

export class LocationService {
  private static instance: LocationService;
  private watchId: Location.LocationSubscription | null = null;
  private isTracking = false;

  private constructor() {}

  static getInstance(): LocationService {
    if (!LocationService.instance) {
      LocationService.instance = new LocationService();
    }
    return LocationService.instance;
  }

  async requestPermissions(): Promise<boolean> {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      return status === 'granted';
    } catch (error) {
      console.error('Error requesting location permissions:', error);
      return false;
    }
  }

  async startLocationTracking(userId: string, dateId: string): Promise<boolean> {
    if (this.isTracking) {
      console.log('Location tracking already active');
      return true;
    }

    const hasPermission = await this.requestPermissions();
    if (!hasPermission) {
      console.log('Location permission denied');
      return false;
    }

    try {
      this.watchId = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.High,
          timeInterval: 30000, // Update every 30 seconds
          distanceInterval: 10, // Update every 10 meters
        },
        (location) => {
          this.updateLocationInFirebase(userId, dateId, {
            latitude: location.coords.latitude,
            longitude: location.coords.longitude,
            timestamp: Date.now(),
            accuracy: location.coords.accuracy || undefined,
          });
        }
      );

      this.isTracking = true;
      console.log('Location tracking started');
      return true;
    } catch (error) {
      console.error('Error starting location tracking:', error);
      return false;
    }
  }

  async stopLocationTracking(): Promise<void> {
    if (this.watchId) {
      this.watchId.remove();
      this.watchId = null;
    }
    this.isTracking = false;
    console.log('Location tracking stopped');
  }

  private async updateLocationInFirebase(
    userId: string,
    dateId: string,
    location: LocationData
  ): Promise<void> {
    try {
      // Update location in user's date
      const userLocationRef = ref(db, `users/${userId}/dates/${dateId}/location`);
      await set(userLocationRef, location);
      
      // Also update location in PeachGuard's copy if PeachGuard exists
      const dateRef = ref(db, `users/${userId}/dates/${dateId}`);
      const snapshot = await get(dateRef);
      
      if (snapshot.exists()) {
        const dateData = snapshot.val();
        if (dateData.peachGuard && dateData.peachGuard.phone) {
          const normalizedPhone = dateData.peachGuard.phone.replace(/\D/g, '');
          const peachGuardLocationRef = ref(db, `peachguards/${normalizedPhone}/${dateId}/location`);
          await set(peachGuardLocationRef, location);
        }
      }
    } catch (error) {
      console.error('Error updating location in Firebase:', error);
    }
  }

  async getCurrentLocation(): Promise<LocationData | null> {
    try {
      const hasPermission = await this.requestPermissions();
      if (!hasPermission) {
        return null;
      }

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });

      return {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        timestamp: Date.now(),
        accuracy: location.coords.accuracy || undefined,
      };
    } catch (error) {
      console.error('Error getting current location:', error);
      return null;
    }
  }

  isCurrentlyTracking(): boolean {
    return this.isTracking;
  }
}

export const locationService = LocationService.getInstance();