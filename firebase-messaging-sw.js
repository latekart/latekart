
importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyB2IfeLUS4Lxq2xlgQurpqCsiGwkHBijkQ",
  authDomain: "latekart-7dc7b.firebaseapp.com",
  projectId: "latekart-7dc7b",
  storageBucket: "latekart-7dc7b.firebasestorage.app",
  messagingSenderId: "1096442205260",
  appId: "1:1096442205260:web:2eb0c5f7838c47953dd0e9"
});

const messaging = firebase.messaging();

// This method is called when the app is in the background or closed.
messaging.onBackgroundMessage((payload) => {
  console.log('[firebase-messaging-sw.js] Background message received:', payload);
  
  const notificationTitle = payload.notification?.title || 'LateKart Alert 🌙';
  const notificationOptions = {
    body: payload.notification?.body || 'New order update available.',
    icon: '/favicon.ico',
    badge: '/favicon.ico',
    tag: 'latekart-order-notif',
    renotify: true,
    vibrate: [200, 100, 200],
    data: {
      url: self.location.origin
    }
  };

  return self.registration.showNotification(notificationTitle, notificationOptions);
});

// Handle notification click event
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url === '/' && 'focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow('/');
      }
    })
  );
});
