import React, { useCallback, useEffect, useState } from 'react';
import {
  Box,
  CheckCircle2,
  ClipboardCheck,
  LogOut,
  MapPin,
  PackageCheck,
  Plane,
  Shield,
  ShoppingCart,
} from 'lucide-react';
import { useStore } from '../context/StoreContext.tsx';
import { apiRequest } from '../lib/api.ts';
import type { OrderStage, PackingRecord, QualityInspection, SafeUser, Shipment, WarehouseReceipt } from '../../shared/types.ts';

interface WarehouseOrder {
  id: string;
  orderNumber: string;
  stage: OrderStage;
  customerName: string;
  shippingAddress: {
    line1: string;
    city: string;
    stateProvince: string;
    postalCode: string;
    country: string;
  };
  shippingPolicy: string;
  createdAt: string;
  items: Array<{
    id: string;
    sku: string;
    productName: string;
    productImage: string;
    size: string;
    color: string;
    quantity: number;
    weightKg: number;
    lengthCm: number;
    widthCm: number;
    heightCm: number;
    supplierUrl?: string;
    supplierCostUsd: number;
    supplierPurchaseStatus: 'pending' | 'purchased' | 'unavailable';
    supplierOrderRef: string;
    supplierPurchasedBy?: string;
    supplierPurchasedAt?: string;
  }>;
  warehouseReceipt: WarehouseReceipt | null;
  qualityInspection: QualityInspection | null;
  packingRecord: PackingRecord | null;
  shipment: Shipment | null;
}

export function WarehouseDashboardPage() {
  const { user, setSessionUser, logout, portalSetup, refreshBootstrap, navigate, notify } = useStore();
  const [authFullName, setAuthFullName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [orders, setOrders] = useState<WarehouseOrder[]>([]);
  const [hubAddress, setHubAddress] = useState('Ahmedabad, Gujarat, India');
  const [queueFilter, setQueueFilter] = useState<string>('all');
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');

  // Step 2: Supplier Purchase refs
  const [poRefs, setPoRefs] = useState<Record<string, string>>({});

  // Step 3: Receive state
  const [receiveForm, setReceiveForm] = useState({
    skuVerified: true,
    sizeVerified: true,
    colorVerified: true,
    quantityVerified: true,
    condition: 'excellent' as 'excellent' | 'minor_issue' | 'damaged',
    notes: '',
  });

  // Step 4: 8-point QC state
  const [qcForm, setQcForm] = useState({
    correctProduct: true,
    correctSizeColor: true,
    fabricQuality: true,
    stitching: true,
    noStainsOrDamage: true,
    noMissingItems: true,
    productTags: true,
    packagingIntegrity: true,
    result: 'passed' as 'passed' | 'failed' | 'needs_admin_review',
    photoUrl: '',
    notes: '',
  });

  // Step 5: Packing state
  const [packForm, setPackForm] = useState({
    actualWeightKg: 1.2,
    lengthCm: 38,
    widthCm: 28,
    heightCm: 10,
    packagingMaterials: 'Living Desi Rigid Export Box + Muslin Garment Sleeve + Silica Moisture Pack',
    photoUrl: '',
    notes: '',
  });

  // Step 6: International Dispatch state
  const [dispatchForm, setDispatchForm] = useState({
    courier: 'DHL Express' as Shipment['courier'],
    trackingNumber: '',
    shippingCostUsd: 38,
    estimatedDelivery: '4–6 business days from dispatch',
    labelUrl: '',
    customsDocUrl: '',
    notes: '',
  });

  const loadOrders = useCallback(async () => {
    try {
      const res = await apiRequest<{ orders: WarehouseOrder[]; hubAddress: string }>('/api/warehouse/orders');
      setOrders(res.orders);
      setHubAddress(res.hubAddress);
      if (!selectedOrderId && res.orders[0]) {
        setSelectedOrderId(res.orders[0].id);
      }
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Unable to load warehouse queue.', 'error');
    }
  }, [notify, selectedOrderId]);

  useEffect(() => {
    if (user && (user.role === 'warehouse' || user.role === 'admin')) {
      loadOrders();
    }
  }, [user?.role]); // eslint-disable-line react-hooks/exhaustive-deps

  const handlePortalAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    try {
      if (!portalSetup.warehouseClaimed) {
        const res = await apiRequest<{ user: SafeUser; token: string }>('/api/auth/bootstrap-portal', {
          method: 'POST',
          body: JSON.stringify({ role: 'warehouse', fullName: authFullName, email: authEmail, password: authPassword }),
        });
        setSessionUser(res.user, res.token);
        await refreshBootstrap();
        notify('Ahmedabad Warehouse Coordinator account claimed.');
      } else {
        const res = await apiRequest<{ user: SafeUser; token: string }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email: authEmail, password: authPassword, expectedRole: 'warehouse' }),
        });
        setSessionUser(res.user, res.token);
        notify('Signed in to Ahmedabad Warehouse Portal.');
      }
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  if (!user || (user.role !== 'warehouse' && user.role !== 'admin')) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-[#E6DFD6] p-8">
          <div className="flex items-center justify-between pb-5 border-b border-[#EFEAE2]">
            <div>
              <p className="text-xs uppercase tracking-[0.16em] text-[#722F37]">India Operations Hub</p>
              <h1 className="font-editorial text-3xl font-medium mt-1">Ahmedabad Warehouse</h1>
            </div>
            <Shield className="h-6 w-6 text-[#1C1917]" />
          </div>

          {!portalSetup.warehouseClaimed ? (
            <p className="mt-4 text-xs leading-relaxed text-[#57534E] bg-[#FAF8F5] p-3 border border-[#E6DFD6]">
              <strong>First-Run Warehouse Setup:</strong> Claim the initial Ahmedabad operations coordinator account below.
              Warehouse accounts have strictly isolated fulfillment permissions and cannot view financial reports or billing credentials.
            </p>
          ) : (
            <p className="mt-4 text-xs text-[#57534E]">
              Sign in with your Ahmedabad warehouse staff account.
            </p>
          )}

          {authError && <div className="mt-4 p-3 bg-[#FDF2F2] border border-[#FECACA] text-xs text-[#991B1B]">{authError}</div>}

          <form onSubmit={handlePortalAuth} className="mt-6 space-y-4">
            {!portalSetup.warehouseClaimed && (
              <input required value={authFullName} onChange={(e) => setAuthFullName(e.target.value)} placeholder="Staff Full Name" className="w-full h-11 px-3.5 text-sm border border-[#D6CFC5]" />
            )}
            <input type="email" required value={authEmail} onChange={(e) => setAuthEmail(e.target.value)} placeholder="Warehouse Staff Email" className="w-full h-11 px-3.5 text-sm border border-[#D6CFC5]" />
            <input type="password" required minLength={8} value={authPassword} onChange={(e) => setAuthPassword(e.target.value)} placeholder="Password (min 8 chars)" className="w-full h-11 px-3.5 text-sm border border-[#D6CFC5]" />
            <button type="submit" disabled={authLoading} className="w-full h-11 text-xs font-semibold uppercase tracking-wider bg-[#1C1917] text-white hover:bg-[#722F37]">
              {authLoading ? 'Signing in...' : portalSetup.warehouseClaimed ? 'Sign In to Warehouse' : 'Claim Warehouse Staff Account'}
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-[#EFEAE2] flex justify-between text-xs text-[#57534E]">
            <button type="button" onClick={() => navigate('/')} className="hover:text-[#1C1917] underline">Return to Storefront</button>
            <button type="button" onClick={() => navigate('/admin')} className="hover:text-[#1C1917] underline">Admin Console</button>
          </div>
        </div>
      </div>
    );
  }

  const filteredOrders = orders.filter((o) => {
    if (queueFilter === 'incoming') return o.stage === 'payment_confirmed';
    if (queueFilter === 'receiving') return o.stage === 'supplier_purchased';
    if (queueFilter === 'qc') return o.stage === 'arrived_warehouse';
    if (queueFilter === 'packing') return o.stage === 'qc_completed';
    if (queueFilter === 'dispatch') return o.stage === 'packed_ready';
    if (queueFilter === 'completed') return ['dispatched_international', 'customs_processing', 'out_for_delivery', 'delivered'].includes(o.stage);
    return true;
  });

  const selectedOrder = orders.find((o) => o.id === selectedOrderId) || filteredOrders[0] || null;
  const liveVolumetricKg = Math.round(((packForm.lengthCm * packForm.widthCm * packForm.heightCm) / 5000) * 100) / 100;
  const liveChargeableKg = Math.max(packForm.actualWeightKg, liveVolumetricKg);

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex flex-col">
      <header className="bg-[#1C1917] text-white px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-editorial text-2xl">Living Desi · Ahmedabad Operations Hub</p>
          <p className="text-xs text-[#C7BFB4] flex items-center gap-1.5 mt-0.5">
            <MapPin className="h-3.5 w-3.5" /> {hubAddress}
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <span className="text-[#D6CFC5]">Staff: <strong>{user.fullName}</strong> ({user.role})</span>
          <button type="button" onClick={() => navigate('/')} className="underline text-[#D6CFC5] hover:text-white">Storefront</button>
          <button type="button" onClick={logout} className="inline-flex items-center gap-1 px-3 py-1.5 border border-white/25 hover:border-white">
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </header>

      {/* 7-Step Workflow Filter Strip */}
      <div className="bg-white border-b border-[#E6DFD6] px-4 sm:px-8 py-3 overflow-x-auto">
        <div className="flex items-center gap-2 min-w-max">
          {[
            { id: 'all', label: `All Active (${orders.length})` },
            { id: 'incoming', label: 'Steps 1–2: Supplier Purchase' },
            { id: 'receiving', label: 'Step 3: Receive at Hub' },
            { id: 'qc', label: 'Step 4: Quality Inspection' },
            { id: 'packing', label: 'Step 5: Export Packing' },
            { id: 'dispatch', label: 'Step 6: Int’l Dispatch' },
            { id: 'completed', label: 'Step 7: Dispatched' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setQueueFilter(tab.id)}
              className={`px-3.5 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                queueFilter === tab.id ? 'bg-[#722F37] text-white' : 'bg-[#FAF8F5] text-[#292524] hover:bg-[#EFEAE2]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="flex-1 mx-auto w-full max-w-[1440px] p-4 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Order Queue */}
        <aside className="lg:col-span-4 space-y-3">
          {filteredOrders.length === 0 ? (
            <div className="bg-white border border-[#E6DFD6] p-6 text-sm text-[#57534E]">
              No orders in this fulfillment stage.
            </div>
          ) : (
            filteredOrders.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => setSelectedOrderId(o.id)}
                className={`w-full text-left bg-white border p-4 transition-colors ${
                  selectedOrder?.id === o.id ? 'border-[#1C1917] bg-[#FDFBF8]' : 'border-[#E6DFD6] hover:border-[#A8A095]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-semibold text-[#1C1917]">{o.orderNumber}</span>
                  <span className="text-[11px] uppercase font-medium text-[#722F37]">{o.stage.replace(/_/g, ' ')}</span>
                </div>
                <p className="mt-1 text-xs text-[#57534E]">
                  Dest: {o.shippingAddress.city}, {o.shippingAddress.stateProvince}, {o.shippingAddress.country} ({o.shippingPolicy})
                </p>
                <p className="mt-1 text-xs text-[#78716C]">{o.items.length} item(s) · Placed {new Date(o.createdAt).toLocaleDateString()}</p>
              </button>
            ))
          )}
        </aside>

        {/* Right 7-Step Fulfillment Workbench */}
        <section className="lg:col-span-8">
          {!selectedOrder ? (
            <div className="bg-white border border-[#E6DFD6] p-10 text-center text-sm text-[#57534E]">
              Select an order from the Ahmedabad fulfillment queue to execute workflow steps.
            </div>
          ) : (
            <div className="space-y-6">
              {/* Order Header */}
              <div className="bg-white border border-[#E6DFD6] p-6 flex flex-wrap justify-between gap-4">
                <div>
                  <p className="font-mono text-lg font-semibold">{selectedOrder.orderNumber}</p>
                  <p className="text-xs text-[#57534E] mt-1">
                    Ship To: {selectedOrder.customerName} · {selectedOrder.shippingAddress.line1}, {selectedOrder.shippingAddress.city}, {selectedOrder.shippingAddress.stateProvince} {selectedOrder.shippingAddress.postalCode}, {selectedOrder.shippingAddress.country}
                  </p>
                </div>
                <div className="text-right text-xs">
                  <p className="uppercase font-semibold text-[#722F37]">Current Stage: {selectedOrder.stage.replace(/_/g, ' ')}</p>
                  <p className="text-[#78716C] mt-0.5">Policy: {selectedOrder.shippingPolicy}</p>
                </div>
              </div>

              {/* STEP 2: Supplier Purchase */}
              <div className="bg-white border border-[#E6DFD6] p-6 space-y-4">
                <h2 className="font-editorial text-2xl flex items-center gap-2">
                  <ShoppingCart className="h-5 w-5 text-[#722F37]" /> Step 2: Supplier Procurement
                </h2>
                <div className="divide-y divide-[#EFEAE2]">
                  {selectedOrder.items.map((item) => (
                    <div key={item.id} className="py-4 flex flex-col sm:flex-row gap-4 justify-between">
                      <div className="flex gap-3">
                        <img src={item.productImage} alt={item.productName} referrerPolicy="no-referrer" className="h-16 w-12 object-cover object-top bg-[#F2EDE6]" />
                        <div className="text-xs space-y-0.5">
                          <p className="font-medium text-sm text-[#1C1917]">{item.productName}</p>
                          <p className="font-mono text-[#57534E]">SKU: {item.sku} · Size {item.size} · {item.color} · Qty {item.quantity}</p>
                          <p className="text-[#78716C]">Purchase Cost Benchmark: ${item.supplierCostUsd} USD</p>
                          {item.supplierUrl && <p className="text-[#722F37] truncate max-w-md">{item.supplierUrl}</p>}
                          {item.supplierPurchasedBy && (
                            <p className="text-[#166534]">Confirmed by {item.supplierPurchasedBy} · Ref: {item.supplierOrderRef}</p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col sm:items-end gap-2 shrink-0">
                        <input
                          value={poRefs[item.id] ?? item.supplierOrderRef ?? ''}
                          onChange={(e) => setPoRefs({ ...poRefs, [item.id]: e.target.value })}
                          placeholder="Supplier PO Ref #"
                          className="h-9 px-3 text-xs border border-[#D6CFC5] font-mono w-44"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              const ref = (poRefs[item.id] || item.supplierOrderRef || `PO-AMD-${Date.now().toString().slice(-4)}`).trim();
                              await apiRequest(`/api/warehouse/orders/${selectedOrder.id}/supplier-purchase`, {
                                method: 'POST',
                                body: JSON.stringify({ itemId: item.id, supplierOrderRef: ref, status: 'purchased' }),
                              });
                              notify(`Supplier purchase confirmed (${ref}).`);
                              loadOrders();
                            }}
                            className="px-3 py-1.5 text-xs font-semibold uppercase bg-[#1C1917] text-white hover:bg-[#166534]"
                          >
                            Mark Purchased
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/warehouse/orders/${selectedOrder.id}/supplier-purchase`, {
                                method: 'POST',
                                body: JSON.stringify({ itemId: item.id, supplierOrderRef: 'UNAVAILABLE', status: 'unavailable', notes: 'Flagged by Ahmedabad team' }),
                              });
                              notify('Stock unavailability alert sent to Admin.', 'info');
                              loadOrders();
                            }}
                            className="px-2.5 py-1.5 text-xs border border-[#991B1B] text-[#991B1B]"
                          >
                            Unavailable
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* STEP 3: Product Received at Ahmedabad Warehouse */}
              <div className="bg-white border border-[#E6DFD6] p-6 space-y-4">
                <h2 className="font-editorial text-2xl flex items-center gap-2">
                  <PackageCheck className="h-5 w-5 text-[#722F37]" /> Step 3: Ahmedabad Hub Receipt Confirmation
                </h2>
                {selectedOrder.warehouseReceipt ? (
                  <p className="text-xs text-[#166534] bg-[#F0FDF4] p-3 border border-[#BBF7D0]">
                    Received by <strong>{selectedOrder.warehouseReceipt.receivedBy}</strong> on{' '}
                    {new Date(selectedOrder.warehouseReceipt.receivedAt).toLocaleString()} · Condition:{' '}
                    {selectedOrder.warehouseReceipt.condition}. {selectedOrder.warehouseReceipt.notes}
                  </p>
                ) : (
                  <div className="space-y-3 text-xs">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {[
                        { key: 'skuVerified', label: 'Correct SKU' },
                        { key: 'sizeVerified', label: 'Correct Size' },
                        { key: 'colorVerified', label: 'Correct Color' },
                        { key: 'quantityVerified', label: 'Correct Qty' },
                      ].map((c) => (
                        <label key={c.key} className="flex items-center gap-2 p-2.5 bg-[#FAF8F5] border border-[#E6DFD6]">
                          <input
                            type="checkbox"
                            checked={receiveForm[c.key as 'skuVerified']}
                            onChange={(e) => setReceiveForm({ ...receiveForm, [c.key]: e.target.checked })}
                            className="accent-[#722F37]"
                          />
                          <span>{c.label}</span>
                        </label>
                      ))}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <select value={receiveForm.condition} onChange={(e) => setReceiveForm({ ...receiveForm, condition: e.target.value as typeof receiveForm.condition })} className="h-10 px-3 border border-[#D6CFC5] bg-white">
                        <option value="excellent">Condition: Excellent</option>
                        <option value="minor_issue">Condition: Minor Issue</option>
                        <option value="damaged">Condition: Damaged</option>
                      </select>
                      <input value={receiveForm.notes} onChange={(e) => setReceiveForm({ ...receiveForm, notes: e.target.value })} placeholder="Receipt notes..." className="h-10 px-3 border border-[#D6CFC5]" />
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/warehouse/orders/${selectedOrder.id}/receive`, {
                          method: 'POST',
                          body: JSON.stringify(receiveForm),
                        });
                        notify('Arrival logged at Ahmedabad Warehouse.');
                        loadOrders();
                      }}
                      className="px-5 h-10 text-xs font-semibold uppercase bg-[#1C1917] text-white hover:bg-[#722F37]"
                    >
                      Confirm Arrival at Ahmedabad Hub
                    </button>
                  </div>
                )}
              </div>

              {/* STEP 4: 8-Point Quality Inspection */}
              <div className="bg-white border border-[#E6DFD6] p-6 space-y-4">
                <h2 className="font-editorial text-2xl flex items-center gap-2">
                  <ClipboardCheck className="h-5 w-5 text-[#722F37]" /> Step 4: 8-Point Quality Inspection
                </h2>
                {selectedOrder.qualityInspection ? (
                  <p className="text-xs text-[#166534] bg-[#F0FDF4] p-3 border border-[#BBF7D0]">
                    QC Result: <strong className="uppercase">{selectedOrder.qualityInspection.result}</strong> by{' '}
                    <strong>{selectedOrder.qualityInspection.inspectedBy}</strong> on{' '}
                    {new Date(selectedOrder.qualityInspection.inspectedAt).toLocaleString()}. {selectedOrder.qualityInspection.notes}
                  </p>
                ) : (
                  <div className="space-y-3 text-xs">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {[
                        { key: 'correctProduct', label: 'Correct Product' },
                        { key: 'correctSizeColor', label: 'Correct Size & Color' },
                        { key: 'fabricQuality', label: 'Fabric Quality' },
                        { key: 'stitching', label: 'Stitching Finish' },
                        { key: 'noStainsOrDamage', label: 'No Stains / Damage' },
                        { key: 'noMissingItems', label: 'No Missing Items' },
                        { key: 'productTags', label: 'Tags Attached' },
                        { key: 'packagingIntegrity', label: 'Inner Packaging OK' },
                      ].map((chk) => (
                        <label key={chk.key} className="flex items-center gap-2 p-2.5 bg-[#FAF8F5] border border-[#E6DFD6]">
                          <input
                            type="checkbox"
                            checked={qcForm[chk.key as 'correctProduct']}
                            onChange={(e) => setQcForm({ ...qcForm, [chk.key]: e.target.checked })}
                            className="accent-[#722F37]"
                          />
                          <span>{chk.label}</span>
                        </label>
                      ))}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <select value={qcForm.result} onChange={(e) => setQcForm({ ...qcForm, result: e.target.value as typeof qcForm.result })} className="h-10 px-3 border border-[#D6CFC5] bg-white">
                        <option value="passed">QC Passed — Release to Packing</option>
                        <option value="failed">QC Failed — Alert Admin</option>
                        <option value="needs_admin_review">Needs Admin Review</option>
                      </select>
                      <input value={qcForm.photoUrl} onChange={(e) => setQcForm({ ...qcForm, photoUrl: e.target.value })} placeholder="Inspection photo URL (optional)" className="h-10 px-3 border border-[#D6CFC5]" />
                    </div>
                    <input value={qcForm.notes} onChange={(e) => setQcForm({ ...qcForm, notes: e.target.value })} placeholder="Inspection notes (weave, embroidery, measurements)..." className="w-full h-10 px-3 border border-[#D6CFC5]" />
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/warehouse/orders/${selectedOrder.id}/inspect`, {
                          method: 'POST',
                          body: JSON.stringify({
                            checklist: {
                              correctProduct: qcForm.correctProduct,
                              correctSizeColor: qcForm.correctSizeColor,
                              fabricQuality: qcForm.fabricQuality,
                              stitching: qcForm.stitching,
                              noStainsOrDamage: qcForm.noStainsOrDamage,
                              noMissingItems: qcForm.noMissingItems,
                              productTags: qcForm.productTags,
                              packagingIntegrity: qcForm.packagingIntegrity,
                            },
                            result: qcForm.result,
                            photoUrls: qcForm.photoUrl ? [qcForm.photoUrl] : [],
                            notes: qcForm.notes,
                          }),
                        });
                        notify(`Quality inspection recorded (${qcForm.result}).`);
                        loadOrders();
                      }}
                      className="px-5 h-10 text-xs font-semibold uppercase bg-[#1C1917] text-white hover:bg-[#722F37]"
                    >
                      Submit Quality Inspection
                    </button>
                  </div>
                )}
              </div>

              {/* STEP 5: Export Packing & Weight Calculation */}
              <div className="bg-white border border-[#E6DFD6] p-6 space-y-4">
                <h2 className="font-editorial text-2xl flex items-center gap-2">
                  <Box className="h-5 w-5 text-[#722F37]" /> Step 5: Export Packing &amp; Chargeable Weight
                </h2>
                {selectedOrder.packingRecord ? (
                  <p className="text-xs text-[#166534] bg-[#F0FDF4] p-3 border border-[#BBF7D0] tabular-nums">
                    Packed by <strong>{selectedOrder.packingRecord.packedBy}</strong> · Actual {selectedOrder.packingRecord.actualWeightKg}kg ·
                    Volumetric {selectedOrder.packingRecord.volumetricWeightKg}kg · Chargeable {selectedOrder.packingRecord.chargeableWeightKg}kg ·{' '}
                    {selectedOrder.packingRecord.packagingMaterials}
                  </p>
                ) : (
                  <div className="space-y-3 text-xs">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[#57534E] mb-1">Actual Weight (kg)</label>
                        <input type="number" step="0.05" value={packForm.actualWeightKg} onChange={(e) => setPackForm({ ...packForm, actualWeightKg: Number(e.target.value) })} className="w-full h-10 px-3 border border-[#D6CFC5]" />
                      </div>
                      <div>
                        <label className="block text-[#57534E] mb-1">Length (cm)</label>
                        <input type="number" value={packForm.lengthCm} onChange={(e) => setPackForm({ ...packForm, lengthCm: Number(e.target.value) })} className="w-full h-10 px-3 border border-[#D6CFC5]" />
                      </div>
                      <div>
                        <label className="block text-[#57534E] mb-1">Width (cm)</label>
                        <input type="number" value={packForm.widthCm} onChange={(e) => setPackForm({ ...packForm, widthCm: Number(e.target.value) })} className="w-full h-10 px-3 border border-[#D6CFC5]" />
                      </div>
                      <div>
                        <label className="block text-[#57534E] mb-1">Height (cm)</label>
                        <input type="number" value={packForm.heightCm} onChange={(e) => setPackForm({ ...packForm, heightCm: Number(e.target.value) })} className="w-full h-10 px-3 border border-[#D6CFC5]" />
                      </div>
                    </div>
                    <p className="p-2.5 bg-[#FAF8F5] border border-[#E6DFD6] tabular-nums">
                      Live Calculation: Volumetric Weight = <strong>{liveVolumetricKg} kg</strong> (L×W×H÷5000) · Chargeable Weight ={' '}
                      <strong className="text-[#722F37]">{liveChargeableKg} kg</strong>
                    </p>
                    <input value={packForm.packagingMaterials} onChange={(e) => setPackForm({ ...packForm, packagingMaterials: e.target.value })} placeholder="Packaging materials used" className="w-full h-10 px-3 border border-[#D6CFC5]" />
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/warehouse/orders/${selectedOrder.id}/pack`, {
                          method: 'POST',
                          body: JSON.stringify({
                            actualWeightKg: packForm.actualWeightKg,
                            lengthCm: packForm.lengthCm,
                            widthCm: packForm.widthCm,
                            heightCm: packForm.heightCm,
                            packagingMaterials: packForm.packagingMaterials,
                            photoUrls: packForm.photoUrl ? [packForm.photoUrl] : [],
                            notes: packForm.notes,
                          }),
                        });
                        notify('Packing confirmation generated.');
                        loadOrders();
                      }}
                      className="px-5 h-10 text-xs font-semibold uppercase bg-[#1C1917] text-white hover:bg-[#722F37]"
                    >
                      Generate Packing Confirmation
                    </button>
                  </div>
                )}
              </div>

              {/* STEP 6 & 7: International Dispatch */}
              <div className="bg-white border border-[#E6DFD6] p-6 space-y-4">
                <h2 className="font-editorial text-2xl flex items-center gap-2">
                  <Plane className="h-5 w-5 text-[#722F37]" /> Steps 6–7: International Dispatch
                </h2>
                {selectedOrder.shipment ? (
                  <div className="text-xs bg-[#F0FDF4] p-4 border border-[#BBF7D0] space-y-1">
                    <p className="font-semibold text-[#166534] flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4" /> Dispatched via {selectedOrder.shipment.courier} — Tracking Published to Customer
                    </p>
                    <p className="font-mono">AWB: {selectedOrder.shipment.trackingNumber}</p>
                    <p>Dispatched by {selectedOrder.shipment.dispatchedBy} on {new Date(selectedOrder.shipment.dispatchedAt).toLocaleString()}</p>
                  </div>
                ) : (
                  <div className="space-y-3 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <select value={dispatchForm.courier} onChange={(e) => setDispatchForm({ ...dispatchForm, courier: e.target.value as Shipment['courier'] })} className="h-10 px-3 border border-[#D6CFC5] bg-white">
                        <option value="DHL Express">DHL Express</option>
                        <option value="FedEx International">FedEx International</option>
                        <option value="UPS Worldwide">UPS Worldwide</option>
                        <option value="Aramex">Aramex</option>
                        <option value="India Post EMS">India Post EMS</option>
                      </select>
                      <input required value={dispatchForm.trackingNumber} onChange={(e) => setDispatchForm({ ...dispatchForm, trackingNumber: e.target.value })} placeholder="Courier AWB / Tracking #" className="h-10 px-3 border border-[#D6CFC5] font-mono uppercase" />
                      <input type="number" step="0.5" value={dispatchForm.shippingCostUsd} onChange={(e) => setDispatchForm({ ...dispatchForm, shippingCostUsd: Number(e.target.value) })} placeholder="Actual Courier Cost USD" className="h-10 px-3 border border-[#D6CFC5]" />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input value={dispatchForm.estimatedDelivery} onChange={(e) => setDispatchForm({ ...dispatchForm, estimatedDelivery: e.target.value })} placeholder="Courier Est. Delivery (e.g. 4–6 business days)" className="h-10 px-3 border border-[#D6CFC5]" />
                      <input value={dispatchForm.labelUrl} onChange={(e) => setDispatchForm({ ...dispatchForm, labelUrl: e.target.value })} placeholder="Shipping Label / Customs Invoice URL (optional)" className="h-10 px-3 border border-[#D6CFC5]" />
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!dispatchForm.trackingNumber.trim()) {
                          notify('Please enter the real courier tracking number before dispatching.', 'error');
                          return;
                        }
                        await apiRequest(`/api/warehouse/orders/${selectedOrder.id}/dispatch`, {
                          method: 'POST',
                          body: JSON.stringify(dispatchForm),
                        });
                        notify(`Order ${selectedOrder.orderNumber} dispatched via ${dispatchForm.courier}!`);
                        setDispatchForm({ ...dispatchForm, trackingNumber: '' });
                        loadOrders();
                      }}
                      className="px-6 h-11 text-xs font-semibold uppercase tracking-wider bg-[#722F37] text-white hover:bg-[#5A232A]"
                    >
                      Mark Dispatched &amp; Publish Tracking
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
