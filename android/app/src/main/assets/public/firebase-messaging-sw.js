/* eslint-disable no-undef */
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');

// Initialize Firebase app inside the background messaging service worker
firebase.initializeApp({
  apiKey: 'AIzaSyAFmujCOTrVRko1XwKP7EfjTBpuuO1AJLk',
  authDomain: 'rare-gateway-7wpgt.firebaseapp.com',
  projectId: 'rare-gateway-7wpgt',
  storageBucket: 'rare-gateway-7wpgt.firebasestorage.app',
  messagingSenderId: '483167323207',
  appId: '1:483167323207:web:ad1400671f5cb2cb24dd62',
});

const messaging = firebase.messaging();

// Handle FCM push messages when the app is in the background or closed
messaging.onBackgroundMessage((payload) => {
  const data = payload.data || {};
  const notification = payload.notification || {};
  const isCall = data.type === 'call';

  const title = notification.title || data.title || 'CONNECT NEPAL';
  const options = {
    body: notification.body || data.body || 'You have a new notification on CONNECT NEPAL',
    icon: notification.icon || data.senderPhotoURL || '/icon-192.svg',
    badge: '/icon-192.svg',
    tag: data.tag || (isCall ? `call-${data.callId || 'incoming'}` : `msg-${data.chatId || Date.now()}`),
    renotify: true,
    requireInteraction: isCall,
    vibrate: isCall ? [300, 150, 300, 150, 300] : [120, 60, 120],
    data: {
      url: data.link || '/',
      type: data.type || 'message',
      chatId: data.chatId || '',
      callId: data.callId || '',
      senderId: data.senderId || '',
    },
    actions: isCall
      ? [
          { action: 'open', title: 'Answer Call' },
          { action: 'dismiss', title: 'Dismiss' },
        ]
      : [
          { action: 'open', title: 'Open Chat' },
          { action: 'dismiss', title: 'Dismiss' },
        ],
  };

  self.registration.showNotification(title, options);
});

// Focus or open CONNECT NEPAL when the user clicks a background notification
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  if (event.action === 'dismiss') {
    return;
  }

  const data = event.notification.data || {};
  const targetUrl = data.url || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          client.postMessage({
            type: 'FCM_NOTIFICATION_CLICK',
            payload: data,
          });
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
