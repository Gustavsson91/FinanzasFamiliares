// Service Worker para recibir notificaciones push en segundo plano (FCM)
importScripts("https://www.gstatic.com/firebasejs/11.6.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/11.6.1/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyDI0FGRllMbh7Fqn2Bmj_CeNlDnCjcWedc",
  authDomain: "finanzasfamiliares-11526.firebaseapp.com",
  projectId: "finanzasfamiliares-11526",
  storageBucket: "finanzasfamiliares-11526.firebasestorage.app",
  messagingSenderId: "812711873858",
  appId: "1:812711873858:web:f1da0a5b62dfde71dfccdb"
});

const messaging = firebase.messaging();

// Maneja mensajes cuando la app está cerrada o en segundo plano
messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title || "OIKOS — Finanzas Gus & Sole";
  const options = {
    body: payload.notification?.body || "Tenés vencimientos próximos.",
    icon: "./icon.png",
    badge: "./icon.png",
    tag: "vencimientos-finanzas",
    renotify: true
  };
  self.registration.showNotification(title, options);
});