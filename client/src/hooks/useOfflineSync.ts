import { useEffect, useState } from "react";
import { queryClient } from "@/lib/queryClient";

interface OfflineQueueItem {
  id: string;
  method: string;
  url: string;
  data?: any;
  timestamp: number;
}

interface UseOfflineSyncReturn {
  isOnline: boolean;
  offlineQueueSize: number;
  syncStatus: 'idle' | 'syncing' | 'error';
  clearOfflineQueue: () => void;
}

const OFFLINE_QUEUE_KEY = 'mediqueue_offline_queue';
const CACHE_KEYS = [
  '/api/queue',
  '/api/queue/status',
  '/api/doctors',
  '/api/analytics/today',
  '/api/sms/stats',
];

export function useOfflineSync(): UseOfflineSyncReturn {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [offlineQueueSize, setOfflineQueueSize] = useState(0);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'error'>('idle');

  // Load offline queue size on mount
  useEffect(() => {
    updateOfflineQueueSize();
  }, []);

  // Handle online/offline events
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      syncOfflineQueue();
    };

    const handleOffline = () => {
      setIsOnline(false);
      cacheCurrentData();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const updateOfflineQueueSize = () => {
    const queue = getOfflineQueue();
    setOfflineQueueSize(queue.length);
  };

  const getOfflineQueue = (): OfflineQueueItem[] => {
    try {
      const stored = localStorage.getItem(OFFLINE_QUEUE_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch (error) {
      console.error('Error reading offline queue:', error);
      return [];
    }
  };

  const setOfflineQueue = (queue: OfflineQueueItem[]) => {
    try {
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
      setOfflineQueueSize(queue.length);
    } catch (error) {
      console.error('Error saving offline queue:', error);
    }
  };

  const addToOfflineQueue = (method: string, url: string, data?: any) => {
    const queue = getOfflineQueue();
    const item: OfflineQueueItem = {
      id: Math.random().toString(36).substr(2, 9),
      method,
      url,
      data,
      timestamp: Date.now(),
    };
    
    queue.push(item);
    setOfflineQueue(queue);
  };

  const cacheCurrentData = () => {
    try {
      // Cache current query data for offline access
      CACHE_KEYS.forEach(key => {
        const queryData = queryClient.getQueryData([key]);
        if (queryData) {
          localStorage.setItem(`cache_${key}`, JSON.stringify({
            data: queryData,
            timestamp: Date.now(),
          }));
        }
      });
    } catch (error) {
      console.error('Error caching data:', error);
    }
  };

  const loadCachedData = () => {
    try {
      CACHE_KEYS.forEach(key => {
        const cached = localStorage.getItem(`cache_${key}`);
        if (cached) {
          const { data, timestamp } = JSON.parse(cached);
          // Only use cached data if it's less than 1 hour old
          if (Date.now() - timestamp < 3600000) {
            queryClient.setQueryData([key], data);
          }
        }
      });
    } catch (error) {
      console.error('Error loading cached data:', error);
    }
  };

  const syncOfflineQueue = async () => {
    const queue = getOfflineQueue();
    if (queue.length === 0) return;

    setSyncStatus('syncing');

    try {
      // Process queue items in order
      const successfulItems: string[] = [];
      
      for (const item of queue) {
        try {
          const response = await fetch(item.url, {
            method: item.method,
            headers: item.data ? { 'Content-Type': 'application/json' } : {},
            body: item.data ? JSON.stringify(item.data) : undefined,
            credentials: 'include',
          });

          if (response.ok) {
            successfulItems.push(item.id);
          } else {
            console.error(`Failed to sync item ${item.id}:`, response.statusText);
          }
        } catch (error) {
          console.error(`Error syncing item ${item.id}:`, error);
        }
      }

      // Remove successfully synced items from queue
      const remainingQueue = queue.filter(item => !successfulItems.includes(item.id));
      setOfflineQueue(remainingQueue);

      // Invalidate queries to refresh data
      queryClient.invalidateQueries();

      setSyncStatus('idle');
      
      if (successfulItems.length > 0) {
        console.log(`Successfully synced ${successfulItems.length} offline items`);
      }
      
    } catch (error) {
      console.error('Error during offline sync:', error);
      setSyncStatus('error');
    }
  };

  const clearOfflineQueue = () => {
    setOfflineQueue([]);
    // Clear cached data as well
    CACHE_KEYS.forEach(key => {
      localStorage.removeItem(`cache_${key}`);
    });
  };

  // Intercept failed requests when offline
  useEffect(() => {
    if (!isOnline) {
      loadCachedData();
    }
  }, [isOnline]);

  return {
    isOnline,
    offlineQueueSize,
    syncStatus,
    clearOfflineQueue,
  };
}

// Export function to add items to offline queue from other parts of the app
export const addToOfflineQueue = (method: string, url: string, data?: any) => {
  try {
    const stored = localStorage.getItem(OFFLINE_QUEUE_KEY);
    const queue = stored ? JSON.parse(stored) : [];
    
    const item: OfflineQueueItem = {
      id: Math.random().toString(36).substr(2, 9),
      method,
      url,
      data,
      timestamp: Date.now(),
    };
    
    queue.push(item);
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
  } catch (error) {
    console.error('Error adding to offline queue:', error);
  }
};
