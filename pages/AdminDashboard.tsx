
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { User, Product, Order, StoreConfig, Feedback, OrderStatus, DeliveryType, Address } from '../types';
import { Navbar, Card, Button } from '../components/Layout';
import { db, doc, updateDoc, addDoc, collection, deleteDoc, setDoc } from '../firebase';

interface Props {
  user: User;
  onLogout: () => void;
  products: Product[];
  orders: Order[];
  config: StoreConfig;
  feedback: Feedback[];
}

const AdminDashboard: React.FC<Props> = ({ user, onLogout, products, orders, config, feedback }) => {
  const [tab, setTab] = useState<'OVERVIEW' | 'ORDERS' | 'PRODUCTS' | 'FEEDBACK' | 'CONFIG'>('OVERVIEW');
  const [orderFilter, setOrderFilter] = useState<'ALL' | 'DELIVERY' | 'PICKUP'>('ALL');
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [newItem, setNewItem] = useState({ name: '', costPrice: 0, sellingPrice: 0, quantity: 0, image: '' });
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(() => {
    return localStorage.getItem('lk_admin_sound') !== 'false';
  });

  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    audioRef.current = new Audio('https://assets.mixkit.co/active_storage/sfx/2358/2358-preview.mp3');
    audioRef.current.volume = 0.5;
  }, []);

  const playPing = () => {
    if (!soundEnabled || !audioRef.current) return;
    audioRef.current.currentTime = 0;
    audioRef.current.play().catch(e => console.debug("Audio play blocked", e));
  };

  const toggleSound = () => {
    const newVal = !soundEnabled;
    setSoundEnabled(newVal);
    localStorage.setItem('lk_admin_sound', newVal.toString());
    if (newVal) playPing();
  };

  const prevOrdersCount = useRef(orders.length);
  useEffect(() => {
    if (orders.length > prevOrdersCount.current) {
      const latestOrder = orders[0];
      if (latestOrder && (Date.now() - latestOrder.timestamp < 30000)) {
        playPing();
      }
    }
    prevOrdersCount.current = orders.length;
  }, [orders, soundEnabled]);

  const stats = useMemo(() => {
    const delivered = orders.filter(o => o.status === OrderStatus.DELIVERED);
    const revenue = delivered.reduce((sum, o) => sum + o.totalAmount, 0);
    let totalCost = 0;
    const itemSales: Record<string, { name: string; qty: number }> = {};

    delivered.forEach(o => o.items.forEach(it => {
      const p = products.find(prod => prod.id === it.productId);
      totalCost += (p?.costPrice || 0) * it.quantity;
      if (!itemSales[it.productId]) itemSales[it.productId] = { name: it.name, qty: 0 };
      itemSales[it.productId].qty += it.quantity;
    }));

    const mostOrdered = Object.values(itemSales).sort((a, b) => b.qty - a.qty)[0] || { name: '--', qty: 0 };

    return {
      revenue,
      totalCost,
      profit: revenue - totalCost,
      pending: orders.filter(o => o.status === OrderStatus.ORDERED || o.status === OrderStatus.PREPARING).length,
      mostOrdered
    };
  }, [orders, products]);

  const filteredOrders = useMemo(() => {
    return orders.filter(o => {
      const matchesSearch = o.address?.roomNo.toLowerCase().includes(search.toLowerCase()) || o.address?.phoneNumber.includes(search);
      const matchesFilter = orderFilter === 'ALL' || o.deliveryType === orderFilter;
      const isLive = o.status === OrderStatus.ORDERED || o.status === OrderStatus.PREPARING;
      return matchesSearch && matchesFilter && isLive;
    });
  }, [orders, orderFilter, search]);

  const updateStatus = async (id: string, status: OrderStatus) => {
    const orderToUpdate = orders.find(o => o.id === id);
    if (!orderToUpdate) return;

    if (status === OrderStatus.CANCELLED && orderToUpdate.status !== OrderStatus.CANCELLED) {
      for (const item of orderToUpdate.items) {
        const product = products.find(p => p.id === item.productId);
        if (product) {
          await updateDoc(doc(db, "products", product.id), {
            quantity: product.quantity + item.quantity
          });
        }
      }
    }

    await updateDoc(doc(db, "orders", id), { status });
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 102400) {
        alert("Image must be under 100KB.");
        e.target.value = "";
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => setNewItem({ ...newItem, image: reader.result as string });
      reader.readAsDataURL(file);
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const updateConfig = async (updates: Partial<StoreConfig>) => {
    await setDoc(doc(db, "settings", "storeConfig"), updates, { merge: true });
  };

  const updatePickupLoc = async (updates: Partial<Address>) => {
    const currentLoc = config.pickupLocation || {};
    await setDoc(doc(db, "settings", "storeConfig"), {
      pickupLocation: { ...currentLoc, ...updates }
    }, { merge: true });
  };

  const openEditModal = (p: Product) => {
    setEditingProduct(p);
    setNewItem({
      name: p.name,
      costPrice: p.costPrice,
      sellingPrice: p.sellingPrice,
      quantity: p.quantity,
      image: p.image
    });
    setShowAdd(true);
  };

  const closeRegistryModal = () => {
    setShowAdd(false);
    setEditingProduct(null);
    setNewItem({ name: '', costPrice: 0, sellingPrice: 0, quantity: 0, image: '' });
  };

  const handleRegistrySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItem.image) { alert("Visual asset missing."); return; }
    
    try {
      if (editingProduct) {
        await updateDoc(doc(db, "products", editingProduct.id), {
          ...newItem,
          category: 'Snacks'
        });
      } else {
        await addDoc(collection(db, "products"), {
          ...newItem,
          category: 'Snacks'
        });
      }
      closeRegistryModal();
    } catch (err) {
      alert("Database error.");
    }
  };

  return (
    <div className="min-h-screen bg-black pb-12 selection:bg-white selection:text-black">
      <Navbar 
        userName="Admin" 
        rightElement={
          <div className="flex items-center gap-3">
            <button 
              onClick={onLogout} 
              className="text-[9px] md:text-[10px] font-black uppercase tracking-widest text-red-500/80 hover:text-red-500 px-3 md:px-5 py-2 md:py-2.5 border border-red-500/10 rounded-xl bg-red-500/5 transition-all shadow-lg shadow-red-500/5"
            >
              Log Out
            </button>
            <button onClick={() => setIsMenuOpen(true)} className="p-3 bg-white/5 hover:bg-white/10 rounded-2xl active:scale-95 transition-all border border-white/5">
              <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
          </div>
        }
      />

      {isMenuOpen && (
        <div className="fixed inset-0 z-[150] bg-black/95 backdrop-blur-3xl flex flex-col animate-in fade-in duration-300">
          <div className="flex justify-end p-6 md:p-10">
            <button onClick={() => setIsMenuOpen(false)} className="w-14 h-14 flex items-center justify-center bg-white/5 hover:bg-white/10 rounded-full border border-white/5 text-2xl font-light transition-all active:scale-90">✕</button>
          </div>
          <div className="flex-1 flex flex-col justify-center items-center gap-10 md:gap-14">
            {['OVERVIEW', 'ORDERS', 'PRODUCTS', 'FEEDBACK', 'CONFIG'].map((t) => (
              <button 
                key={t}
                onClick={() => { setTab(t as any); setIsMenuOpen(false); }}
                className={`text-2xl md:text-4xl font-black uppercase tracking-[0.3em] transition-all hover:scale-105 active:scale-95 ${tab === t ? 'text-white border-b-4 border-white pb-3' : 'text-gray-800 hover:text-gray-400'}`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="max-w-5xl mx-auto px-4 mt-10 space-y-10">
        
        {tab === 'OVERVIEW' && (
          <div className="space-y-8 animate-in fade-in duration-500">
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <Card className="!p-6 flex flex-col items-center justify-center border-white/5 bg-white/[0.01]">
                <p className="text-[9px] text-gray-500 font-black uppercase tracking-[0.3em] mb-2">Revenue</p>
                <p className="text-2xl font-black text-white">₹{stats.revenue}</p>
              </Card>
              <Card className="!p-6 flex flex-col items-center justify-center border-white/5 bg-white/[0.01]">
                <p className="text-[9px] text-gray-500 font-black uppercase tracking-[0.3em] mb-2">Costing</p>
                <p className="text-2xl font-black text-red-500/60">₹{stats.totalCost}</p>
              </Card>
              <Card className="!p-6 flex flex-col items-center justify-center border-white/5 bg-white/[0.01]">
                <p className="text-[9px] text-gray-500 font-black uppercase tracking-[0.3em] mb-2">Profit</p>
                <p className="text-2xl font-black text-green-500">₹{stats.profit}</p>
              </Card>
              <Card className="!p-6 flex flex-col items-center justify-center border-white/5 bg-white/[0.01]">
                <p className="text-[9px] text-gray-500 font-black uppercase tracking-[0.3em] mb-2">Best Seller</p>
                <p className="text-[10px] font-black text-white uppercase truncate px-2 text-center">{stats.mostOrdered.name}</p>
              </Card>
              <Card className="!p-6 flex flex-col items-center justify-center border-white/5 bg-white/[0.01]">
                <p className="text-[9px] text-gray-500 font-black uppercase tracking-[0.3em] mb-2">Pending</p>
                <p className="text-2xl font-black text-yellow-500">{stats.pending}</p>
              </Card>
              <Card className="!p-6 flex flex-col items-center justify-center border-white/5 bg-white/[0.01]">
                <p className="text-[9px] text-gray-500 font-black uppercase tracking-[0.3em] mb-2">Shop Status</p>
                <div className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${config.isOpen ? 'bg-green-500' : 'bg-red-500'}`}></span>
                  <p className="text-[10px] font-black uppercase tracking-widest text-white">{config.isOpen ? 'Online' : 'Offline'}</p>
                </div>
              </Card>
            </div>

            <div className="bg-[#050505] border border-white/5 rounded-3xl p-8 flex justify-center items-center">
              <div className="flex flex-col items-center">
                <p className="text-[10px] font-black uppercase tracking-[0.3em] text-gray-600 mb-3 text-center">Alert Tone</p>
                <div className="flex items-center gap-4">
                  <span className={`text-[11px] font-black uppercase ${soundEnabled ? 'text-white' : 'text-gray-800'}`}>{soundEnabled ? 'On' : 'Off'}</span>
                  <Toggle active={soundEnabled} onToggle={toggleSound} />
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'ORDERS' && (
          <div className="space-y-6 animate-in slide-in-from-bottom-2 duration-500">
            <div className="flex flex-col md:flex-row gap-4">
              <input 
                type="text" 
                placeholder="Search Room..." 
                className="w-full bg-white/[0.03] border border-white/5 rounded-2xl px-6 py-4 text-xs font-medium outline-none focus:border-white/20 transition-all placeholder:text-gray-800"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <div className="flex bg-white/5 rounded-2xl p-1 border border-white/5 self-start">
                {['ALL', 'DELIVERY', 'PICKUP'].map(f => (
                  <button key={f} onClick={() => setOrderFilter(f as any)}
                    className={`px-6 py-2 rounded-xl text-[9px] font-black uppercase transition-all ${orderFilter === f ? 'bg-white text-black' : 'text-gray-600'}`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredOrders.map(o => (
                <Card key={o.id} className="!p-6 border-white/5 flex flex-col justify-between hover:bg-white/[0.01] transition-all">
                  <div className="mb-6">
                    <div className="flex justify-between items-start gap-4 mb-6">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 mb-2">
                           <span className={`w-1.5 h-1.5 rounded-full ${o.deliveryType === 'DELIVERY' ? 'bg-green-500' : 'bg-blue-500'}`}></span>
                           <p className="text-[8px] font-black uppercase tracking-[0.3em] text-gray-500">{o.deliveryType}</p>
                        </div>
                        <h4 className="text-2xl font-black uppercase text-white tracking-tight">RM {o.address?.roomNo}</h4>
                        <p className="text-[9px] text-gray-700 font-black uppercase mt-1">BLOCK {o.address?.block} &bull; FL {o.address?.floor}</p>
                      </div>
                      <button 
                        onClick={() => copyToClipboard(o.address?.phoneNumber || '', o.id)}
                        className={`text-[10px] font-black px-4 py-3 rounded-xl border transition-all active:scale-95 ${copiedId === o.id ? 'bg-green-500 text-black border-green-500' : 'bg-white/5 border-white/5 text-gray-400'}`}
                      >
                        {copiedId === o.id ? 'DONE' : o.address?.phoneNumber}
                      </button>
                    </div>
                    
                    <div className="space-y-2 bg-black/40 p-5 rounded-2xl border border-white/5 max-h-36 overflow-y-auto no-scrollbar">
                      {o.items.map((it, i) => (
                        <div key={i} className="flex justify-between items-center text-[11px] font-medium text-gray-400">
                          <div className="flex items-center gap-3">
                             <img src={it.image} className="w-8 h-8 object-cover rounded-lg border border-white/5" />
                             <p><span className="text-white font-black mr-2">{it.quantity}x</span> {it.name}</p>
                          </div>
                          <p className="text-gray-700">₹{it.price * it.quantity}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between items-end mb-6 px-1">
                       <span className="text-[9px] font-black text-gray-800 uppercase tracking-widest">Total Bill</span>
                       <span className="text-2xl font-black text-white">₹{o.totalAmount}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <Button variant="danger" className="!py-4 !text-[10px] uppercase font-black border-none" onClick={() => updateStatus(o.id, OrderStatus.CANCELLED)}>Void</Button>
                      <Button variant="primary" className="!py-4 !text-[10px] uppercase font-black border-none" onClick={() => updateStatus(o.id, o.status === OrderStatus.ORDERED ? OrderStatus.PREPARING : OrderStatus.DELIVERED)}>
                        {o.status === OrderStatus.ORDERED ? 'Accept' : 'Finish'}
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
              {filteredOrders.length === 0 && (
                <div className="col-span-full py-24 text-center border-2 border-dashed border-white/5 rounded-[40px] opacity-20">
                  <p className="text-gray-500 text-[10px] font-black uppercase tracking-[0.8em]">No Orders</p>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'PRODUCTS' && (
          <div className="space-y-6 animate-in fade-in duration-500">
            <div className="flex justify-between items-center px-4">
               <h2 className="text-xl font-black uppercase tracking-tight text-white">Stock</h2>
               <button onClick={() => setShowAdd(true)} className="bg-white text-black px-6 py-2.5 rounded-full text-[10px] font-black uppercase tracking-widest hover:scale-105 transition-all">Add Item</button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {products.map(p => (
                <div key={p.id} className="bg-[#050505] border border-white/5 p-4 rounded-3xl flex justify-between items-center group transition-all hover:border-white/20">
                  <div className="flex items-center gap-5">
                    <div className="w-14 h-14 rounded-2xl overflow-hidden bg-black border border-white/5">
                      <img src={p.image} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" />
                    </div>
                    <div>
                      <p className="text-sm font-black uppercase text-white leading-tight">{p.name}</p>
                      <p className={`text-[9px] font-black uppercase mt-1 ${p.quantity <= 0 ? 'text-red-500' : 'text-gray-700'}`}>
                        ₹{p.sellingPrice} &bull; {p.quantity <= 0 ? 'Empty' : `Qty: ${p.quantity}`}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => openEditModal(p)} className="bg-white/5 p-3 rounded-xl hover:bg-white/10">
                      <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                    </button>
                    <button onClick={() => { if(confirm('Remove?')) deleteDoc(doc(db, "products", p.id)) }} className="bg-red-500/5 p-3 rounded-xl hover:bg-red-500/20">
                      <svg className="w-4 h-4 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'FEEDBACK' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {feedback.map(f => (
              <Card key={f.id} className="!p-5 border-white/5 relative bg-white/[0.01]">
                <div className="flex justify-between items-start mb-3">
                  <span className={`text-[7px] font-black uppercase px-2 py-0.5 rounded border ${f.type === 'DEMAND' ? 'border-blue-500/20 text-blue-400' : 'border-yellow-500/20 text-yellow-400'}`}>{f.type}</span>
                  <button onClick={() => deleteDoc(doc(db, "feedback", f.id))} className="text-red-500 text-[8px] font-black uppercase opacity-20 hover:opacity-100">Delete</button>
                </div>
                <p className="text-xs font-semibold leading-relaxed mb-4 text-gray-300">"{f.comment}"</p>
                <div className="flex justify-between items-center border-t border-white/5 pt-3">
                  <p className="text-[9px] text-gray-600 font-black uppercase">{f.email.split('@')[0]}</p>
                  <p className="text-[8px] text-gray-700 font-black uppercase">{new Date(f.timestamp).toLocaleDateString()}</p>
                </div>
              </Card>
            ))}
          </div>
        )}

        {tab === 'CONFIG' && (
          <div className="max-w-xl mx-auto space-y-6 animate-in slide-in-from-bottom-4 duration-500">
            <Card className="!p-8 space-y-8 border-white/5">
              <div className="space-y-6">
                <div className="flex justify-between items-center p-6 bg-white/[0.02] rounded-3xl border border-white/5">
                  <div className="space-y-1">
                    <p className="text-xs font-black uppercase text-white">Store Availability</p>
                    <p className="text-[9px] text-gray-700 font-bold uppercase">Main Switch</p>
                  </div>
                  <Toggle active={config.isOpen} onToggle={() => updateConfig({ isOpen: !config.isOpen })} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-6 bg-white/[0.02] rounded-3xl border border-white/5 flex flex-col items-center gap-4 text-center">
                    <p className="text-[9px] font-black uppercase tracking-widest text-gray-500">Delivery</p>
                    <Toggle active={config.deliveryEnabled} onToggle={() => updateConfig({ deliveryEnabled: !config.deliveryEnabled })} />
                  </div>
                  <div className="p-6 bg-white/[0.02] rounded-3xl border border-white/5 flex flex-col items-center gap-4 text-center">
                    <p className="text-[9px] font-black uppercase tracking-widest text-gray-500">Pickup</p>
                    <Toggle active={config.pickupEnabled} onToggle={() => updateConfig({ pickupEnabled: !config.pickupEnabled })} />
                  </div>
                </div>

                <div className="space-y-2 pt-4">
                   <label className="text-[8px] font-black text-gray-800 uppercase ml-2 tracking-widest">Contact Us Link (Telegram/URL)</label>
                   <input 
                     type="text"
                     placeholder="https://t.me/yourusername" 
                     value={config.contactUrl || ''} 
                     onChange={e => updateConfig({ contactUrl: e.target.value })}
                     className="w-full bg-black border border-white/5 rounded-2xl px-6 py-4 text-xs font-medium outline-none focus:border-white/20 transition-all"
                   />
                </div>

                <div className="space-y-2 pt-2">
                   <label className="text-[8px] font-black text-gray-800 uppercase ml-2 tracking-widest">Pickup Instructions for Consumer</label>
                   <textarea 
                     placeholder="e.g. Please wait near Block A gate." 
                     value={config.pickupInstruction || ''} 
                     onChange={e => updateConfig({ pickupInstruction: e.target.value })}
                     className="w-full bg-black border border-white/5 rounded-2xl px-6 py-4 text-xs font-medium outline-none focus:border-white/20 transition-all min-h-[100px]"
                   />
                </div>
              </div>
            </Card>

            {config.pickupEnabled && (
              <Card className="!p-8 space-y-6 border-blue-500/10 bg-blue-500/[0.01]">
                <h3 className="text-[10px] font-black uppercase tracking-[0.5em] text-blue-900 text-center">Pickup Address</h3>
                <div className="grid grid-cols-2 gap-4">
                   <div className="space-y-2">
                     <label className="text-[8px] font-black text-gray-800 uppercase ml-2">Block</label>
                     <select value={config.pickupLocation?.block || 'A'} onChange={e => updatePickupLoc({ block: e.target.value as any })} className="w-full bg-black border border-white/5 rounded-2xl px-5 py-4 text-[11px] font-black uppercase outline-none">
                       <option value="A">A-Block</option>
                       <option value="B">B-Block</option>
                     </select>
                   </div>
                   <div className="space-y-2">
                     <label className="text-[8px] font-black text-gray-800 uppercase ml-2">Floor</label>
                     <select value={config.pickupLocation?.floor || 0} onChange={e => updatePickupLoc({ floor: parseInt(e.target.value) as any })} className="w-full bg-black border border-white/5 rounded-2xl px-5 py-4 text-[11px] font-black uppercase outline-none">
                       {[0,1,2,3,4].map(f => <option key={f} value={f}>Floor {f}</option>)}
                     </select>
                   </div>
                   <div className="col-span-2 space-y-2">
                     <label className="text-[8px] font-black text-gray-800 uppercase ml-2">Room</label>
                     <input placeholder="Ex. 104" value={config.pickupLocation?.roomNo || ''} onChange={e => updatePickupLoc({ roomNo: e.target.value })} className="w-full bg-black border border-white/5 rounded-2xl px-6 py-5 text-sm font-black uppercase outline-none focus:border-blue-500/30 transition-all" />
                   </div>
                </div>
              </Card>
            )}
          </div>
        )}
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-[200] bg-black/98 flex items-center justify-center p-6 animate-in fade-in duration-500">
          <div className="w-full max-w-[440px] bg-[#050505] border border-white/10 rounded-[48px] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-500 relative">
            <div className="p-10 pb-6 flex justify-between items-center">
              <div>
                <h2 className="text-2xl font-black uppercase tracking-widest text-white leading-none">
                   {editingProduct ? 'Update' : 'Add Item'}
                </h2>
              </div>
              <button onClick={closeRegistryModal} className="w-10 h-10 flex items-center justify-center bg-white/[0.03] rounded-2xl text-gray-600 hover:text-white transition-colors">✕</button>
            </div>
            
            <form onSubmit={handleRegistrySubmit} className="p-10 pt-4 space-y-8">
              
              <div className="bg-white/[0.01] border border-white/5 p-6 rounded-[32px] flex items-center gap-6">
                <div className="w-24 h-24 rounded-3xl bg-black border border-white/5 flex-shrink-0 flex items-center justify-center overflow-hidden shadow-inner">
                  {newItem.image ? <img src={newItem.image} className="w-full h-full object-cover" /> : <span className="text-2xl opacity-10">📸</span>}
                </div>
                <div className="flex-1">
                  <p className="text-[8px] font-black text-gray-800 uppercase tracking-widest mb-3">Photo &lt; 100kb</p>
                  <label className="cursor-pointer">
                    <div className="inline-block py-2 px-5 bg-white text-black rounded-xl text-[9px] font-black uppercase tracking-widest active:scale-95 transition-all">Select</div>
                    <input type="file" accept="image/*" onChange={handleImageChange} className="hidden" />
                  </label>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[8px] font-black text-gray-800 uppercase ml-4 tracking-[0.3em]">Name</label>
                <input required placeholder="Item Title" className="w-full bg-transparent border-b border-white/10 px-4 py-4 text-sm font-bold text-white outline-none focus:border-white transition-all placeholder:text-gray-900" value={newItem.name} onChange={e => setNewItem({...newItem, name: e.target.value})} />
              </div>

              <div className="grid grid-cols-2 gap-8">
                <div className="space-y-1">
                  <label className="text-[8px] font-black text-gray-800 uppercase ml-4 tracking-[0.3em]">Buy (₹)</label>
                  <input type="number" required placeholder="0" className="w-full bg-transparent border-b border-white/10 px-4 py-4 text-sm font-bold text-white outline-none focus:border-white" value={newItem.costPrice || ''} onChange={e => setNewItem({...newItem, costPrice: parseInt(e.target.value)})} />
                </div>
                <div className="space-y-1">
                  <label className="text-[8px] font-black text-gray-800 uppercase ml-4 tracking-[0.3em]">Sell (₹)</label>
                  <input type="number" required placeholder="0" className="w-full bg-transparent border-b border-white/10 px-4 py-4 text-sm font-bold text-white outline-none focus:border-white" value={newItem.sellingPrice || ''} onChange={e => setNewItem({...newItem, sellingPrice: parseInt(e.target.value)})} />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[8px] font-black text-gray-800 uppercase ml-4 tracking-[0.3em]">Stock</label>
                <input type="number" required placeholder="Qty" className="w-full bg-transparent border-b border-white/10 px-4 py-4 text-sm font-bold text-white outline-none focus:border-white" value={newItem.quantity || ''} onChange={e => setNewItem({...newItem, quantity: parseInt(e.target.value)})} />
              </div>

              <div className="flex gap-4 pt-6 pb-6">
                <button type="button" onClick={closeRegistryModal} className="flex-1 py-4 text-[10px] font-black uppercase text-gray-700 hover:text-white transition-colors">Abort</button>
                <button type="submit" className="flex-[2] py-4.5 bg-white text-black rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-2xl active:scale-95 transition-all">
                  {editingProduct ? 'Update Store' : 'Add to Store'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

const Toggle: React.FC<{ active: boolean; onToggle: () => void }> = ({ active, onToggle }) => (
  <button 
    onClick={onToggle}
    className={`w-10 h-6 rounded-full relative transition-all duration-500 ${active ? 'bg-white' : 'bg-white/10'}`}
  >
    <div className={`absolute top-1 w-4 h-4 rounded-full transition-all duration-500 ${active ? 'left-5 bg-black' : 'left-1 bg-white/20'}`}></div>
  </button>
);

export default AdminDashboard;
