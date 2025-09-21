const CACHE_NAME = 'mediqueue-v1';
const STATIC_CACHE_NAME = 'mediqueue-static-v1';

// Files to cache for offline functionality
const STATIC_FILES = [
  '/',
  '/index.html',
  '/manifest.json',
];

// API endpoints to cache
const API_CACHE_PATTERNS = [
  '/api/queue',
  '/api/queue/status',
  '/api/doctors',
  '/api/analytics/today',
  '/api/sms/stats',
];

// Install event - cache static files
self.addEventListener('install', (event) => {
  console.log('Service Worker: Install');
  
  event.waitUntil(
    caches.open(STATIC_CACHE_NAME)
      .then((cache) => {
        console.log('Service Worker: Caching static files');
        return cache.addAll(STATIC_FILES);
      })
      .then(() => {
        return self.skipWaiting();
      })
  );
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
  console.log('Service Worker: Activate');
  
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames.map((cacheName) => {
            if (cacheName !== CACHE_NAME && cacheName !== STATIC_CACHE_NAME) {
              console.log('Service Worker: Deleting old cache:', cacheName);
              return caches.delete(cacheName);
            }
          })
        );
      })
      .then(() => {
        return self.clients.claim();
      })
  );
});

// Fetch event - serve from cache when offline, cache API responses
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  
  // Handle API requests
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(handleApiRequest(request));
    return;
  }
  
  // Handle static files
  if (request.method === 'GET') {
    event.respondWith(handleStaticRequest(request));
    return;
  }
});

// Handle API requests with cache-first strategy for GET, network-only for mutations
async function handleApiRequest(request) {
  const url = new URL(request.url);
  const isGetRequest = request.method === 'GET';
  const isCacheableEndpoint = API_CACHE_PATTERNS.some(pattern => 
    url.pathname.includes(pattern)
  );
  
  if (isGetRequest && isCacheableEndpoint) {
    try {
      // Try network first for fresh data
      const networkResponse = await fetch(request);
      
      if (networkResponse.ok) {
        // Cache successful responses
        const cache = await caches.open(CACHE_NAME);
        cache.put(request, networkResponse.clone());
        return networkResponse;
      }
      
      // If network fails, try cache
      const cachedResponse = await caches.match(request);
      if (cachedResponse) {
        console.log('Service Worker: Serving from cache:', request.url);
        return cachedResponse;
      }
      
      return networkResponse;
    } catch (error) {
      console.log('Service Worker: Network failed, trying cache:', request.url);
      
      // Network failed, try cache
      const cachedResponse = await caches.match(request);
      if (cachedResponse) {
        return cachedResponse;
      }
      
      // Return offline response
      return new Response(
        JSON.stringify({ 
          message: 'Offline - data not available',
          offline: true 
        }),
        {
          status: 503,
          statusText: 'Service Unavailable',
          headers: { 'Content-Type': 'application/json' }
        }
      );
    }
  }
  
  // For non-GET requests, always try network
  try {
    return await fetch(request);
  } catch (error) {
    // Store failed mutations for later sync
    if (request.method !== 'GET') {
      await storeFailedRequest(request);
    }
    
    return new Response(
      JSON.stringify({ 
        message: 'Request failed - will retry when online',
        offline: true 
      }),
      {
        status: 503,
        statusText: 'Service Unavailable',
        headers: { 'Content-Type': 'application/json' }
      }
    );
  }
}

// Handle static file requests with cache-first strategy
async function handleStaticRequest(request) {
  try {
    // Try cache first
    const cachedResponse = await caches.match(request);
    if (cachedResponse) {
      return cachedResponse;
    }
    
    // Try network
    const networkResponse = await fetch(request);
    
    // Cache successful responses
    if (networkResponse.ok) {
      const cache = await caches.open(STATIC_CACHE_NAME);
      cache.put(request, networkResponse.clone());
    }
    
    return networkResponse;
  } catch (error) {
    // If it's a navigation request and we're offline, serve the main page
    if (request.mode === 'navigate') {
      const cachedIndex = await caches.match('/index.html');
      if (cachedIndex) {
        return cachedIndex;
      }
    }
    
    return new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
  }
}

// Store failed requests for later synchronization
async function storeFailedRequest(request) {
  try {
    const requestData = {
      url: request.url,
      method: request.method,
      headers: Object.fromEntries(request.headers.entries()),
      body: request.method !== 'GET' ? await request.text() : undefined,
      timestamp: Date.now(),
    };
    
    // Store in IndexedDB or localStorage
    const stored = localStorage.getItem('mediqueue_offline_queue') || '[]';
    const queue = JSON.parse(stored);
    queue.push(requestData);
    localStorage.setItem('mediqueue_offline_queue', JSON.stringify(queue));
    
    console.log('Service Worker: Stored failed request for later sync');
  } catch (error) {
    console.error('Service Worker: Failed to store offline request:', error);
  }
}

// Background sync for failed requests
self.addEventListener('sync', (event) => {
  if (event.tag === 'background-sync') {
    console.log('Service Worker: Background sync triggered');
    event.waitUntil(syncFailedRequests());
  }
});

// Sync failed requests when online
async function syncFailedRequests() {
  try {
    const stored = localStorage.getItem('mediqueue_offline_queue');
    if (!stored) return;
    
    const queue = JSON.parse(stored);
    const successfulItems = [];
    
    for (const item of queue) {
      try {
        const response = await fetch(item.url, {
          method: item.method,
          headers: item.headers,
          body: item.body,
        });
        
        if (response.ok) {
          successfulItems.push(item);
        }
      } catch (error) {
        console.error('Service Worker: Failed to sync request:', error);
      }
    }
    
    // Remove successful items from queue
    const remainingQueue = queue.filter(item => !successfulItems.includes(item));
    localStorage.setItem('mediqueue_offline_queue', JSON.stringify(remainingQueue));
    
    if (successfulItems.length > 0) {
      console.log(`Service Worker: Successfully synced ${successfulItems.length} requests`);
    }
  } catch (error) {
    console.error('Service Worker: Background sync failed:', error);
  }
}

// Handle push notifications (for future SMS integration)
self.addEventListener('push', (event) => {
  if (!event.data) return;
  
  try {
    const data = event.data.json();
    
    const options = {
      body: data.message || 'You have a queue update',
      icon: '/icon-192x192.png',
      badge: '/icon-72x72.png',
      tag: 'queue-update',
      data: data,
      actions: [
        {
          action: 'view',
          title: 'View Queue',
        },
        {
          action: 'dismiss',
          title: 'Dismiss',
        },
      ],
    };
    
    event.waitUntil(
      self.registration.showNotification(data.title || 'MediQueue Update', options)
    );
  } catch (error) {
    console.error('Service Worker: Push notification error:', error);
  }
});

// Handle notification clicks
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  
  if (event.action === 'view') {
    event.waitUntil(
      clients.openWindow('/')
    );
  }
});

// Periodic background sync for queue updates (when supported)
self.addEventListener('periodicsync', (event) => {
  if (event.tag === 'queue-update') {
    event.waitUntil(updateQueueCache());
  }
});

// Update queue cache periodically
async function updateQueueCache() {
  try {
    const cache = await caches.open(CACHE_NAME);
    
    // Update critical endpoints
    const criticalEndpoints = [
      '/api/queue/status',
      '/api/queue',
    ];
    
    for (const endpoint of criticalEndpoints) {
      try {
        const response = await fetch(endpoint);
        if (response.ok) {
          await cache.put(endpoint, response);
        }
      } catch (error) {
        console.error('Service Worker: Failed to update cache for', endpoint);
      }
    }
  } catch (error) {
    console.error('Service Worker: Periodic sync failed:', error);
  }
}
