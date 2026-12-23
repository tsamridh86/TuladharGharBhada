import React, { useState, useMemo } from 'react';
import {
  Plus,
  Edit3,
  Archive,
  RotateCcw,
  MapPin,
  Maximize2,
  User,
  Briefcase,
  Phone,
  MessageCircle,
  StickyNote,
  Calendar,
  Search,
  Download,
  ReceiptText,
  UserMinus,
  UserPlus,
  History,
} from 'lucide-react';
import Modal from '../components/Modal';
import DualDateInput from '../components/DualDateInput';
import StatusBadge from '../components/StatusBadge';
import ViberIcon from '../components/ViberIcon';
import {
  formatNPR,
  toNumber,
  generateId,
  buildWhatsAppUrl,
  openViberContact,
} from '../utils/format';
import {
  getTodayDates,
  addYearsToBs,
  bsToAd,
  formatDualDate,
  daysUntilAdDate,
} from '../utils/nepaliDate';
import {
  getActiveContract,
  computePropertyRunningBalance,
  getArchivedContracts,
  getContractHistorySummary,
} from '../utils/ledger';
import {
  generateContractPdf,
  downloadPdfResult,
} from '../utils/pdfGenerator';

const EMPTY_PROPERTY_FORM = {
  property_id: '',
  name: '',
  address: '',
  area_sqft: '',
  default_rent: '',
  default_water_fee: '0',
  default_waste_fee: '0',
  status: 'Active',
  // Linked active tenant fields (stored in Contracts tab)
  contract_id: '',
  tenant_name: '',
  tenant_phone: '',
  business_name: '',
  tenant_notes: '',
  start_date_ad: '',
  start_date_bs: '',
  end_date_ad: '',
  end_date_bs: '',
  security_deposit: '',
  terms_notes: '',
  contract_status: 'Active',
};

export default function PropertiesView({
  properties = [],
  contracts = [],
  bills = [],
  payments = [],
  settings = {},
  onSaveProperty,
  onUpdateProperty,
  onSaveContract,
  onUpdateContract,
  onFinishContractRequest,
  onViewPropertyBills,
  onToast,
}) {
  const [section, setSection] = useState('active'); // 'active' | 'archived_tenants' | 'archived_units'
  const [historySearch, setHistorySearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_PROPERTY_FORM);
  const [saving, setSaving] = useState(false);
  const [confirmArchiveProp, setConfirmArchiveProp] = useState(null);

  const propMap = useMemo(
    () => new Map(properties.map((p) => [p.property_id, p])),
    [properties]
  );

  const activeProperties = useMemo(
    () =>
      properties.filter(
        (p) => String(p.status || 'Active').toLowerCase() !== 'archived'
      ),
    [properties]
  );

  const archivedProperties = useMemo(
    () =>
      properties.filter(
        (p) => String(p.status || 'Active').toLowerCase() === 'archived'
      ),
    [properties]
  );

  const archivedTenants = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return getArchivedContracts(contracts).filter((c) => {
      if (!q) return true;
      const prop = propMap.get(c.property_id);
      return (
        String(c.tenant_name || '').toLowerCase().includes(q) ||
        String(c.business_name || '').toLowerCase().includes(q) ||
        String(c.tenant_phone || '').toLowerCase().includes(q) ||
        String(c.tenant_notes || '').toLowerCase().includes(q) ||
        String(prop?.name || '').toLowerCase().includes(q)
      );
    });
  }, [contracts, historySearch, propMap]);

  const totalArchivedTenants = useMemo(
    () => getArchivedContracts(contracts).length,
    [contracts]
  );

  const openAdd = () => {
    const t = getTodayDates();
    const endBs = addYearsToBs(t.bs, 1);
    setForm({
      ...EMPTY_PROPERTY_FORM,
      start_date_ad: t.ad,
      start_date_bs: t.bs,
      end_date_ad: bsToAd(endBs),
      end_date_bs: endBs,
    });
    setModalOpen(true);
  };

  const openEdit = (prop) => {
    const activeContract = getActiveContract(contracts, prop.property_id);
    const t = getTodayDates();
    const endBs = addYearsToBs(t.bs, 1);
    setForm({
      property_id: prop.property_id,
      name: prop.name || '',
      address: prop.address || '',
      area_sqft: prop.area_sqft || '',
      default_rent: prop.default_rent || '',
      default_water_fee: prop.default_water_fee || '0',
      default_waste_fee: prop.default_waste_fee || '0',
      status: prop.status || 'Active',
      contract_id: activeContract?.contract_id || '',
      tenant_name: activeContract?.tenant_name || '',
      tenant_phone: activeContract?.tenant_phone || '',
      business_name: activeContract?.business_name || '',
      tenant_notes: activeContract?.tenant_notes || '',
      start_date_ad: activeContract?.start_date_ad || t.ad,
      start_date_bs: activeContract?.start_date_bs || t.bs,
      end_date_ad: activeContract?.end_date_ad || bsToAd(endBs),
      end_date_bs: activeContract?.end_date_bs || endBs,
      security_deposit: activeContract?.security_deposit || '',
      terms_notes: activeContract?.terms_notes || '',
      contract_status: activeContract?.status || 'Active',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      onToast?.('Please enter a property name.', 'error');
      return;
    }

    setSaving(true);
    try {
      const propertyId = form.property_id || generateId('PROP');
      const propPayload = {
        property_id: propertyId,
        name: form.name.trim(),
        address: form.address.trim(),
        area_sqft: form.area_sqft ? String(toNumber(form.area_sqft)) : '',
        default_rent: String(toNumber(form.default_rent)),
        default_water_fee: String(toNumber(form.default_water_fee)),
        default_waste_fee: String(toNumber(form.default_waste_fee)),
        status: form.status || 'Active',
      };

      if (form.property_id) {
        await onUpdateProperty(propPayload);
      } else {
        await onSaveProperty(propPayload);
      }

      // Save or update the active tenant in this property (stored on Contracts row)
      const hasTenantName = form.tenant_name.trim().length > 0;
      if (form.contract_id) {
        const existing = contracts.find((c) => c.contract_id === form.contract_id);
        if (existing) {
          await onUpdateContract({
            ...existing,
            tenant_name: form.tenant_name.trim() || existing.tenant_name,
            tenant_phone: form.tenant_phone.trim(),
            business_name: form.business_name.trim(),
            tenant_notes: form.tenant_notes.trim(),
            start_date_ad: form.start_date_ad || existing.start_date_ad,
            start_date_bs: form.start_date_bs || existing.start_date_bs,
            end_date_ad: form.end_date_ad || existing.end_date_ad,
            end_date_bs: form.end_date_bs || existing.end_date_bs,
            monthly_rent: existing.monthly_rent || propPayload.default_rent,
            security_deposit:
              form.security_deposit !== ''
                ? String(toNumber(form.security_deposit))
                : existing.security_deposit,
          });
        }
      } else if (hasTenantName) {
        const t = getTodayDates();
        const endBs = addYearsToBs(t.bs, 1);
        await onSaveContract({
          contract_id: generateId('CONT'),
          property_id: propertyId,
          tenant_name: form.tenant_name.trim(),
          tenant_phone: form.tenant_phone.trim(),
          business_name: form.business_name.trim(),
          tenant_notes: form.tenant_notes.trim(),
          start_date_ad: form.start_date_ad || t.ad,
          start_date_bs: form.start_date_bs || t.bs,
          end_date_ad: form.end_date_ad || bsToAd(endBs),
          end_date_bs: form.end_date_bs || endBs,
          monthly_rent: propPayload.default_rent,
          security_deposit: String(toNumber(form.security_deposit || propPayload.default_rent)),
          terms_notes: form.terms_notes.trim(),
          status: 'Active',
        });
      }

      setModalOpen(false);
    } catch {
      // Keep modal open on 401/network error
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveConfirm = async () => {
    if (!confirmArchiveProp) return;
    setSaving(true);
    try {
      await onUpdateProperty({
        ...confirmArchiveProp,
        status: 'Archived',
      });
      setConfirmArchiveProp(null);
    } catch {
      // handled upstream
    } finally {
      setSaving(false);
    }
  };

  const handleRestore = async (prop) => {
    try {
      await onUpdateProperty({ ...prop, status: 'Active' });
    } catch {
      // handled upstream
    }
  };

  const handleDownloadAgreement = (contract) => {
    const prop = propMap.get(contract.property_id);
    const pdf = generateContractPdf({
      contract,
      property: prop,
      settings,
      formatDualDateFn: formatDualDate,
    });
    downloadPdfResult(pdf);
    onToast?.('Rental Agreement PDF downloaded.', 'success');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            Properties &amp; Tenants
          </h1>
          <p className="text-sm text-slate-500">
            Manage each unit and its current tenant together. Finish a contract to archive past tenants for history.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="min-h-[48px] px-5 rounded-2xl bg-brand-700 hover:bg-brand-800 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition shrink-0"
        >
          <Plus className="w-5 h-5" />
          Add Property
        </button>
      </div>

      {/* 3-way Segmented Toggle */}
      <div className="inline-flex flex-wrap rounded-2xl bg-slate-200/70 p-1 gap-1 w-full sm:w-auto">
        <button
          type="button"
          onClick={() => setSection('active')}
          className={`flex-1 sm:flex-none min-h-[42px] px-3.5 rounded-xl text-xs sm:text-sm font-bold transition ${
            section === 'active'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-800'
          }`}
        >
          Active ({activeProperties.length})
        </button>
        <button
          type="button"
          onClick={() => setSection('archived_tenants')}
          className={`flex-1 sm:flex-none min-h-[42px] px-3.5 rounded-xl text-xs sm:text-sm font-bold transition flex items-center justify-center gap-1.5 ${
            section === 'archived_tenants'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-800'
          }`}
        >
          <History className="w-4 h-4 shrink-0" />
          Archived Tenants ({totalArchivedTenants})
        </button>
        <button
          type="button"
          onClick={() => setSection('archived_units')}
          className={`flex-1 sm:flex-none min-h-[42px] px-3.5 rounded-xl text-xs sm:text-sm font-bold transition ${
            section === 'archived_units'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-800'
          }`}
        >
          Archived Units ({archivedProperties.length})
        </button>
      </div>

      {/* ACTIVE PROPERTIES WITH TENANT DETAILS */}
      {section === 'active' && (
        <>
          {activeProperties.length === 0 ? (
            <div className="bg-white rounded-3xl border-2 border-dashed border-slate-300 p-10 text-center space-y-2">
              <p className="text-lg font-bold text-slate-800">No active properties yet</p>
              <p className="text-sm text-slate-500">
                Tap &ldquo;Add Property&rdquo; to add your first rental unit and tenant.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {activeProperties.map((prop) => {
                const contract = getActiveContract(contracts, prop.property_id);
                const balance = computePropertyRunningBalance(
                  prop.property_id,
                  bills,
                  payments
                );
                const daysLeft = contract ? daysUntilAdDate(contract.end_date_ad) : NaN;
                const expiringSoon =
                  contract && Number.isFinite(daysLeft) && daysLeft <= 30;

                return (
                  <div
                    key={prop.property_id}
                    className={`bg-white rounded-3xl border p-5 shadow-sm flex flex-col gap-4 ${
                      expiringSoon ? 'border-amber-300 ring-2 ring-amber-100' : 'border-slate-200'
                    }`}
                  >
                    {/* Property Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-lg font-extrabold text-slate-900 leading-snug">
                          {prop.name}
                        </h3>
                        {prop.address && (
                          <p className="text-xs sm:text-sm text-slate-500 flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{prop.address}</span>
                          </p>
                        )}
                      </div>
                      {!contract ? (
                        <StatusBadge status="No Bill" label="Vacant" size="sm" />
                      ) : expiringSoon ? (
                        <StatusBadge
                          status="Expiring"
                          label={
                            daysLeft < 0
                              ? `Expired ${Math.abs(daysLeft)}d ago`
                              : daysLeft === 0
                              ? 'Expires Today'
                              : `${daysLeft}d left`
                          }
                          size="sm"
                        />
                      ) : (
                        <StatusBadge status="Active" label="Occupied" size="sm" />
                      )}
                    </div>

                    {/* Property Rent & Balance */}
                    <div className="grid grid-cols-2 gap-2.5 text-sm">
                      <div className="rounded-2xl bg-slate-50 p-3">
                        <p className="text-xs font-semibold text-slate-500">
                          Monthly Rent
                        </p>
                        <p className="text-lg font-extrabold text-slate-900 tabular-nums">
                          {formatNPR(contract?.monthly_rent || prop.default_rent)}
                        </p>
                      </div>
                      <div className="rounded-2xl bg-slate-50 p-3">
                        <p className="text-xs font-semibold text-slate-500">
                          Running Balance
                        </p>
                        <p
                          className={`text-lg font-extrabold tabular-nums ${
                            balance > 0
                              ? 'text-rose-700'
                              : balance < 0
                              ? 'text-blue-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {balance < 0
                            ? `Adv ${formatNPR(Math.abs(balance))}`
                            : formatNPR(balance)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-slate-500">
                      {prop.area_sqft && (
                        <span className="flex items-center gap-1">
                          <Maximize2 className="w-3.5 h-3.5" /> {prop.area_sqft} sq. ft.
                        </span>
                      )}
                      <span>Water: {formatNPR(prop.default_water_fee)}</span>
                      <span>Waste: {formatNPR(prop.default_waste_fee)}</span>
                    </div>

                    {/* Embedded Current Tenant Section */}
                    {contract ? (
                      <div className="rounded-2xl bg-emerald-50/60 border border-emerald-200/80 p-3.5 space-y-2.5">
                        <div className="space-y-1">
                          <p className="text-[11px] font-bold text-emerald-800 uppercase tracking-wide">
                            Current Tenant
                          </p>
                          <p className="text-base font-extrabold text-slate-900 flex items-center gap-1.5">
                            <User className="w-4 h-4 text-brand-700 shrink-0" />
                            {contract.tenant_name}
                          </p>
                          {contract.business_name && (
                            <p className="text-sm font-semibold text-brand-800 flex items-center gap-1.5">
                              <Briefcase className="w-4 h-4 shrink-0" />
                              {contract.business_name}
                            </p>
                          )}
                          {contract.tenant_phone && (
                            <p className="text-sm font-bold text-slate-700 flex items-center gap-1.5 tabular-nums">
                              <Phone className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                              {contract.tenant_phone}
                            </p>
                          )}
                          {contract.tenant_notes && (
                            <p className="text-xs text-slate-700 bg-white/80 rounded-xl px-2.5 py-2 flex items-start gap-1.5 border border-emerald-100 mt-1 whitespace-pre-line">
                              <StickyNote className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                              <span>{contract.tenant_notes}</span>
                            </p>
                          )}
                        </div>

                        {/* Direct Contact Buttons: Call / WhatsApp / Viber */}
                        {contract.tenant_phone && (
                          <div className="grid grid-cols-3 gap-2 pt-0.5">
                            <a
                              href={`tel:${contract.tenant_phone}`}
                              className="min-h-[44px] px-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-1 transition"
                            >
                              <Phone className="w-3.5 h-3.5 shrink-0" />
                              Call
                            </a>
                            <button
                              type="button"
                              onClick={() =>
                                window.open(
                                  buildWhatsAppUrl(
                                    contract.tenant_phone,
                                    `Namaste ${contract.tenant_name},`
                                  ),
                                  '_blank',
                                  'noopener'
                                )
                              }
                              className="min-h-[44px] px-2 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-xs flex items-center justify-center gap-1 transition"
                            >
                              <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                              WhatsApp
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                openViberContact(
                                  contract.tenant_phone,
                                  `Namaste ${contract.tenant_name},`,
                                  onToast
                                )
                              }
                              className="min-h-[44px] px-2 rounded-xl bg-[#7360F2] hover:bg-[#5E4BD8] text-white font-bold text-xs flex items-center justify-center gap-1 transition"
                            >
                              <ViberIcon className="w-3.5 h-3.5 shrink-0" />
                              Viber
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-300 p-3.5 flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-500">
                          No active tenant in this unit
                        </span>
                        <button
                          type="button"
                          onClick={() => openEdit(prop)}
                          className="min-h-[40px] px-3.5 rounded-xl bg-brand-700 hover:bg-brand-800 text-white font-bold text-xs flex items-center gap-1.5 shrink-0 transition"
                        >
                          <UserPlus className="w-4 h-4" />
                          Add Tenant
                        </button>
                      </div>
                    )}

                    {/* Property & Contract Actions */}
                    <div className="flex flex-wrap gap-2 pt-1 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => openEdit(prop)}
                        className="flex-1 min-h-[46px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition"
                      >
                        <Edit3 className="w-4 h-4" />
                        Edit Details
                      </button>

                      {contract && (
                        <button
                          type="button"
                          onClick={() => onFinishContractRequest(contract, prop, balance)}
                          className="flex-1 min-h-[46px] px-3 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition"
                        >
                          <UserMinus className="w-4 h-4" />
                          Finish Contract
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setConfirmArchiveProp(prop)}
                        title="Archive Unit"
                        className="min-h-[46px] px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs flex items-center justify-center gap-1 transition"
                      >
                        <Archive className="w-4 h-4" />
                        <span className="hidden sm:inline">Archive Unit</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ARCHIVED TENANTS (READ-ONLY HISTORY) */}
      {section === 'archived_tenants' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-slate-100 border border-slate-200 rounded-2xl p-3.5">
            <p className="text-xs sm:text-sm text-slate-700 font-medium">
              <strong>History Only:</strong> Past tenants whose contracts have finished. Kept here for reference — hidden from daily billing &amp; dashboard.
            </p>
            <div className="relative sm:w-64 shrink-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                placeholder="Search past tenant..."
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-300 bg-white text-sm font-medium focus:border-brand-600 outline-none"
              />
            </div>
          </div>

          {archivedTenants.length === 0 ? (
            <div className="bg-white rounded-3xl border-2 border-dashed border-slate-300 p-10 text-center space-y-2">
              <History className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="text-lg font-bold text-slate-800">
                {historySearch.trim()
                  ? 'No matching past tenants'
                  : 'No archived tenants yet'}
              </p>
              <p className="text-sm text-slate-500">
                When you tap &ldquo;Finish Contract&rdquo; on any active property, that tenant moves here safely for historical review.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {archivedTenants.map((c) => {
                const prop = propMap.get(c.property_id);
                const hist = getContractHistorySummary(c, bills, payments);

                return (
                  <div
                    key={c.contract_id}
                    className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm flex flex-col gap-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-lg font-extrabold text-slate-800 truncate">
                          {c.tenant_name}
                        </h3>
                        {c.business_name && (
                          <p className="text-sm font-semibold text-slate-600 flex items-center gap-1.5 mt-0.5">
                            <Briefcase className="w-4 h-4 text-slate-400 shrink-0" />
                            <span className="truncate">{c.business_name}</span>
                          </p>
                        )}
                        <p className="text-xs font-bold text-brand-700 mt-1">
                          Unit: {prop?.name || 'Property'}
                        </p>
                        {c.tenant_phone && (
                          <p className="text-xs font-semibold text-slate-500 mt-0.5 tabular-nums">
                            Phone: {c.tenant_phone}
                          </p>
                        )}
                      </div>
                      <StatusBadge status="Ended" label="Archived" size="sm" />
                    </div>

                    <div className="rounded-2xl bg-slate-50 p-3 text-xs text-slate-600 space-y-1">
                      <p className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>
                          <strong>From:</strong> {formatDualDate(c.start_date_ad, c.start_date_bs)}
                        </span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>
                          <strong>Ended:</strong> {formatDualDate(c.end_date_ad, c.end_date_bs)}
                        </span>
                      </p>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-xl bg-slate-50 p-2.5">
                        <p className="text-[11px] font-semibold text-slate-500">Rent</p>
                        <p className="text-sm font-extrabold text-slate-900 tabular-nums">
                          {formatNPR(c.monthly_rent)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-2.5">
                        <p className="text-[11px] font-semibold text-slate-500">Deposit</p>
                        <p className="text-sm font-extrabold text-slate-900 tabular-nums">
                          {formatNPR(c.security_deposit)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-2.5">
                        <p className="text-[11px] font-semibold text-slate-500">
                          Bills ({hist.billCount})
                        </p>
                        <p
                          className={`text-sm font-extrabold tabular-nums ${
                            hist.balance > 0 ? 'text-rose-700' : 'text-emerald-700'
                          }`}
                        >
                          {hist.billCount > 0 ? formatNPR(hist.totalPaid) : '-'}
                        </p>
                      </div>
                    </div>

                    {c.tenant_notes && (
                      <div className="rounded-2xl bg-amber-50/70 border border-amber-200 px-3.5 py-2.5 text-xs text-slate-700 flex items-start gap-2">
                        <StickyNote className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <p className="whitespace-pre-line">{c.tenant_notes}</p>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => handleDownloadAgreement(c)}
                        className="min-h-[44px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center justify-center gap-1.5 transition"
                      >
                        <Download className="w-4 h-4" />
                        Agreement PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => onViewPropertyBills(c.property_id)}
                        className="min-h-[44px] px-3 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 font-bold text-xs flex items-center justify-center gap-1.5 transition"
                      >
                        <ReceiptText className="w-4 h-4" />
                        View Unit Bills
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ARCHIVED UNITS */}
      {section === 'archived_units' && (
        <>
          {archivedProperties.length === 0 ? (
            <div className="bg-white rounded-3xl border-2 border-dashed border-slate-300 p-10 text-center space-y-2">
              <p className="text-lg font-bold text-slate-800">No archived units</p>
              <p className="text-sm text-slate-500">
                When you archive a room or shutter itself, it appears here so past bills stay intact.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {archivedProperties.map((prop) => (
                <div
                  key={prop.property_id}
                  className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-extrabold text-slate-800">
                        {prop.name}
                      </h3>
                      {prop.address && (
                        <p className="text-xs text-slate-500 mt-0.5">{prop.address}</p>
                      )}
                    </div>
                    <StatusBadge status="Archived" size="sm" />
                  </div>
                  <p className="text-sm font-semibold text-slate-600">
                    Default Rent: {formatNPR(prop.default_rent)}
                  </p>
                  <div className="flex gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => handleRestore(prop)}
                      className="flex-1 min-h-[46px] px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-bold text-sm flex items-center justify-center gap-1.5 transition"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Restore Unit
                    </button>
                    <button
                      type="button"
                      onClick={() => onViewPropertyBills(prop.property_id)}
                      className="flex-1 min-h-[46px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-sm flex items-center justify-center gap-1.5 transition"
                    >
                      <ReceiptText className="w-4 h-4" />
                      Past Bills
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Combined Add / Edit Property & Current Tenant Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={form.property_id ? 'Edit Property & Tenant' : 'Add Property & Tenant'}
        subtitle="Property specs and the tenant living/working inside it"
        maxWidth="max-w-xl"
        footer={
          <button
            type="submit"
            form="property-tenant-form"
            disabled={saving}
            className="w-full min-h-[52px] rounded-2xl bg-brand-700 hover:bg-brand-800 text-white font-bold text-base transition disabled:opacity-60"
          >
            {saving
              ? 'Saving...'
              : form.property_id
              ? 'Save Changes'
              : 'Save Property & Tenant'}
          </button>
        }
      >
        <form id="property-tenant-form" onSubmit={handleSubmit} className="space-y-5">
          {/* Property Section */}
          <div className="space-y-3">
            <h3 className="text-xs font-extrabold text-slate-500 uppercase tracking-wider">
              Property Details
            </h3>
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-slate-700">
                Property / Unit Name <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Ground Floor Shutter (Shop A)"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 font-semibold focus:border-brand-600 focus:ring-2 focus:ring-brand-100 outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-slate-700">Address</label>
              <input
                type="text"
                placeholder="e.g. New Baneshwor, Kathmandu"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 font-medium focus:border-brand-600 outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-700">
                  Area (sq. ft.)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  placeholder="e.g. 850"
                  value={form.area_sqft}
                  onChange={(e) => setForm({ ...form, area_sqft: e.target.value })}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 font-bold tabular-nums focus:border-brand-600 outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-700">
                  Default Rent (Rs.) <span className="text-rose-600">*</span>
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  required
                  placeholder="e.g. 22000"
                  value={form.default_rent}
                  onChange={(e) => setForm({ ...form, default_rent: e.target.value })}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 font-bold tabular-nums focus:border-brand-600 outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-700">
                  Water Fee (Rs.)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  value={form.default_water_fee}
                  onChange={(e) =>
                    setForm({ ...form, default_water_fee: e.target.value })
                  }
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 font-bold tabular-nums focus:border-brand-600 outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-700">
                  Waste Fee (Rs.)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  value={form.default_waste_fee}
                  onChange={(e) =>
                    setForm({ ...form, default_waste_fee: e.target.value })
                  }
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 font-bold tabular-nums focus:border-brand-600 outline-none"
                />
              </div>
            </div>
          </div>

          {/* Current Tenant Section */}
          <div className="space-y-3 border-t border-slate-200 pt-4">
            <div>
              <h3 className="text-xs font-extrabold text-brand-800 uppercase tracking-wider">
                Current Tenant in This Property
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {form.contract_id
                  ? 'Updates the active tenant & contract for this unit.'
                  : 'Optional — leave blank if the unit is currently vacant.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-700">
                  Tenant Full Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Ramesh Shrestha"
                  value={form.tenant_name}
                  onChange={(e) => setForm({ ...form, tenant_name: e.target.value })}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 font-semibold focus:border-brand-600 outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-semibold text-slate-700">
                  Phone (Call / WhatsApp / Viber)
                </label>
                <input
                  type="tel"
                  placeholder="e.g. 9841234567"
                  value={form.tenant_phone}
                  onChange={(e) => setForm({ ...form, tenant_phone: e.target.value })}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 font-bold tabular-nums focus:border-brand-600 outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-slate-700">
                Name of the Business (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Shrestha Stationery & Printing"
                value={form.business_name}
                onChange={(e) => setForm({ ...form, business_name: e.target.value })}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 font-medium focus:border-brand-600 outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-slate-700">
                Additional Notes (Optional)
              </label>
              <textarea
                rows={3}
                placeholder="e.g. Prefers Viber, alternate family phone, citizenship ID, parking notes..."
                value={form.tenant_notes}
                onChange={(e) => setForm({ ...form, tenant_notes: e.target.value })}
                className="w-full p-3.5 rounded-xl border border-slate-300 font-medium focus:border-brand-600 outline-none"
              />
            </div>

            {(form.tenant_name.trim() || form.contract_id) && (
              <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-2xl p-3.5">
                <p className="text-xs font-bold text-slate-600 uppercase">
                  Contract Dates &amp; Deposit
                </p>
                <DualDateInput
                  label="Start Date"
                  valueAd={form.start_date_ad}
                  valueBs={form.start_date_bs}
                  onChange={({ ad, bs }) =>
                    setForm((prev) => ({
                      ...prev,
                      start_date_ad: ad,
                      start_date_bs: bs,
                    }))
                  }
                />
                <DualDateInput
                  label="End Date"
                  valueAd={form.end_date_ad}
                  valueBs={form.end_date_bs}
                  onChange={({ ad, bs }) =>
                    setForm((prev) => ({
                      ...prev,
                      end_date_ad: ad,
                      end_date_bs: bs,
                    }))
                  }
                />
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-slate-700">
                    Security Deposit (Rs.)
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    placeholder="e.g. 44000"
                    value={form.security_deposit}
                    onChange={(e) =>
                      setForm({ ...form, security_deposit: e.target.value })
                    }
                    className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white font-bold tabular-nums focus:border-brand-600 outline-none"
                  />
                </div>
              </div>
            )}
          </div>
        </form>
      </Modal>

      {/* Confirm Archive Unit Modal */}
      <Modal
        open={!!confirmArchiveProp}
        onClose={() => setConfirmArchiveProp(null)}
        title="Archive Unit?"
        subtitle={confirmArchiveProp?.name}
        footer={
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setConfirmArchiveProp(null)}
              className="min-h-[48px] rounded-xl bg-white border border-slate-300 font-bold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleArchiveConfirm}
              className="min-h-[48px] rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-bold disabled:opacity-60"
            >
              {saving ? 'Archiving...' : 'Yes, Archive Unit'}
            </button>
          </div>
        }
      >
        <p className="text-base text-slate-600 leading-relaxed">
          This hides <strong>{confirmArchiveProp?.name}</strong> from your monthly
          Dashboard without deleting anything. All past bills and payments stay safely
          stored, and you can restore it anytime from <strong>Archived Units</strong>.
        </p>
      </Modal>
    </div>
  );
}
