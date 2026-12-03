import React, { useCallback, useEffect, useState } from 'react';

const API_URL = 'http://localhost:5000/api';

const money = (v: number | string) => `Rp ${Number(v).toLocaleString('id-ID')}`;
const dt = (v: string) => new Date(v).toLocaleString('id-ID');

const ORDER_STATUSES = ['PENDING_PAYMENT', 'PAID', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED', 'REFUNDED'];
const DELIVERY_STATUSES = ['PENDING', 'PROCESSING', 'COMPLETED', 'CANCELLED'];

const statusBadge = (status: string) => {
  if (['COMPLETED', 'SUCCESS'].includes(status)) return 'bg-emerald-500/10 text-emerald-400';
  if (['PAID', 'PROCESSING'].includes(status)) return 'bg-blue-500/10 text-blue-400';
  if (['PENDING_PAYMENT', 'PENDING'].includes(status)) return 'bg-amber-500/10 text-amber-400';
  return 'bg-rose-500/10 text-rose-400';
};

type Tab = 'dashboard' | 'categories' | 'products' | 'orders' | 'payments' | 'topups' | 'users' | 'reports' | 'audit';

const emptyCategory = {
  name: '',
  slug: '',
  label: '',
  image: '',
  description: '',
  requiresServerId: false,
  isActive: true,
  sortOrder: 0
};

const emptyProduct = {
  categoryId: '',
  name: '',
  nominal: '',
  sku: '',
  pricingMode: 'MANUAL' as 'MANUAL' | 'AUTOMATIC',
  price: '',
  costPrice: '',
  marginPercent: '',
  description: '',
  isActive: true
};

const PAGE_SIZE = 10;

function TableControls({
  search,
  onSearchChange,
  page,
  pages,
  onPageChange,
  total,
  placeholder = 'Cari...'
}: {
  search: string;
  onSearchChange: (v: string) => void;
  page: number;
  pages: number;
  onPageChange: (p: number) => void;
  total: number;
  placeholder?: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 mb-4 text-xs">
      <input
        type="text"
        placeholder={placeholder}
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
        className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs w-64 focus:outline-none focus:border-blue-500"
      />
      <div className="flex items-center gap-2 text-slate-400 font-medium">
        <span>Total {total} data · Hal {page} / {pages}</span>
        <button
          onClick={() => onPageChange(Math.max(1, page - 1))}
          disabled={page <= 1}
          className="bg-slate-900 border border-slate-700 px-2.5 py-1 rounded-lg text-slate-200 disabled:opacity-40"
        >
          ‹ Prev
        </button>
        <button
          onClick={() => onPageChange(Math.min(pages, page + 1))}
          disabled={page >= pages}
          className="bg-slate-900 border border-slate-700 px-2.5 py-1 rounded-lg text-slate-200 disabled:opacity-40"
        >
          Next ›
        </button>
      </div>
    </div>
  );
}

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('admin_token') || '');
  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [loginError, setLoginError] = useState('');
  const [tab, setTab] = useState<Tab>('dashboard');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [stats, setStats] = useState<any>(null);
  const [categories, setCategories] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [topups, setTopups] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [reports, setReports] = useState<any>(null);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [histories, setHistories] = useState<any[]>([]);
  const [historyProduct, setHistoryProduct] = useState('');

  const [categoryForm, setCategoryForm] = useState({ ...emptyCategory });
  const [editingCategory, setEditingCategory] = useState<string | null>(null);
  const [productForm, setProductForm] = useState({ ...emptyProduct });
  const [editingProduct, setEditingProduct] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState<Record<string, string>>({});
  const [page, setPage] = useState<Record<string, number>>({});
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const paged = (rows: any[], key: string) => {
    const q = (search[key] || '').trim().toLowerCase();
    const filtered = q ? rows.filter((r) => JSON.stringify(r).toLowerCase().includes(q)) : rows;
    const total = filtered.length;
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const current = Math.min(page[key] || 1, pages);
    return { rows: filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE), total, pages, current };
  };
  const [reportRange, setReportRange] = useState({
    from: new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10),
    to: new Date().toISOString().slice(0, 10)
  });

  const [adjustUser, setAdjustUser] = useState<any>(null);
  const [adjustForm, setAdjustForm] = useState({ amount: '', reason: '' });

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 4000);
  };

  const api = useCallback(
    async (path: string, options: RequestInit = {}) => {
      const res = await fetch(API_URL + path, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...(options.headers || {})
        }
      });
      const text = await res.text();
      const data = text ? JSON.parse(text) : null;
      if (!res.ok) throw new Error((data && data.error) || 'Request gagal');
      return data;
    },
    [token]
  );

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    try {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(loginForm)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Login gagal');
      if (data.user.role !== 'ADMIN') throw new Error('Akses ditolak: bukan administrator');
      localStorage.setItem('admin_token', data.token);
      setToken(data.token);
    } catch (err: any) {
      setLoginError(err.message);
    }
  };

  const logout = () => {
    localStorage.removeItem('admin_token');
    setToken('');
  };

  const loadAll = useCallback(async () => {
    if (!token) return;
    setError('');
    try {
      const [s, c, p, o, pay, t, u, a] = await Promise.all([
        api('/admin/stats'),
        api('/admin/categories'),
        api('/admin/products'),
        api('/admin/orders' + (statusFilter ? `?status=${statusFilter}` : '')),
        api('/admin/payments'),
        api('/admin/topups'),
        api('/admin/users'),
        api('/admin/audit-logs')
      ]);
      setStats(s);
      setCategories(c);
      setProducts(p);
      setOrders(o);
      setPayments(pay);
      setTopups(t);
      setUsers(u);
      setAuditLogs(a);
    } catch (err: any) {
      setError(err.message);
      if (err.message.includes('token') || err.message.includes('denied')) logout();
    }
  }, [api, token, statusFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (tab === 'reports' && token) {
      api(`/admin/reports?from=${reportRange.from}&to=${reportRange.to}`)
        .then(setReports)
        .catch((err) => setError(err.message));
    }
  }, [tab, reportRange, api, token]);

  const saveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingCategory) {
        await api(`/admin/categories/${editingCategory}`, { method: 'PUT', body: JSON.stringify(categoryForm) });
        flash('Kategori diperbarui');
      } else {
        await api('/admin/categories', { method: 'POST', body: JSON.stringify(categoryForm) });
        flash('Kategori ditambahkan');
      }
      setCategoryForm({ ...emptyCategory });
      setEditingCategory(null);
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const deleteCategory = async (id: string) => {
    if (!confirm('Hapus/nonaktifkan kategori ini?')) return;
    try {
      const res = await api(`/admin/categories/${id}`, { method: 'DELETE' });
      flash(res.message);
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const saveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const body: any = {
        categoryId: productForm.categoryId,
        name: productForm.name,
        nominal: productForm.nominal,
        sku: productForm.sku || null,
        pricingMode: productForm.pricingMode,
        description: productForm.description,
        isActive: productForm.isActive
      };
      if (productForm.pricingMode === 'AUTOMATIC') {
        body.costPrice = Number(productForm.costPrice);
        body.marginPercent = Number(productForm.marginPercent);
      } else {
        body.price = Number(productForm.price);
      }

      if (editingProduct) {
        await api(`/admin/products/${editingProduct}`, { method: 'PUT', body: JSON.stringify(body) });
        flash('Produk diperbarui');
      } else {
        await api('/admin/products', { method: 'POST', body: JSON.stringify(body) });
        flash('Produk ditambahkan');
      }
      setProductForm({ ...emptyProduct });
      setEditingProduct(null);
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const deleteProduct = async (id: string) => {
    if (!confirm('Hapus/nonaktifkan produk ini?')) return;
    try {
      const res = await api(`/admin/products/${id}`, { method: 'DELETE' });
      flash(res.message);
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const loadHistories = async (productId: string) => {
    setHistoryProduct(productId);
    try {
      setHistories(await api(`/admin/products/${productId}/price-histories`));
    } catch (err: any) {
      setError(err.message);
    }
  };

  const updateOrderStatus = async (id: string, status: string, adminNotes?: string) => {
    let reason: string | undefined;
    if (['FAILED', 'CANCELLED', 'REFUNDED'].includes(status)) {
      const input = window.prompt('Alasan pembatalan/refund (wajib, minimal 5 karakter):', '');
      if (!input || input.trim().length < 5) {
        flash('Dibatalkan: alasan minimal 5 karakter');
        return;
      }
      reason = input.trim();
    }

    let confirmGatewayRefund = false;
    if (status === 'REFUNDED') {
      confirmGatewayRefund = window.confirm(
        'Pastikan refund gateway Midtrans sudah diproses di dashboard Midtrans. Lanjutkan tandai REFUNDED?'
      );
      if (!confirmGatewayRefund) return;
    }

    try {
      await api(`/admin/orders/${id}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status, adminNotes, reason, confirmGatewayRefund })
      });
      flash(`Status pesanan diubah ke ${status}`);
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const updateDeliveryStatus = async (id: string, deliveryStatus: string) => {
    try {
      await api(`/admin/orders/${id}/delivery`, {
        method: 'PUT',
        body: JSON.stringify({ deliveryStatus })
      });
      flash(`Status pengiriman diubah ke ${deliveryStatus}`);
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const toggleUser = async (user: any) => {
    try {
      await api(`/admin/users/${user.id}/status`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: !user.isActive })
      });
      flash(`User ${user.email} ${!user.isActive ? 'diaktifkan' : 'dinonaktifkan'}`);
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const submitAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustUser) return;
    try {
      const res = await api(`/admin/users/${adjustUser.id}/wallet/adjust`, {
        method: 'POST',
        body: JSON.stringify({ amount: Number(adjustForm.amount), reason: adjustForm.reason })
      });
      flash(`Saldo ${adjustUser.email} sekarang ${money(res.balance)}`);
      setAdjustUser(null);
      setAdjustForm({ amount: '', reason: '' });
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (!token) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 max-w-md w-full shadow-xl">
          <h1 className="text-2xl font-black mb-1 text-center bg-gradient-to-r from-blue-400 to-indigo-500 bg-clip-text text-transparent">
            ELFESERA ADMIN
          </h1>
          <p className="text-slate-400 text-xs text-center mb-6">Login khusus administrator</p>
          {loginError && <div className="bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs p-3 rounded-xl mb-4">{loginError}</div>}
          <form onSubmit={login} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Email</label>
              <input
                type="email"
                value={loginForm.email}
                onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
                required
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1">Password</label>
              <input
                type="password"
                value={loginForm.password}
                onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                required
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:border-blue-500"
              />
            </div>
            <button type="submit" className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 rounded-xl transition text-sm">
              Login Admin
            </button>
          </form>
        </div>
      </div>
    );
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'categories', label: 'Kategori' },
    { id: 'products', label: 'Produk & Harga' },
    { id: 'orders', label: 'Pesanan' },
    { id: 'payments', label: 'Pembayaran' },
    { id: 'topups', label: 'Top Up Wallet' },
    { id: 'users', label: 'Pengguna' },
    { id: 'reports', label: 'Laporan' },
    { id: 'audit', label: 'Audit Log' }
  ];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex">
      {sidebarOpen && (
        <div className="fixed inset-0 bg-black/60 z-30 md:hidden" onClick={() => setSidebarOpen(false)} />
      )}
      <aside
        className={`fixed md:static inset-y-0 left-0 z-40 w-60 bg-slate-900 border-r border-slate-800 flex flex-col shrink-0 transform transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        <div className="p-5 border-b border-slate-800 flex items-center justify-between">
          <h1 className="text-base font-black bg-gradient-to-r from-blue-400 to-indigo-500 bg-clip-text text-transparent">
            ELFESERA ADMIN
          </h1>
          <button onClick={() => setSidebarOpen(false)} className="md:hidden text-slate-400 text-lg">✕</button>
        </div>
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => {
                setTab(t.id);
                setSidebarOpen(false);
              }}
              className={`w-full text-left px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                tab === t.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
        <div className="p-3 border-t border-slate-800">
          <button onClick={logout} className="w-full bg-rose-600/10 hover:bg-rose-600/20 text-rose-400 border border-rose-500/20 text-sm font-medium py-2.5 rounded-xl transition">
            Logout
          </button>
        </div>
      </aside>

      <main className="flex-1 p-4 md:p-6 overflow-y-auto min-w-0">
        <div className="md:hidden flex items-center justify-between mb-4">
          <button
            onClick={() => setSidebarOpen(true)}
            className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm font-bold"
          >
            ☰ Menu
          </button>
          <span className="text-xs font-black text-slate-400">ELFESERA ADMIN</span>
        </div>
        {error && (
          <div className="bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs p-3 rounded-xl mb-4 flex justify-between">
            <span>{error}</span>
            <button onClick={() => setError('')}>x</button>
          </div>
        )}
        {notice && <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs p-3 rounded-xl mb-4">{notice}</div>}

        {tab === 'dashboard' && stats && (
          <div>
            <h1 className="text-2xl font-bold mb-6">Dashboard</h1>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 mb-8">
              {[
                ['Total Penjualan', money(stats.totalRevenue), 'text-emerald-400'],
                ['Total Transaksi', stats.totalTransactions, 'text-blue-400'],
                ['Total Pesanan', stats.totalOrders, 'text-indigo-400'],
                ['Menunggu Diproses', stats.pendingProcessing, 'text-amber-400'],
                ['Total Pengguna', stats.totalUsers, 'text-purple-400'],
                ['Produk Aktif', stats.totalProducts, 'text-cyan-400']
              ].map(([label, value, color]) => (
                <div key={label as string} className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                  <div className="text-slate-400 text-xs mb-1 font-medium">{label}</div>
                  <div className={`text-2xl font-black ${color}`}>{value}</div>
                </div>
              ))}
            </div>

            <h2 className="text-lg font-bold mb-3">Pesanan Terbaru</h2>
            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="p-3">Invoice</th>
                    <th className="p-3">Produk</th>
                    <th className="p-3">Tujuan</th>
                    <th className="p-3">Total</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {stats.recentOrders.map((o: any) => (
                    <tr key={o.id}>
                      <td className="p-3 font-mono text-xs">{o.invoiceNumber}</td>
                      <td className="p-3">{o.product?.name}</td>
                      <td className="p-3 font-mono text-xs">{o.targetUserId}</td>
                      <td className="p-3">{money(o.total)}</td>
                      <td className="p-3">
                        <span className={`px-2 py-1 rounded-full text-xs font-semibold ${statusBadge(o.status)}`}>{o.status}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'categories' && (
          <div className="space-y-6">
            <h1 className="text-2xl font-bold">Manajemen Kategori</h1>

            <form onSubmit={saveCategory} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
              <h2 className="md:col-span-2 text-sm font-bold text-slate-300">{editingCategory ? 'Edit Kategori' : 'Tambah Kategori'}</h2>
              <input placeholder="Nama" value={categoryForm.name} onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })} required className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm" />
              <input placeholder="Slug" value={categoryForm.slug} onChange={(e) => setCategoryForm({ ...categoryForm, slug: e.target.value })} required className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm" />
              <input placeholder="Label (tampilan)" value={categoryForm.label} onChange={(e) => setCategoryForm({ ...categoryForm, label: e.target.value })} className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm" />
              <input placeholder="URL gambar" value={categoryForm.image} onChange={(e) => setCategoryForm({ ...categoryForm, image: e.target.value })} className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm" />
              <input placeholder="Deskripsi" value={categoryForm.description} onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value })} className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm md:col-span-2" />
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input type="checkbox" checked={categoryForm.requiresServerId} onChange={(e) => setCategoryForm({ ...categoryForm, requiresServerId: e.target.checked })} /> Butuh Server ID
              </label>
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input type="checkbox" checked={categoryForm.isActive} onChange={(e) => setCategoryForm({ ...categoryForm, isActive: e.target.checked })} /> Aktif
              </label>
              <div className="md:col-span-2 flex gap-3">
                <button type="submit" className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-5 py-2 rounded-xl text-sm">
                  {editingCategory ? 'Update' : 'Simpan'}
                </button>
                {editingCategory && (
                  <button type="button" onClick={() => { setEditingCategory(null); setCategoryForm({ ...emptyCategory }); }} className="bg-slate-800 text-slate-300 px-5 py-2 rounded-xl text-sm">
                    Batal
                  </button>
                )}
              </div>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {categories.map((c) => (
                <div key={c.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <div className="font-bold">{c.name}</div>
                      <div className="text-xs text-slate-500">{c.products.length} produk · {c.isActive ? 'aktif' : 'nonaktif'}</div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          setEditingCategory(c.id);
                          setCategoryForm({
                            name: c.name,
                            slug: c.slug,
                            label: c.label || '',
                            image: c.image || '',
                            description: c.description || '',
                            requiresServerId: c.requiresServerId,
                            isActive: c.isActive,
                            sortOrder: c.sortOrder
                          });
                        }}
                        className="text-xs bg-slate-800 hover:bg-slate-700 px-3 py-1 rounded-lg"
                      >
                        Edit
                      </button>
                      <button onClick={() => deleteCategory(c.id)} className="text-xs bg-rose-600/10 text-rose-400 px-3 py-1 rounded-lg">Hapus</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'products' && (
          <div className="space-y-6">
            <h1 className="text-2xl font-bold">Manajemen Produk & Harga</h1>

            <form onSubmit={saveProduct} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
              <h2 className="md:col-span-3 text-sm font-bold text-slate-300">{editingProduct ? 'Edit Produk' : 'Tambah Produk'}</h2>
              <select value={productForm.categoryId} onChange={(e) => setProductForm({ ...productForm, categoryId: e.target.value })} required className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm">
                <option value="">-- Pilih Kategori --</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
              <input placeholder="Nama produk" value={productForm.name} onChange={(e) => setProductForm({ ...productForm, name: e.target.value })} required className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm" />
              <input placeholder="Nominal" value={productForm.nominal} onChange={(e) => setProductForm({ ...productForm, nominal: e.target.value })} required className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm" />
              <input placeholder="SKU (opsional)" value={productForm.sku} onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })} className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm" />
              <select
                value={productForm.pricingMode}
                onChange={(e) => setProductForm({ ...productForm, pricingMode: e.target.value as 'MANUAL' | 'AUTOMATIC' })}
                className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm"
              >
                <option value="MANUAL">Manual Pricing</option>
                <option value="AUTOMATIC">Automatic Pricing</option>
              </select>
              {productForm.pricingMode === 'MANUAL' ? (
                <input type="number" placeholder="Harga jual" value={productForm.price} onChange={(e) => setProductForm({ ...productForm, price: e.target.value })} required className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm" />
              ) : (
                <>
                  <input type="number" placeholder="Harga modal" value={productForm.costPrice} onChange={(e) => setProductForm({ ...productForm, costPrice: e.target.value })} required className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm" />
                  <input type="number" placeholder="Margin %" value={productForm.marginPercent} onChange={(e) => setProductForm({ ...productForm, marginPercent: e.target.value })} required className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm" />
                </>
              )}
              <input placeholder="Deskripsi" value={productForm.description} onChange={(e) => setProductForm({ ...productForm, description: e.target.value })} className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm md:col-span-2" />
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input type="checkbox" checked={productForm.isActive} onChange={(e) => setProductForm({ ...productForm, isActive: e.target.checked })} /> Aktif
              </label>
              {productForm.pricingMode === 'AUTOMATIC' && productForm.costPrice && productForm.marginPercent && (
                <div className="text-xs text-emerald-400 md:col-span-2">
                  Harga jual otomatis: {money(Number(productForm.costPrice) * (1 + Number(productForm.marginPercent) / 100))}
                </div>
              )}
              <div className="md:col-span-3 flex gap-3">
                <button type="submit" className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-5 py-2 rounded-xl text-sm">
                  {editingProduct ? 'Update Produk' : 'Simpan Produk'}
                </button>
                {editingProduct && (
                  <button type="button" onClick={() => { setEditingProduct(null); setProductForm({ ...emptyProduct }); }} className="bg-slate-800 text-slate-300 px-5 py-2 rounded-xl text-sm">
                    Batal
                  </button>
                )}
              </div>
            </form>

            {(() => {
              const view = paged(products, 'products');
              return (
                <>
                  <TableControls
                    search={search.products || ''}
                    onSearchChange={(v) => setSearch({ ...search, products: v })}
                    page={view.current}
                    pages={view.pages}
                    onPageChange={(p) => setPage({ ...page, products: p })}
                    total={view.total}
                    placeholder="Cari produk / SKU / mode..."
                  />
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                        <tr>
                          <th className="p-3">Produk</th>
                          <th className="p-3">Kategori</th>
                          <th className="p-3">Harga</th>
                          <th className="p-3">Modal/Margin</th>
                          <th className="p-3">Mode</th>
                          <th className="p-3">Status</th>
                          <th className="p-3">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {view.rows.map((p) => (
                          <tr key={p.id}>
                            <td className="p-3">
                              <div className="font-semibold">{p.name}</div>
                              <div className="text-xs text-slate-500">{p.sku || '-'}</div>
                            </td>
                            <td className="p-3 text-xs">{p.category?.name}</td>
                            <td className="p-3 font-semibold text-blue-400">{money(p.price)}</td>
                            <td className="p-3 text-xs text-slate-400">
                              {p.costPrice ? `${money(p.costPrice)} / ${p.marginPercent ?? '-'}%` : '-'}
                            </td>
                            <td className="p-3 text-xs">{p.pricingMode}</td>
                            <td className="p-3">
                              <span className={`px-2 py-1 rounded-full text-xs ${p.isActive ? 'bg-emerald-500/10 text-emerald-400' : 'bg-slate-700 text-slate-300'}`}>
                                {p.isActive ? 'Aktif' : 'Nonaktif'}
                              </span>
                            </td>
                            <td className="p-3">
                              <div className="flex flex-wrap gap-1">
                                <button
                                  onClick={() => {
                                    setEditingProduct(p.id);
                                    setProductForm({
                                      categoryId: p.categoryId,
                                      name: p.name,
                                      nominal: p.nominal,
                                      sku: p.sku || '',
                                      pricingMode: p.pricingMode,
                                      price: String(p.price),
                                      costPrice: p.costPrice ? String(p.costPrice) : '',
                                      marginPercent: p.marginPercent === null || p.marginPercent === undefined ? '' : String(p.marginPercent),
                                      description: p.description || '',
                                      isActive: p.isActive
                                    });
                                  }}
                                  className="text-xs bg-slate-800 hover:bg-slate-700 px-2 py-1 rounded-lg"
                                >
                                  Edit
                                </button>
                                <button onClick={() => loadHistories(p.id)} className="text-xs bg-slate-800 hover:bg-slate-700 px-2 py-1 rounded-lg">Riwayat</button>
                                <button onClick={() => deleteProduct(p.id)} className="text-xs bg-rose-600/10 text-rose-400 px-2 py-1 rounded-lg">Hapus</button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              );
            })()}

            {historyProduct && (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                <div className="flex justify-between items-center mb-3">
                  <h3 className="font-bold text-sm">Riwayat Harga</h3>
                  <button onClick={() => { setHistoryProduct(''); setHistories([]); }} className="text-xs text-slate-400">Tutup</button>
                </div>
                <div className="space-y-2 text-xs">
                  {histories.length === 0 && <div className="text-slate-500">Belum ada riwayat.</div>}
                  {histories.map((h) => (
                    <div key={h.id} className="flex justify-between border border-slate-800 bg-slate-950 rounded-lg p-2">
                      <div>
                        <span className="text-slate-400">{h.oldPrice === null ? '-' : money(h.oldPrice)}</span>
                        <span className="mx-2">→</span>
                        <span className="text-blue-400 font-semibold">{money(h.newPrice)}</span>
                        <div className="text-slate-500">{h.reason} · {h.changedBy?.name || 'system'}</div>
                      </div>
                      <div className="text-slate-500">{dt(h.createdAt)}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'orders' && (
          <div>
            <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
              <h1 className="text-2xl font-bold">Manajemen Pesanan</h1>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm"
              >
                <option value="">Semua Status</option>
                {ORDER_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            {(() => {
              const view = paged(orders, 'orders');
              return (
                <>
                  <TableControls
                    search={search.orders || ''}
                    onSearchChange={(v) => setSearch({ ...search, orders: v })}
                    page={view.current}
                    pages={view.pages}
                    onPageChange={(p) => setPage({ ...page, orders: p })}
                    total={view.total}
                    placeholder="Cari invoice / produk / user..."
                  />
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                        <tr>
                          <th className="p-3">Invoice</th>
                          <th className="p-3">Produk</th>
                          <th className="p-3">Tujuan</th>
                          <th className="p-3">Total</th>
                          <th className="p-3">Pembayaran</th>
                          <th className="p-3">Status</th>
                          <th className="p-3">Pengiriman</th>
                          <th className="p-3">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {view.rows.map((o) => (
                          <tr key={o.id}>
                            <td className="p-3 font-mono text-xs">
                              {o.invoiceNumber}
                              <div className="text-slate-500">{dt(o.createdAt)}</div>
                            </td>
                            <td className="p-3">{o.product?.name || o.items?.[0]?.name}</td>
                            <td className="p-3 font-mono text-xs">{o.targetUserId}</td>
                            <td className="p-3">{money(o.total)}</td>
                            <td className="p-3 text-xs">
                              {o.payment?.provider} / {o.payment?.status}
                            </td>
                            <td className="p-3">
                              <span className={`px-2 py-1 rounded-full text-xs font-semibold ${statusBadge(o.status)}`}>{o.status}</span>
                            </td>
                            <td className="p-3">
                              <select
                                value={o.deliveryStatus || 'PENDING'}
                                onChange={(e) => updateDeliveryStatus(o.id, e.target.value)}
                                className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs"
                              >
                                {DELIVERY_STATUSES.map((ds) => (
                                  <option key={ds} value={ds}>{ds}</option>
                                ))}
                              </select>
                            </td>
                            <td className="p-3">
                              <select
                                value={o.status}
                                onChange={(e) => updateOrderStatus(o.id, e.target.value)}
                                className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs"
                              >
                                {ORDER_STATUSES.map((s) => (
                                  <option key={s} value={s}>{s}</option>
                                ))}
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              );
            })()}
          </div>
        )}

        {tab === 'payments' && (
          <div>
            <h1 className="text-2xl font-bold mb-4">Monitoring Pembayaran</h1>
            {(() => {
              const view = paged(payments, 'payments');
              return (
                <>
                  <TableControls
                    search={search.payments || ''}
                    onSearchChange={(v) => setSearch({ ...search, payments: v })}
                    page={view.current}
                    pages={view.pages}
                    onPageChange={(p) => setPage({ ...page, payments: p })}
                    total={view.total}
                    placeholder="Cari ref / invoice / provider..."
                  />
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                        <tr>
                          <th className="p-3">Ref</th>
                          <th className="p-3">Invoice</th>
                          <th className="p-3">Provider</th>
                          <th className="p-3">Metode</th>
                          <th className="p-3">Nominal</th>
                          <th className="p-3">Status</th>
                          <th className="p-3">Waktu</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {view.rows.map((p) => (
                          <tr key={p.id}>
                            <td className="p-3 font-mono text-xs">{p.providerRef}</td>
                            <td className="p-3 font-mono text-xs">{p.order?.invoiceNumber}</td>
                            <td className="p-3 text-xs">{p.provider}</td>
                            <td className="p-3 text-xs">{p.method || '-'}</td>
                            <td className="p-3">{money(p.amount)}</td>
                            <td className="p-3">
                              <span className={`px-2 py-1 rounded-full text-xs font-semibold ${statusBadge(p.status)}`}>{p.status}</span>
                            </td>
                            <td className="p-3 text-xs text-slate-400">{dt(p.createdAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              );
            })()}
          </div>
        )}

        {tab === 'topups' && (
          <div>
            <h1 className="text-2xl font-bold mb-4">Top Up Wallet</h1>
            {(() => {
              const view = paged(topups, 'topups');
              return (
                <>
                  <TableControls
                    search={search.topups || ''}
                    onSearchChange={(v) => setSearch({ ...search, topups: v })}
                    page={view.current}
                    pages={view.pages}
                    onPageChange={(p) => setPage({ ...page, topups: p })}
                    total={view.total}
                    placeholder="Cari referensi / pengguna..."
                  />
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                        <tr>
                          <th className="p-3">Referensi</th>
                          <th className="p-3">Pengguna</th>
                          <th className="p-3">Nominal</th>
                          <th className="p-3">Status</th>
                          <th className="p-3">Waktu</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {view.rows.map((t) => (
                          <tr key={t.id}>
                            <td className="p-3 font-mono text-xs">{t.reference}</td>
                            <td className="p-3 text-xs">{t.user?.email}</td>
                            <td className="p-3">{money(t.amount)}</td>
                            <td className="p-3">
                              <span className={`px-2 py-1 rounded-full text-xs font-semibold ${statusBadge(t.status)}`}>{t.status}</span>
                            </td>
                            <td className="p-3 text-xs text-slate-400">{dt(t.createdAt)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              );
            })()}
          </div>
        )}

        {tab === 'users' && (
          <div>
            <h1 className="text-2xl font-bold mb-4">Manajemen Pengguna</h1>
            {(() => {
              const view = paged(users, 'users');
              return (
                <>
                  <TableControls
                    search={search.users || ''}
                    onSearchChange={(v) => setSearch({ ...search, users: v })}
                    page={view.current}
                    pages={view.pages}
                    onPageChange={(p) => setPage({ ...page, users: p })}
                    total={view.total}
                    placeholder="Cari nama / email / role..."
                  />
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                        <tr>
                          <th className="p-3">Nama</th>
                          <th className="p-3">Email</th>
                          <th className="p-3">Role</th>
                          <th className="p-3">Saldo</th>
                          <th className="p-3">Pesanan</th>
                          <th className="p-3">Status</th>
                          <th className="p-3">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {view.rows.map((u) => (
                          <tr key={u.id}>
                            <td className="p-3">{u.name}</td>
                            <td className="p-3 text-xs">{u.email}</td>
                            <td className="p-3 text-xs">{u.role}</td>
                            <td className="p-3">{money(u.balance)}</td>
                            <td className="p-3 text-xs">{u.orders}</td>
                            <td className="p-3">
                              <span className={`px-2 py-1 rounded-full text-xs ${u.isActive ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'}`}>
                                {u.isActive ? 'Aktif' : 'Nonaktif'}
                              </span>
                            </td>
                            <td className="p-3 flex gap-2">
                              <button onClick={() => setAdjustUser(u)} className="text-xs bg-slate-800 hover:bg-slate-700 px-2 py-1 rounded-lg">Saldo</button>
                              {u.role !== 'ADMIN' && (
                                <button onClick={() => toggleUser(u)} className="text-xs bg-slate-800 hover:bg-slate-700 px-2 py-1 rounded-lg">
                                  {u.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              );
            })()}

            {adjustUser && (
              <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
                <form onSubmit={submitAdjust} className="bg-slate-900 border border-slate-800 rounded-2xl p-6 w-full max-w-md space-y-4">
                  <h3 className="font-bold">Penyesuaian Saldo</h3>
                  <p className="text-xs text-slate-400">{adjustUser.email} · saldo {money(adjustUser.balance)}</p>
                  <input
                    type="number"
                    placeholder="Nominal (+/-), cth: -5000"
                    value={adjustForm.amount}
                    onChange={(e) => setAdjustForm({ ...adjustForm, amount: e.target.value })}
                    required
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm"
                  />
                  <input
                    placeholder="Alasan penyesuaian (wajib)"
                    value={adjustForm.reason}
                    onChange={(e) => setAdjustForm({ ...adjustForm, reason: e.target.value })}
                    required
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm"
                  />
                  <div className="flex gap-3">
                    <button type="submit" className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-4 py-2 rounded-xl text-sm">Simpan</button>
                    <button type="button" onClick={() => setAdjustUser(null)} className="bg-slate-800 text-slate-300 px-4 py-2 rounded-xl text-sm">Batal</button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        {tab === 'reports' && (
          <div>
            <h1 className="text-2xl font-bold mb-6">Laporan Penjualan</h1>
            <div className="flex flex-wrap gap-3 mb-6">
              <input type="date" value={reportRange.from} onChange={(e) => setReportRange({ ...reportRange, from: e.target.value })} className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm" />
              <input type="date" value={reportRange.to} onChange={(e) => setReportRange({ ...reportRange, to: e.target.value })} className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-sm" />
            </div>

            {reports && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                    <div className="text-xs text-slate-400 mb-1">Total Penjualan</div>
                    <div className="text-2xl font-black text-emerald-400">{money(reports.totalRevenue)}</div>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                    <div className="text-xs text-slate-400 mb-1">Pesanan Dibayar</div>
                    <div className="text-2xl font-black text-blue-400">{reports.paidOrders}</div>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                    <div className="text-xs text-slate-400 mb-1">Total Pesanan</div>
                    <div className="text-2xl font-black text-indigo-400">{reports.totalOrders}</div>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                    <h3 className="font-bold text-sm mb-3">Harian</h3>
                    <div className="space-y-2 text-xs">
                      {reports.daily.length === 0 && <div className="text-slate-500">Tidak ada penjualan.</div>}
                      {reports.daily.map((d: any) => (
                        <div key={d.date} className="flex justify-between border border-slate-800 bg-slate-950 rounded-lg p-2">
                          <span>{d.date}</span>
                          <span>{d.orders} pesanan</span>
                          <span className="text-emerald-400 font-semibold">{money(d.revenue)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5">
                    <h3 className="font-bold text-sm mb-3">Per Produk</h3>
                    <div className="space-y-2 text-xs">
                      {reports.perProduct.length === 0 && <div className="text-slate-500">Tidak ada penjualan.</div>}
                      {reports.perProduct.map((p: any) => (
                        <div key={p.productName} className="flex justify-between border border-slate-800 bg-slate-950 rounded-lg p-2">
                          <span>{p.productName}</span>
                          <span>{p.quantity} pcs</span>
                          <span className="text-emerald-400 font-semibold">{money(p.revenue)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {tab === 'audit' && (
          <div>
            <h1 className="text-2xl font-bold mb-4">Audit Log</h1>
            {(() => {
              const view = paged(auditLogs, 'audit');
              return (
                <>
                  <TableControls
                    search={search.audit || ''}
                    onSearchChange={(v) => setSearch({ ...search, audit: v })}
                    page={view.current}
                    pages={view.pages}
                    onPageChange={(p) => setPage({ ...page, audit: p })}
                    total={view.total}
                    placeholder="Cari aktor / aksi / entitas..."
                  />
                  <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                        <tr>
                          <th className="p-3">Waktu</th>
                          <th className="p-3">Aktor</th>
                          <th className="p-3">Aksi</th>
                          <th className="p-3">Entitas</th>
                          <th className="p-3">Detail</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {view.rows.map((l) => (
                          <tr key={l.id}>
                            <td className="p-3 text-xs text-slate-400">{dt(l.createdAt)}</td>
                            <td className="p-3 text-xs">{l.user?.email || '-'}</td>
                            <td className="p-3 text-xs font-semibold">{l.action}</td>
                            <td className="p-3 text-xs">{l.entity}</td>
                            <td className="p-3 text-xs text-slate-400 font-mono max-w-xs truncate">
                              {l.after ? JSON.stringify(l.after) : l.before ? JSON.stringify(l.before) : '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              );
            })()}
          </div>
        )}
      </main>
    </div>
  );
}
