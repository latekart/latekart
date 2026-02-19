
import React, { useState, useMemo } from 'react';
import { User, Product, Order, StoreConfig, Feedback, OrderStatus, DeliveryType, Address } from '../types';
import { Navbar, Card, Button } from '../components/Layout';
import { CART_ICON, DELIVERY_FEE, FREE_DELIVERY_THRESHOLD, SUPPORT_EMAIL, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID } from '../constants.tsx';
import { db, addDoc, collection, doc, updateDoc } from '../firebase';

interface Props {
  user: User;
  onLogout: () => void;
  products: Product[];
  orders: Order[];
  config: StoreConfig;
}

const ConsumerDashboard: React.FC<Props> = ({ user, onLogout, products, orders, config }) => {
  const [cart, setCart] = useState<{ productId: string; quantity: number }[]>([]);
  const [view, setView] = useState<'SHOP' | 'ORDERS' | 'PROFILE'>('SHOP');
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [demandText, setDemandText] = useState('');
  const [feedbackText, setFeedbackText] = useState('');
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [deliveryType, setDeliveryType] = useState<DeliveryType>(config.deliveryEnabled ? DeliveryType.DELIVERY : DeliveryType.PICKUP);
  
  const [address, setAddress] = useState<Address>(user.address || { 
    hostel: 'KP7AB', 
    block: 'A', 
    floor: 0, 
    roomNo: '', 
    phoneNumber: '' 
  });

  const isStoreOpen = config?.isOpen ?? false;

  const myOrders = useMemo(() => orders.filter(o => o.userId === user.id), [orders, user.id]);
  const activeOrders = useMemo(() => myOrders.filter(o => o.status !== OrderStatus.DELIVERED && o.status !== OrderStatus.CANCELLED), [myOrders]);
  const orderHistory = useMemo(() => myOrders.filter(o => o.status === OrderStatus.DELIVERED || o.status === OrderStatus.CANCELLED), [myOrders]);
  
  const lifetimeStats = useMemo(() => {
    const delivered = myOrders.filter(o => o.status === OrderStatus.DELIVERED);
    return { count: delivered.length };
  }, [myOrders]);

  const addToCart = (productId: string) => {
    const product = products.find(p => p.id === productId);
    if (!product || product.quantity <= 0) return;
    
    setCart(prev => {
      const existing = prev.find(item => item.productId === productId);
      if (existing) {
        if (existing.quantity >= product.quantity) return prev;
        return prev.map(item => item.productId === productId ? { ...item, quantity: item.quantity + 1 } : item);
      }
      return [...prev, { productId, quantity: 1 }];
    });
  };

  const removeFromCart = (productId: string) => {
    setCart(prev => {
      const existing = prev.find(item => item.productId === productId);
      if (existing?.quantity === 1) return prev.filter(item => item.productId !== productId);
      return prev.map(item => item.productId === productId ? { ...item, quantity: item.quantity - 1 } : item);
    });
  };

  const cartTotal = useMemo(() => {
    return cart.reduce((sum, item) => {
      const p = products.find(prod => prod.id === item.productId);
      return sum + (p ? p.sellingPrice * item.quantity : 0);
    }, 0);
  }, [cart, products]);

  const actualDeliveryCharge = (deliveryType === DeliveryType.DELIVERY && cartTotal > 0 && cartTotal < FREE_DELIVERY_THRESHOLD) ? DELIVERY_FEE : 0;

  const saveAddressGlobally = async () => {
    if (!address.roomNo || address.phoneNumber.length !== 10) {
      alert("Please enter a valid room and 10-digit mobile number.");
      return;
    }
    try {
      await updateDoc(doc(db, "users", user.id), { address });
      setShowAddressForm(false);
      alert("Address saved!");
    } catch (e) {
      alert("Failed to save address.");
    }
  };

  const handleFeedbackSubmit = async () => {
    const length = feedbackText.length;
    if (length === 0) return;
    if (length > 500) {
      alert("Feedback must be within 500 characters.");
      return;
    }
    setIsSubmittingFeedback(true);
    try {
      await addDoc(collection(db, "feedback"), {
        userId: user.id,
        email: user.email,
        comment: feedbackText,
        type: 'FEEDBACK',
        timestamp: Date.now()
      });
      setFeedbackText('');
      alert("Feedback submitted successfully!");
    } catch (err) {
      alert("Failed to submit feedback.");
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  const sendTelegramNotification = async (order: any) => {
    if (TELEGRAM_BOT_TOKEN === "YOUR_BOT_TOKEN_HERE") return;

    const itemsText = order.items.map((it: any) => `• ${it.name} x${it.quantity} (₹${it.price})`).join('\n');
    const message = `
<b>🌙 New LateKart Order!</b>
------------------------
<b>🆔 Order ID:</b> <code>${order.id.slice(-6).toUpperCase()}</code>
<b>👤 Customer:</b> ${user.name} (${user.email})
<b>📞 Phone:</b> <code>${order.address.phoneNumber}</code>
<b>📍 Address:</b> RM ${order.address.roomNo}, Block ${order.address.block}, Floor ${order.address.floor}
<b>🚚 Type:</b> ${order.deliveryType}

<b>📦 Items:</b>
${itemsText}

<b>💰 Total Amount: ₹${order.totalAmount}</b>
------------------------
<i>Check Admin Dashboard for more details.</i>
    `.trim();

    try {
      await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: TELEGRAM_CHAT_ID,
          text: message,
          parse_mode: 'HTML'
        })
      });
    } catch (err) {
      console.error("Telegram notification failed:", err);
    }
  };

  const handlePlaceOrder = async () => {
    if (deliveryType === DeliveryType.DELIVERY && (!address.roomNo || address.phoneNumber.length !== 10)) {
      setView('PROFILE');
      setShowAddressForm(true);
      setIsCartOpen(false);
      return;
    }
    
    if (deliveryType === DeliveryType.PICKUP && address.phoneNumber.length !== 10) {
      setView('PROFILE');
      setShowAddressForm(true);
      setIsCartOpen(false);
      return;
    }

    if (!isStoreOpen) {
      alert("Store is currently closed.");
      return;
    }
    try {
      for (const item of cart) {
        const p = products.find(prod => prod.id === item.productId);
        if (!p || p.quantity < item.quantity) {
          alert(`Sorry, stock for ${p?.name || 'an item'} just changed. Please adjust your cart.`);
          return;
        }
      }

      const orderData = {
        userId: user.id,
        userEmail: user.email,
        items: cart.map(item => {
          const p = products.find(prod => prod.id === item.productId)!;
          return { productId: p.id, name: p.name, quantity: item.quantity, price: p.sellingPrice, image: p.image };
        }),
        totalAmount: cartTotal + actualDeliveryCharge,
        deliveryFee: actualDeliveryCharge,
        status: OrderStatus.ORDERED,
        deliveryType: deliveryType,
        address: address,
        timestamp: Date.now()
      };
      
      const docRef = await addDoc(collection(db, "orders"), orderData);
      const finalOrder = { ...orderData, id: docRef.id };

      // Inventory decrement
      for (const item of cart) {
        const p = products.find(prod => prod.id === item.productId);
        if (p) await updateDoc(doc(db, "products", p.id), { quantity: Math.max(0, p.quantity - item.quantity) });
      }

      // Trigger Telegram Notification
      await sendTelegramNotification(finalOrder);

      setCart([]);
      setIsCartOpen(false);
      setView('ORDERS');
      alert("Order placed successfully!");
    } catch (err) {
      alert("Order failed.");
    }
  };

  const handleDemandSubmit = async () => {
    const length = demandText.length;
    if (length === 0) return;
    if (length > 15) {
      alert("Demand must be within 15 characters.");
      return;
    }
    try {
      await addDoc(collection(db, "feedback"), {
        userId: user.id,
        email: user.email,
        comment: demandText,
        type: 'DEMAND',
        timestamp: Date.now()
      });
      alert("Demand sent!"); 
      setDemandText("");
    } catch (e) { alert("Failed to send demand."); }
  };

  const feedbackChars = feedbackText.length;
  const demandChars = demandText.length;

  return (
    <div className="pb-24 min-h-screen bg-[#020202]">
      <Navbar 
        userName={user.name} 
        onLogout={onLogout} 
        rightElement={
          <div className="flex bg-white/5 p-1 rounded-full border border-white/10 overflow-hidden flex-shrink-0">
            {['SHOP', 'ORDERS', 'PROFILE'].map((v) => (
              <button 
                key={v}
                onClick={() => setView(v as any)}
                className={`px-2.5 md:px-4 py-1.5 rounded-full text-[8px] md:text-[10px] font-black tracking-tighter transition-all whitespace-nowrap ${view === v ? 'bg-white text-black' : 'text-gray-500 hover:text-white'}`}
              >
                {v}
              </button>
            ))}
          </div>
        }
      />
      
      <div className="max-w-7xl mx-auto px-4 mt-8">
        
        {/* SHOP VIEW */}
        {view === 'SHOP' && (
          <div className="max-w-5xl mx-auto animate-in fade-in slide-in-from-bottom-2 duration-300">
             <div className="flex justify-between items-end mb-8">
               <div>
                 <h2 className="text-xl md:text-3xl font-black tracking-tighter uppercase">Midnight Cravings</h2>
                 <p className="text-gray-500 text-[9px] md:text-xs mt-0.5 uppercase tracking-widest">KP7AB Special &bull; {isStoreOpen ? '🔥 Open Now' : '🌙 Shop Closed'}</p>
               </div>
               {!isStoreOpen && <span className="text-[8px] md:text-[10px] font-bold text-red-500 uppercase bg-red-500/10 px-2 md:px-3 py-0.5 md:py-1 rounded-full border border-red-500/20">Offline</span>}
             </div>

             {products.length === 0 ? (
               <div className="text-center py-16 bg-white/5 rounded-3xl border border-white/5 border-dashed">
                 <p className="text-gray-500 text-sm">Inventory empty...</p>
               </div>
             ) : (
               <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
                  {products.map(p => {
                    const inCart = cart.find(item => item.productId === p.id);
                    const isMaxedOut = inCart && inCart.quantity >= p.quantity;
                    
                    return (
                      <Card key={p.id} className="group p-3 md:p-4 transition-all hover:border-white/20 relative">
                        <div className="relative aspect-square mb-3 md:mb-4 overflow-hidden rounded-xl md:rounded-2xl bg-white/5">
                          <img src={p.image || 'https://via.placeholder.com/300'} className="w-full h-full object-cover transition-transform group-hover:scale-105" />
                          <div className="absolute top-2 right-2 bg-black/60 px-2 py-0.5 rounded-lg border border-white/10">
                             <p className="text-[8px] font-black text-white uppercase tracking-widest">{p.quantity} Left</p>
                          </div>
                          {p.quantity <= 0 && (
                            <div className="absolute inset-0 bg-black/80 backdrop-blur-[2px] flex items-center justify-center">
                              <span className="text-[9px] font-black text-white uppercase tracking-widest bg-red-600 px-2 py-0.5 rounded">SOLD OUT</span>
                            </div>
                          )}
                        </div>
                        <div className="flex justify-between items-start mb-2 md:mb-3">
                          <h4 className="text-[11px] md:text-sm font-bold truncate pr-2 uppercase">{p.name}</h4>
                          <span className="text-[11px] md:text-sm font-black">₹{p.sellingPrice}</span>
                        </div>
                        
                        {inCart ? (
                          <div className="flex items-center justify-between bg-white/10 rounded-xl p-1">
                            <button onClick={() => removeFromCart(p.id)} className="w-7 h-7 md:w-9 md:h-9 flex items-center justify-center text-sm font-bold hover:text-red-400">-</button>
                            <span className="text-xs md:text-sm font-black">{inCart.quantity}</span>
                            <button 
                              onClick={() => addToCart(p.id)} 
                              disabled={isMaxedOut}
                              className={`w-7 h-7 md:w-9 md:h-9 flex items-center justify-center text-sm font-bold ${isMaxedOut ? 'text-gray-700' : 'hover:text-green-400'}`}
                            >
                              +
                            </button>
                          </div>
                        ) : (
                          <Button 
                            variant="secondary" 
                            className="w-full !py-2 md:!py-3 !text-[9px] md:!text-[10px] font-black uppercase tracking-widest" 
                            onClick={() => addToCart(p.id)} 
                            disabled={p.quantity <= 0 || !isStoreOpen}
                          >
                            Add to Cart
                          </Button>
                        )}
                      </Card>
                    );
                  })}
               </div>
             )}

             <div className="mt-12 bg-white/5 border border-white/10 rounded-2xl p-6 md:p-8 max-w-2xl mx-auto">
               <h3 className="font-black text-lg md:text-xl mb-1 uppercase tracking-tight">Demand a Snack? 🍪</h3>
               <p className="text-[10px] md:text-sm text-gray-500 mb-5 uppercase tracking-wide">Tell us what's missing (Max 15 characters).</p>
               <div className="flex flex-col md:flex-row gap-2 relative">
                 <input 
                  type="text" 
                  maxLength={15}
                  placeholder="e.g. Sting, Kurkure" 
                  className={`flex-1 bg-black border ${demandChars > 15 ? 'border-red-500' : 'border-white/10'} rounded-xl px-4 md:px-6 py-2 md:py-3 text-xs md:text-sm focus:outline-none focus:border-white/30`}
                  value={demandText}
                  onChange={(e) => setDemandText(e.target.value)}
                 />
                 <Button className="!py-2 md:!py-3 !text-[10px] uppercase font-black" onClick={handleDemandSubmit} disabled={demandChars > 15 || demandChars === 0}>Submit</Button>
                 {demandChars > 0 && <span className={`absolute -bottom-5 right-2 text-[8px] font-black uppercase ${demandChars > 15 ? 'text-red-500' : 'text-gray-600'}`}>{demandChars} / 15</span>}
               </div>
             </div>
          </div>
        )}

        {/* ORDERS VIEW */}
        {view === 'ORDERS' && (
          <div className="max-w-2xl mx-auto space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="flex justify-between items-center">
              <h2 className="text-xl md:text-3xl font-black tracking-tighter uppercase">Live Tracking</h2>
              {activeOrders.length > 0 && (
                <a 
                  href={config.contactUrl || 'https://t.me/chigma_is'} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 bg-blue-500/10 text-blue-400 px-4 py-2 rounded-xl border border-blue-500/20 hover:bg-blue-500/20 transition-all active:scale-95 group"
                >
                  <span className="text-[10px] font-black uppercase tracking-widest">Contact us</span>
                  <svg className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                  </svg>
                </a>
              )}
            </div>
            
            {activeOrders.length === 0 ? (
              <Card className="text-center py-16 border-dashed">
                <p className="text-gray-500 text-sm italic">No active orders yet.</p>
                <Button variant="secondary" className="mt-4 !text-[10px] uppercase" onClick={() => setView('SHOP')}>Menu</Button>
              </Card>
            ) : (
              <div className="space-y-4">
                {activeOrders.map(o => (
                  <Card key={o.id} className="relative overflow-hidden !p-4 md:!p-6">
                    <div className="flex items-center gap-4 md:gap-6">
                      <div className="w-14 h-14 md:w-20 md:h-20 bg-white/5 rounded-2xl flex items-center justify-center text-2xl md:text-4xl animate-pulse">
                        {o.status === OrderStatus.ORDERED ? '🌙' : o.status === OrderStatus.PREPARING ? '👨‍🍳' : '🛵'}
                      </div>
                      <div className="flex-1">
                        <div className="flex justify-between items-start">
                          <div>
                            <p className="text-[9px] font-black text-yellow-500 uppercase tracking-widest">{o.status}</p>
                            <h4 className="text-base md:text-xl font-bold">₹{o.totalAmount} &bull; {o.items.length} Items</h4>
                            <p className="text-[8px] md:text-[10px] text-gray-500 mt-0.5 uppercase font-mono tracking-tighter">Order #{o.id.slice(-6)}</p>
                          </div>
                        </div>
                        
                        {o.deliveryType === DeliveryType.PICKUP && config.pickupInstruction && (
                          <div className="mt-3 bg-blue-500/10 border border-blue-500/20 p-3 rounded-xl">
                             <p className="text-[8px] font-black text-blue-400 uppercase tracking-widest mb-1">Pickup Instruction</p>
                             <p className="text-[10px] font-medium text-gray-300">{config.pickupInstruction}</p>
                          </div>
                        )}

                        <div className="mt-3 flex flex-wrap gap-2">
                          {o.items.map((it, i) => (
                            <div key={i} className="flex items-center gap-1.5 bg-white/10 px-2 py-1.5 rounded-xl border border-white/5">
                               <img src={it.image} className="w-5 h-5 md:w-6 md:h-6 object-cover rounded-md" />
                               <span className="text-[8px] md:text-[10px] text-gray-300 font-black uppercase">{it.quantity}x {it.name}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>
        )}

        {/* PROFILE VIEW */}
        {view === 'PROFILE' && (
          <div className="max-w-4xl mx-auto space-y-10 pb-20 animate-in fade-in slide-in-from-bottom-2 duration-300">
            <div className="flex flex-col md:flex-row items-center gap-6 md:gap-10">
               <div className="w-24 h-24 md:w-32 md:h-32 rounded-full bg-gradient-to-br from-white/20 to-transparent p-1 shadow-2xl">
                 <div className="w-full h-full rounded-full bg-black flex items-center justify-center text-4xl md:text-5xl">👤</div>
               </div>
               <div className="text-center md:text-left">
                  <h2 className="text-2xl md:text-4xl font-black tracking-tighter uppercase mb-1">{user.name}</h2>
                  <p className="text-gray-500 font-mono text-[10px] md:text-xs">{user.email}</p>
                  <div className="flex gap-2 mt-3 justify-center md:justify-start">
                    <span className="bg-white/10 text-[8px] md:text-[10px] font-black px-3 md:px-4 py-1 rounded-full text-gray-400 border border-white/5 uppercase">KP7AB RESIDENT</span>
                    <span className="bg-yellow-500/10 text-[8px] md:text-[10px] font-black px-3 md:px-4 py-1 rounded-full text-yellow-500 border border-yellow-500/20 uppercase">PRO OWL</span>
                  </div>
               </div>
            </div>

            <div className="grid grid-cols-2 gap-4 md:gap-6">
              <Card className="!p-6 md:!p-8 text-center bg-gradient-to-b from-white/[0.03] to-transparent">
                <p className="text-[9px] text-gray-500 font-black uppercase tracking-widest mb-1">Lifetime Bites</p>
                <p className="text-2xl md:text-4xl font-black">{lifetimeStats.count}</p>
              </Card>
              <Card className="!p-6 md:!p-8 text-center bg-gradient-to-b from-white/[0.03] to-transparent">
                <p className="text-[9px] text-gray-500 font-black uppercase tracking-widest mb-1">Active</p>
                <p className="text-2xl md:text-4xl font-black text-yellow-500">{activeOrders.length}</p>
              </Card>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-10">
               <Card className="!p-6 md:!p-8 border-white/10">
                  <div className="flex justify-between items-center mb-6 md:mb-8">
                    <h3 className="font-black text-lg md:text-xl tracking-tighter uppercase">Address Book</h3>
                    {!showAddressForm && (
                      <button onClick={() => setShowAddressForm(true)} className="text-[8px] md:text-[10px] font-black text-blue-500 uppercase tracking-widest hover:underline">Update</button>
                    )}
                  </div>

                  {showAddressForm ? (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-[8px] font-bold text-gray-500 uppercase ml-1">Block</label>
                          <select 
                            value={address.block} 
                            onChange={e => setAddress({...address, block: e.target.value as any})}
                            className="w-full bg-black border border-white/10 rounded-xl px-3 py-2.5 text-xs"
                          >
                            <option value="A">Block A</option>
                            <option value="B">Block B</option>
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label className="text-[8px] font-bold text-gray-500 uppercase ml-1">Floor</label>
                          <select 
                            value={address.floor} 
                            onChange={e => setAddress({...address, floor: parseInt(e.target.value) as any})}
                            className="w-full bg-black border border-white/10 rounded-xl px-3 py-2.5 text-xs"
                          >
                            {[0,1,2,3,4].map(f => <option key={f} value={f}>{f} Floor</option>)}
                          </select>
                        </div>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[8px] font-bold text-gray-500 uppercase ml-1">Room No</label>
                        <input 
                          placeholder="e.g. 302"
                          value={address.roomNo}
                          onChange={e => setAddress({...address, roomNo: e.target.value})}
                          className="w-full bg-black border border-white/10 rounded-xl px-3 py-2.5 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[8px] font-bold text-gray-500 uppercase ml-1">Phone</label>
                        <input 
                          placeholder="10-digit mobile"
                          maxLength={10}
                          value={address.phoneNumber}
                          onChange={e => setAddress({...address, phoneNumber: e.target.value.replace(/\D/g, '')})}
                          className="w-full bg-black border border-white/10 rounded-xl px-3 py-2.5 text-xs tracking-widest font-mono"
                        />
                      </div>
                      <div className="flex gap-2 pt-2">
                        <Button variant="ghost" className="flex-1 !text-[9px] uppercase" onClick={() => setShowAddressForm(false)}>Cancel</Button>
                        <Button className="flex-[2] !py-2.5 !text-[9px] uppercase" onClick={saveAddressGlobally}>Save</Button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                       <div className="flex items-center gap-4 bg-white/5 p-4 rounded-2xl border border-white/5">
                          <span className="text-xl md:text-2xl">📍</span>
                          <div>
                             <p className="text-[8px] text-gray-500 font-black uppercase">Primary Location</p>
                             <p className="text-xs md:text-sm font-bold uppercase">Room {address.roomNo || '--'} &bull; Floor {address.floor}</p>
                             <p className="text-[9px] text-gray-400 font-medium uppercase">Block {address.block}, Hostel KP7AB</p>
                          </div>
                       </div>
                       <div className="flex items-center gap-4 bg-white/5 p-4 rounded-2xl border border-white/5">
                          <span className="text-xl md:text-2xl">📞</span>
                          <div>
                             <p className="text-[8px] text-gray-500 font-black uppercase">Contact Info</p>
                             <p className="text-xs md:text-sm font-bold">{address.phoneNumber || 'Not provided'}</p>
                          </div>
                       </div>
                    </div>
                  )}
               </Card>

               <Card className="!p-6 md:!p-8 flex flex-col max-h-[500px]">
                  <h3 className="font-black text-lg md:text-xl tracking-tighter mb-6 uppercase">Order History</h3>
                  <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar space-y-3">
                    {orderHistory.length === 0 ? (
                      <p className="text-[10px] text-gray-600 italic py-6 text-center uppercase">History empty...</p>
                    ) : (
                      orderHistory.map(o => (
                        <div key={o.id} className="p-3 bg-white/[0.02] border border-white/5 rounded-xl flex justify-between items-center group">
                           <div>
                              <p className="text-[10px] font-black text-white"># {o.id.slice(-6)}</p>
                              <p className="text-[8px] text-gray-500 mt-0.5 uppercase tracking-tighter font-medium">{new Date(o.timestamp).toLocaleDateString()}</p>
                           </div>
                           <div className="text-right">
                              <p className="text-xs font-black">₹{o.totalAmount}</p>
                              <span className={`text-[8px] uppercase font-black tracking-widest ${o.status === OrderStatus.DELIVERED ? 'text-green-500' : 'text-red-500'}`}>
                                {o.status}
                              </span>
                           </div>
                        </div>
                      ))
                    )}
                  </div>
               </Card>

               <Card className="!p-6 md:!p-8 md:col-span-2 border-white/10">
                  <h3 className="font-black text-lg md:text-xl tracking-tighter mb-1 uppercase">Share Feedback 📣</h3>
                  <p className="text-[10px] md:text-xs text-gray-500 mb-5 uppercase tracking-wide">Help us improve the late-night experience (Max 500 characters).</p>
                  <div className="space-y-3 relative">
                    <textarea 
                      maxLength={500}
                      placeholder="Tell us what you think or report an issue..." 
                      className={`w-full bg-black border ${feedbackChars > 500 ? 'border-red-500' : 'border-white/10'} rounded-2xl px-4 py-3 text-xs md:text-sm focus:outline-none focus:border-white/30 h-24 md:h-32`}
                      value={feedbackText}
                      onChange={(e) => setFeedbackText(e.target.value)}
                    />
                    <div className="flex justify-between items-center">
                      <span className={`text-[8px] font-black uppercase ${feedbackChars > 500 ? 'text-red-500' : 'text-gray-600'}`}>{feedbackChars} / 500 characters</span>
                      <Button 
                        className="!py-2.5 md:!py-3 !px-8 !text-[10px] uppercase font-black" 
                        onClick={handleFeedbackSubmit}
                        disabled={isSubmittingFeedback || !feedbackText.trim() || feedbackChars > 500}
                      >
                        {isSubmittingFeedback ? "Sending..." : "Submit Feedback"}
                      </Button>
                    </div>
                  </div>
               </Card>
            </div>
            
            <Card className="!bg-gradient-to-r from-black via-[#080808] to-black border-yellow-500/20 !p-6 md:!p-10 shadow-2xl">
               <div className="flex flex-col md:flex-row justify-between items-center gap-6 text-center md:text-left">
                  <div className="space-y-1">
                     <h4 className="text-lg md:text-xl font-black text-white tracking-tighter uppercase">Support Line</h4>
                     <p className="text-[10px] md:text-xs text-gray-500 uppercase tracking-wide">Missing items or delivery issues?</p>
                     <p className="text-[9px] md:text-[10px] font-black text-yellow-500 uppercase bg-yellow-500/10 inline-block px-3 py-1 rounded-full mt-2 font-mono">
                       {SUPPORT_EMAIL}
                     </p>
                  </div>
                  <Button variant="primary" className="!px-8 !rounded-full !py-3 shadow-xl shadow-white/5 font-black uppercase tracking-widest !text-[10px]" onClick={() => window.location.href = `mailto:${SUPPORT_EMAIL}`}>Email Now</Button>
               </div>
            </Card>
          </div>
        )}
      </div>

      <div className="fixed bottom-6 md:bottom-8 right-6 md:right-8 z-[100] flex flex-col items-end gap-3 md:gap-4">
        {cart.length > 0 && !isCartOpen && (
          <button 
            onClick={() => setIsCartOpen(true)}
            className="flex items-center gap-2 md:gap-3 bg-white text-black pl-4 md:pl-5 pr-3 md:pr-4 py-3 md:py-4 rounded-full shadow-2xl shadow-white/20 hover:scale-105 transition-all group active:scale-95"
          >
            <div className="flex flex-col items-start">
               <span className="text-[8px] md:text-[9px] font-black uppercase tracking-widest leading-none">Box</span>
               <span className="text-xs md:text-sm font-black">₹{cartTotal + actualDeliveryCharge}</span>
            </div>
            <div className="w-8 h-8 md:w-10 md:h-10 bg-black text-white rounded-full flex items-center justify-center relative">
               {CART_ICON}
               <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[8px] font-black i-3.5 h-3.5 flex items-center justify-center rounded-full border border-white">{cart.reduce((s, i) => s + i.quantity, 0)}</span>
            </div>
          </button>
        )}

        {isCartOpen && (
          <div className="animate-in slide-in-from-bottom duration-300 fixed bottom-4 left-4 right-4 md:left-auto md:right-8 md:bottom-8 md:w-[380px] md:max-w-none z-[110]">
             <Card className="!p-0 border-white/20 shadow-[0_30px_60px_-15px_rgba(255,255,255,0.1)] overflow-hidden">
                <div className="bg-white/5 p-4 md:p-6 border-b border-white/10 flex justify-between items-center">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 bg-white/5 rounded-lg">{CART_ICON}</div>
                    <h3 className="font-black text-lg md:text-xl tracking-tighter uppercase">My Box</h3>
                  </div>
                  <button onClick={() => setIsCartOpen(false)} className="text-gray-500 hover:text-white text-lg">✕</button>
                </div>
                
                <div className="p-5 md:p-6">
                  {(config.deliveryEnabled && config.pickupEnabled) && (
                    <div className="flex bg-white/5 p-1 rounded-xl mb-4 border border-white/5">
                      <button 
                        onClick={() => setDeliveryType(DeliveryType.DELIVERY)}
                        className={`flex-1 py-1.5 text-[8px] font-black uppercase rounded-lg transition-all ${deliveryType === DeliveryType.DELIVERY ? 'bg-white text-black' : 'text-gray-500'}`}
                      >
                        Delivery
                      </button>
                      <button 
                        onClick={() => setDeliveryType(DeliveryType.PICKUP)}
                        className={`flex-1 py-1.5 text-[8px] font-black uppercase rounded-lg transition-all ${deliveryType === DeliveryType.PICKUP ? 'bg-white text-black' : 'text-gray-500'}`}
                      >
                        Pickup
                      </button>
                    </div>
                  )}

                  <div className="space-y-3 max-h-[30vh] overflow-y-auto pr-2 custom-scrollbar mb-5">
                    {cart.map(item => {
                      const p = products.find(prod => prod.id === item.productId);
                      if (!p) return null;
                      const isMaxedOut = item.quantity >= p.quantity;
                      return (
                        <div key={item.productId} className="flex justify-between items-center group">
                          <div className="flex items-center gap-3">
                             <div className="w-8 h-8 md:w-10 md:h-10 rounded-lg overflow-hidden bg-white/5">
                               <img src={p.image} className="w-full h-full object-cover" />
                             </div>
                             <div>
                               <p className="text-[10px] md:text-xs font-bold text-white uppercase">{p.name}</p>
                               <p className="text-[8px] md:text-[9px] text-gray-500 uppercase">₹{p.sellingPrice} unit &bull; {p.quantity} left</p>
                             </div>
                          </div>
                          <div className="flex items-center gap-2 bg-white/5 rounded-lg p-0.5">
                             <button onClick={() => removeFromCart(p.id)} className="w-6 h-6 flex items-center justify-center text-gray-500 hover:text-white text-sm">-</button>
                             <span className="text-[10px] font-black">{item.quantity}</span>
                             <button 
                               onClick={() => addToCart(p.id)} 
                               disabled={isMaxedOut}
                               className={`w-6 h-6 flex items-center justify-center text-sm ${isMaxedOut ? 'text-gray-800' : 'text-gray-500 hover:text-white'}`}
                             >
                               +
                             </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="border-t border-white/10 pt-5 space-y-2.5 mb-5">
                     <div className="flex justify-between text-[9px] text-gray-500 font-bold uppercase tracking-widest">
                       <span>Items Total</span>
                       <span>₹{cartTotal}</span>
                     </div>
                     {deliveryType === DeliveryType.DELIVERY && (
                       <div className="flex justify-between text-[9px] text-gray-500 font-bold uppercase tracking-widest">
                         <span>Delivery Fee</span>
                         <span className={actualDeliveryCharge === 0 ? 'text-green-500' : ''}>{actualDeliveryCharge === 0 ? 'FREE' : `₹${actualDeliveryCharge}`}</span>
                       </div>
                     )}
                     <div className="flex justify-between text-xl md:text-2xl font-black pt-1.5 text-white tracking-tighter">
                       <span>TOTAL</span>
                       <span>₹{cartTotal + actualDeliveryCharge}</span>
                     </div>
                  </div>

                  <div className="space-y-3">
                     <div className="p-3 bg-white/5 rounded-2xl border border-white/5">
                        <div className="flex justify-between items-center mb-0.5">
                          <p className="text-[8px] font-black text-gray-500 uppercase tracking-widest">
                            {deliveryType === DeliveryType.DELIVERY ? 'Destination' : 'Pickup Point'}
                          </p>
                          {deliveryType === DeliveryType.DELIVERY && (
                            <button onClick={() => { setView('PROFILE'); setIsCartOpen(false); }} className="text-[8px] font-black text-blue-500 uppercase underline">Change</button>
                          )}
                        </div>
                        {deliveryType === DeliveryType.DELIVERY ? (
                          <>
                            <p className="text-xs md:text-sm font-black uppercase">ROOM {address.roomNo || '--'} &bull; FL {address.floor}</p>
                            <p className="text-[8px] text-gray-400 mt-0.5 uppercase tracking-tighter">BLOCK {address.block} &bull; KP7AB</p>
                          </>
                        ) : (
                          <>
                            <p className="text-xs md:text-sm font-black uppercase">
                              ROOM {config.pickupLocation?.roomNo || '--'} &bull; FL {config.pickupLocation?.floor || 0}
                            </p>
                            <p className="text-[8px] text-gray-400 mt-0.5 uppercase tracking-tighter">
                              BLOCK {config.pickupLocation?.block || 'A'} &bull; BY KP7AB
                            </p>
                            
                            {config.pickupInstruction && (
                              <div className="mt-2 border-t border-white/5 pt-2">
                                <p className="text-[7px] font-black text-blue-400 uppercase tracking-widest leading-none">Note</p>
                                <p className="text-[9px] font-medium text-gray-400 line-clamp-2 mt-0.5">{config.pickupInstruction}</p>
                              </div>
                            )}
                          </>
                        )}
                     </div>
                     <Button className="w-full !py-3.5 md:!py-4 font-black text-xs tracking-widest shadow-2xl shadow-white/10 uppercase" onClick={handlePlaceOrder} disabled={cart.length === 0 || !isStoreOpen}>Confirm Order</Button>
                     <p className="text-[8px] text-center text-gray-600 font-black uppercase tracking-widest">Cash on Delivery Only</p>
                  </div>
                </div>
             </Card>
          </div>
        )}
      </div>
    </div>
  );
};

export default ConsumerDashboard;
