// React hooks for data fetching
'use client';

import { useQuery } from '@tanstack/react-query';
import type { ActivityFilters } from '@/lib/database/models/Activity';
import { inferRouteEffort } from '@/lib/routes';

function appendActivityFilters(params: URLSearchParams, filters: ActivityFilters) {
  if (filters.type?.length) params.append('type', filters.type.join(','));
  if (filters.source?.length) params.append('source', filters.source.join(','));
  if (filters.startDate) params.append('startDate', filters.startDate.toISOString());
  if (filters.endDate) params.append('endDate', filters.endDate.toISOString());
  if (filters.minDistance) params.append('minDistance', filters.minDistance.toString());
  if (filters.maxDistance) params.append('maxDistance', filters.maxDistance.toString());
  if (filters.search) params.append('search', filters.search);
}

// Hook for fetching activities
export function useActivities(
  filters: ActivityFilters = {},
  page = 1,
  limit = 20,
  options: { enabled?: boolean } = {}
) {
  return useQuery({
    queryKey: ['activities', filters, page, limit],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams();
      
      // Add pagination
      params.append('page', page.toString());
      params.append('limit', limit.toString());
      
      appendActivityFilters(params, filters);
      
      const response = await fetch(`/api/activities?${params}`, { signal });
      if (!response.ok) {
        throw new Error('Failed to fetch activities');
      }
      
      return response.json();
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
    gcTime: 10 * 60 * 1000, // 10 minutes
    enabled: options.enabled ?? true,
  });
}

export function useActivitySummary(filters: ActivityFilters = {}) {
  return useQuery({
    queryKey: ['activities', 'summary', filters],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ summaryOnly: 'true' });
      appendActivityFilters(params, filters);

      const response = await fetch(`/api/activities?${params}`, { signal });
      if (!response.ok) throw new Error('Failed to fetch activity summary');
      return response.json();
    },
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
  });
}

// Hook for fetching activity statistics
export function useActivityStats(
  year?: number,
  month?: number,
  type?: string[],
  { includeSeries = false }: { includeSeries?: boolean } = {}
) {
  const key = ['stats', year, month, type];
  return useQuery({
    queryKey: includeSeries ? [...key, 'series'] : key,
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams();
      
      if (year) {
        params.append('year', year.toString());
      }
      if (includeSeries) params.append('series', '1');
      if (month) {
        params.append('month', month.toString());
      }
      if (type?.length) {
        params.append('type', type.join(','));
      }
      
      const response = await fetch(`/api/stats?${params}`, { signal });
      if (!response.ok) {
        throw new Error('Failed to fetch statistics');
      }
      
      return response.json();
    },
    staleTime: 10 * 60 * 1000, // 10 minutes
    gcTime: 30 * 60 * 1000, // 30 minutes
  });
}

export interface RouteActivity {
  id: number;
  name: string | null;
  type: string;
  start_date: string;
  location_city: string | null;
  summary_polyline: string | null;
  distance: number | null;
  moving_time: number | null;
  total_elevation_gain: number | null;
  average_speed: number | null;
  average_heartrate: number | null;
}

export function routeActivityEffort(activity: RouteActivity) {
  return inferRouteEffort({
    type: activity.type,
    distanceMeters: activity.distance ?? undefined,
    movingTimeSeconds: activity.moving_time ?? undefined,
    averageSpeedMetersPerSecond: activity.average_speed ?? undefined,
    elevationGainMeters: activity.total_elevation_gain ?? undefined,
    averageHeartRate: activity.average_heartrate ?? undefined,
  });
}

export function useRouteActivities(limit: number) {
  return useQuery({
    queryKey: ['activities', 'routes', limit],
    queryFn: async ({ signal }): Promise<{ activities: RouteActivity[] }> => {
      const response = await fetch(`/api/activities?view=routes&limit=${limit}&page=1`, { signal });
      if (!response.ok) throw new Error('Failed to fetch route activities');
      return response.json();
    },
  });
}
