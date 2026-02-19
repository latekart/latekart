
import React, { useState, useEffect } from 'react';
import { User, Product, Order, StoreConfig, Feedback, UserRole, OrderStatus } from './types';
import Login from './pages/Login';
import ConsumerDashboard from './pages/ConsumerDashboard';
import AdminDashboard from './pages/AdminDashboard';
import { db, collection, onSnapshot, query, orderBy, doc, getDoc, updateDoc, getToken, messaging, setDoc, onMessage } from './firebase';

const VAPID_KEY = 'BDu2SOpoQLuU3KzSc0BNQu7ccRhtwjqBfMeCfnJFSIEyxS0T-aQg7sW4W3NigSk-fZDS7WM_eC6862mjZaJjx7U';

const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [feedback, setFeedback] = useState<Feedback[]>([]);
  const [config, setConfig] = useState<StoreConfig>({
    isOpen: true,
    deliveryEnabled: true,
    pickupEnabled: true,
    startTime: 19,
    endTime: 3,
    contactUrl: 'https://t.me/chigma_is'
  });
  const [loading, setLoading] = useState(true);
  const [notification, setNotification] = useState<{title: string, body: string} | null>(null);

  // Notification setup
  useEffect(() => {
    if (user && 'Notification' in window) {
      const setupNotifications = async () => {
        try {
          const permission = await Notification.requestPermission();
          if (permission === 'granted') {
            // Register service worker explicitly for Vite root
            const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', {
              scope: '/'
            });
            
            const token = await getToken(messaging, { 
              vapidKey: VAPID_KEY,
              serviceWorkerRegistration: registration 
            });

            if (token) {
              console.log("FCM Token synchronized:", token);
              
              if (user.id !== "system_admin_main") {
                const userRef = doc(db, "users", user.id);
                await updateDoc(userRef, { fcmToken: token });
              }
              
              if (user.role === UserRole.ADMIN || user.id === "system_admin_main") {
                const adminTokenRef = doc(db, "settings", "adminTokens");
                const snap = await getDoc(adminTokenRef);
                const currentTokens = snap.exists() ? snap.data().tokens || [] : [];
                if (!currentTokens.includes(token)) {
                  await setDoc(adminTokenRef, { tokens: [...currentTokens, token] }, { merge: true });
                }
              }
            }
          }
        } catch (error) {
          console.error("FCM Setup failed:", error);
        }
      };
      
      setupNotifications();

      // Foreground Message Handler
      const unsubscribeOnMessage = onMessage(messaging, (payload) => {
        console.log('Foreground message received: ', payload);
        if (payload.notification) {
          setNotification({
            title: payload.notification.title || 'LateKart Update',
            body: payload.notification.body || ''
          });
          // Auto-hide after 5 seconds
          setTimeout(() => setNotification(null), 5000);
        }
      });

      return () => unsubscribeOnMessage();
    }
  }, [user]);

  useEffect(() => {
    const unsubProducts = onSnapshot(collection(db, "products"), (snapshot) => {
      const pData: Product[] = [];
      snapshot.forEach((doc) => pData.push({ id: doc.id, ...doc.data() } as Product));
      setProducts(pData);
    });

    const unsubOrders = onSnapshot(query(collection(db, "orders"), orderBy("timestamp", "desc")), (snapshot) => {
      const oData: Order[] = [];
      snapshot.forEach((doc) => oData.push({ id: doc.id, ...doc.data() } as Order));
      setOrders(oData);
    });

    const unsubConfig = onSnapshot(doc(db, "settings", "storeConfig"), (doc) => {
      if (doc.exists()) setConfig(prev => ({ ...prev, ...doc.data() }));
    });

    const unsubFeedback = onSnapshot(query(collection(db, "feedback"), orderBy("timestamp", "desc")), (snapshot) => {
      const fData: Feedback[] = [];
      snapshot.forEach((doc) => fData.push({ id: doc.id, ...doc.data() } as Feedback));
      setFeedback(fData);
    });

    const checkSession = async () => {
      try {
        const sessionData = localStorage.getItem('lk_session');
        if (sessionData) {
          const u = JSON.parse(sessionData);
          if (u.id === "system_admin_main") {
            setUser(u);
            setLoading(false);
            return;
          }
          const userRef = doc(db, "users", u.id);
          const userSnap = await getDoc(userRef);
          if (userSnap.exists()) {
            const userData = userSnap.data() as User;
            if (userData.isBlocked) {
              localStorage.removeItem('lk_session');
            } else {
              setUser({ ...userData, id: userSnap.id });
            }
          }
        }
      } catch (e) {
        console.error("Session check failed", e);
      }
      setLoading(false);
    };

    checkSession();

    return () => {
      unsubProducts();
      unsubOrders();
      unsubConfig();
      unsubFeedback();
    };
  }, []);

  const handleLogin = (u: User) => {
    const safeUser = {
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role,
      address: u.address || null
    };
    localStorage.setItem('lk_session', JSON.stringify(safeUser));
    setUser(safeUser as User);
  };

  const handleLogout = () => {
    localStorage.removeItem('lk_session');
    setUser(null);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-black flex flex-col items-center justify-center space-y-4">
        <span className="snack-loader"></span>
        <p className="text-gray-400 font-bold tracking-widest uppercase animate-pulse text-[10px]">LateKart 🌙</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-white selection:bg-white selection:text-black relative">
      {/* Foreground Notification Toast */}
      {notification && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[300] w-full max-w-sm px-4 animate-in slide-in-from-top duration-300">
          <div className="bg-white/10 backdrop-blur-xl border border-white/20 p-4 rounded-2xl shadow-2xl flex items-center gap-4">
            <div className="text-2xl">🔔</div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-yellow-500 mb-0.5">{notification.title}</p>
              <p className="text-xs font-medium text-gray-200">{notification.body}</p>
            </div>
            <button onClick={() => setNotification(null)} className="ml-auto text-gray-500 hover:text-white">✕</button>
          </div>
        </div>
      )}

      {!user ? (
        <Login onLogin={handleLogin} />
      ) : user.role === UserRole.ADMIN ? (
        <AdminDashboard 
          user={user} 
          onLogout={handleLogout} 
          products={products} 
          orders={orders}
          config={config}
          feedback={feedback}
        />
      ) : (
        <ConsumerDashboard 
          user={user} 
          onLogout={handleLogout} 
          products={products} 
          orders={orders}
          config={config}
        />
      )}

      <div className="fixed bottom-4 left-0 right-0 z-[200] pointer-events-none opacity-50 text-[10px] md:text-[12px] font-black uppercase tracking-[0.5em] text-white/40 text-center select-none drop-shadow-[0_2px_4_rgba(0,0,0,0.5)]">
        Structured by Sam
      </div>
    </div>
  );
};

export default App;
