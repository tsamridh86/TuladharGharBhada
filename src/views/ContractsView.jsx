import React, { useState, useMemo } from 'react';
import {
  Plus,
  Download,
  Share2,
  Edit3,
  FileSignature,
  Phone,
  Calendar,
  StopCircle,
  Zap,
  MessageCircle,
  Briefcase,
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
  generateContractPdf,
  downloadPdfResult,
  sharePdfFile,
} from '../utils/pdfGenerator';
import { computePropertyRunningBalance } from '../utils/ledger';

function createEmptyContractForm(properties = []) {
  const t = getTodayDates();
  const endBs = addYearsToBs(t.bs, 1);
  const endAd = bsToAd(endBs);
  const firstActive =
    properties.find((p) => String(p.status || 'Active').toLowerCase() !== 'archived') ||
    properties[0];

  return {
    contract_id: '',
    property_id: firstActive?.property_id || '',
    property_name: firstActive?.name || '',
    property_address: firstActive?.address || '',
    area_sqft: firstActive?.area_sqft || '',
    tenant_name: '',
    tenant_phone: '',
    business_name: '',
    tenant_notes: '',
    start_date_ad: t.ad,
    start_date_bs: t.bs,
    end_date_ad: endAd,
    end_date_bs: endBs,
    monthly_rent: firstActive?.default_rent || '',
    security_deposit: firstActive?.default_rent || '',
    terms_notes: '',
    status: 'Active',
  };
}

export default function ContractsView({
  properties = [],
  contracts = [],
  bills = [],
  payments = [],
  settings = {},
  onSaveContract,
  onUpdateContract,
  onFinishContractRequest,
  onToast,
}) {
  const [showEnded, setShowEnded] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [isQuickMode, setIsQuickMode] = useState(false);
  const [form, setForm] = useState(() => createEmptyContractForm(properties));
  const [saving, setSaving] = useState(false);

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

  const visibleContracts = useMemo(() => {
    return contracts
      .filter((c) => {
        const ended = String(c.status || 'Active').toLowerCase() === 'ended';
        return showEnded ? ended : !ended;
      })
      .sort((a, b) => String(a.end_date_ad || '').localeCompare(String(b.end_date_ad || '')));
  }, [contracts, showEnded]);

  const endedCount = useMemo(
    () =>
      contracts.filter((c) => String(c.status || 'Active').toLowerCase() === 'ended')
        .length,
    [contracts]
  );

  const openNewContract = (quick = false) => {
    setIsQuickMode(quick);
    setForm(createEmptyContractForm(activeProperties));
    setModalOpen(true);
  };

  const openEditContract = (contract) => {
    setIsQuickMode(false);
    const prop = propMap.get(contract.property_id);
    setForm({
      ...contract,
      business_name: contract.business_name || '',
      tenant_notes: contract.tenant_notes || '',
      property_name: prop?.name || '',
      property_address: prop?.address || '',
      area_sqft: prop?.area_sqft || '',
    });
    setModalOpen(true);
  };

  const handlePropertySelect = (propId) => {
    const prop = propMap.get(propId);
    setForm((prev) => ({
      ...prev,
      property_id: propId,
      property_name: prop?.name || prev.property_name,
      property_address: prop?.address || prev.property_address,
      area_sqft: prop?.area_sqft || prev.area_sqft,
      monthly_rent: prev.contract_id ? prev.monthly_rent : prop?.default_rent || prev.monthly_rent,
    }));
  };

  const buildPdfFromRecord = (record) => {
    const prop = propMap.get(record.property_id) || {
      name: record.property_name,
      address: record.property_address,
      area_sqft: record.area_sqft,
    };
    return generateContractPdf({
      contract: record,
      property: prop,
      settings,
      formatDualDateFn: formatDualDate,
    });
  };

  const handleDownloadPdf = (record) => {
    downloadPdfResult(buildPdfFromRecord(record));
    onToast?.('Rental Agreement PDF downloaded!', 'success');
  };

  const handleSharePdf = async (record) => {
    const pdf = buildPdfFromRecord(record);
    const res = await sharePdfFile(pdf, {
      title: `Rental Agreement - ${record.tenant_name}`,
      text: `Rental Agreement for ${record.tenant_name}`,
    });
    if (res.fallbackNeeded) {
      downloadPdfResult(pdf);
      onToast?.('Sharing not supported on this browser — PDF downloaded instead.', 'info');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.tenant_name.trim()) {
      onToast?.('Please enter tenant name.', 'error');
      return;
    }

    const payload = {
      contract_id: form.contract_id || generateId('CONT'),
      property_id: form.property_id,
      tenant_name: form.tenant_name.trim(),
      tenant_phone: form.tenant_phone.trim(),
      business_name: (form.business_name || '').trim(),
      tenant_notes: (form.tenant_notes || '').trim(),
      start_date_ad: form.start_date_ad,
      start_date_bs: form.start_date_bs,
      end_date_ad: form.end_date_ad,
      end_date_bs: form.end_date_bs,
      monthly_rent: String(toNumber(form.monthly_rent)),
      security_deposit: String(toNumber(form.security_deposit)),
      terms_notes: form.terms_notes.trim(),
      status: form.status || 'Active',
    };

    setSaving(true);
    try {
      if (form.contract_id) {
        await onUpdateContract(payload);
      } else {
        await onSaveContract(payload);
      }
      setModalOpen(false);
    } catch {
      // keep modal open
    } finally {
      setSaving(false);
    }
  };

  const handleEndContract = (contract) => {
    const prop = propMap.get(contract.property_id);
    const balance = computePropertyRunningBalance(contract.property_id, bills, payments);
    if (onFinishContractRequest) {
      onFinishContractRequest(contract, prop, balance);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Contracts</h1>
          <p className="text-sm text-slate-500">
            Save tenancy records or generate a ready-to-sign PDF agreement on the spot
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openNewContract(true)}
            className="min-h-[48px] px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm flex items-center gap-1.5 transition"
          >
            <Zap className="w-4 h-4 text-amber-400" />
            Quick Contract PDF
          </button>
          <button
            type="button"
            onClick={() => openNewContract(false)}
            className="min-h-[48px] px-4 rounded-2xl bg-brand-700 hover:bg-brand-800 text-white font-bold text-sm flex items-center gap-1.5 shadow-sm transition"
          >
            <Plus className="w-5 h-5" />
            New Contract
          </button>
        </div>
      </div>

      {/* Active / Ended toggle */}
      <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
        <button
          type="button"
          onClick={() => setShowEnded(false)}
          className={`min-h-[42px] px-4 rounded-lg text-sm font-bold transition ${
            !showEnded ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          Active ({contracts.length - endedCount})
        </button>
        <button
          type="button"
          onClick={() => setShowEnded(true)}
          className={`min-h-[42px] px-4 rounded-lg text-sm font-bold transition ${
            showEnded ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          Archived Tenants ({endedCount})
        </button>
      </div>

      {visibleContracts.length === 0 ? (
        <div className="bg-white rounded-3xl border-2 border-dashed border-slate-300 p-10 text-center space-y-2">
          <FileSignature className="w-10 h-10 text-slate-400 mx-auto" />
          <p className="text-lg font-bold text-slate-800">
            {showEnded ? 'No ended contracts' : 'No active contracts yet'}
          </p>
          <p className="text-sm text-slate-500">
            Create a contract or tap &ldquo;Quick Contract PDF&rdquo; to generate a printable agreement instantly.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleContracts.map((c) => {
            const prop = propMap.get(c.property_id);
            const displayPhone = c.tenant_phone || '';
            const daysLeft = daysUntilAdDate(c.end_date_ad);
            const isActive = String(c.status || 'Active').toLowerCase() === 'active';
            const expiringSoon = isActive && Number.isFinite(daysLeft) && daysLeft <= 30;

            return (
              <div
                key={c.contract_id}
                className={`bg-white rounded-3xl border p-5 shadow-sm flex flex-col gap-4 ${
                  expiringSoon ? 'border-amber-300 ring-2 ring-amber-100' : 'border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-lg font-extrabold text-slate-900 truncate">
                      {c.tenant_name}
                    </h3>
                    {c.business_name && (
                      <p className="text-xs font-semibold text-slate-600 flex items-center gap-1 truncate mt-0.5">
                        <Briefcase className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        {c.business_name}
                      </p>
                    )}
                    <p className="text-sm font-semibold text-brand-700 truncate">
                      {prop?.name || 'Property'}
                    </p>
                    {displayPhone && (
                      <a
                        href={`tel:${displayPhone}`}
                        className="text-xs font-medium text-slate-600 inline-flex items-center gap-1 mt-1 hover:text-brand-700"
                      >
                        <Phone className="w-3.5 h-3.5" /> {displayPhone}
                      </a>
                    )}
                  </div>
                  {expiringSoon ? (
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
                    <StatusBadge status={isActive ? 'Active' : 'Ended'} size="sm" />
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-2xl bg-slate-50 p-3">
                    <p className="text-xs font-semibold text-slate-500">Monthly Rent</p>
                    <p className="text-lg font-extrabold text-slate-900 tabular-nums">
                      {formatNPR(c.monthly_rent)}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-slate-50 p-3">
                    <p className="text-xs font-semibold text-slate-500">Deposit</p>
                    <p className="text-lg font-extrabold text-slate-900 tabular-nums">
                      {formatNPR(c.security_deposit)}
                    </p>
                  </div>
                </div>

                <div className="text-xs text-slate-600 space-y-1 bg-slate-50/70 rounded-xl p-3">
                  <p className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>
                      <strong>Start:</strong> {formatDualDate(c.start_date_ad, c.start_date_bs)}
                    </span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>
                      <strong>End:</strong> {formatDualDate(c.end_date_ad, c.end_date_bs)}
                    </span>
                  </p>
                </div>

                {/* Actions */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownloadPdf(c)}
                    className="min-h-[46px] px-3 rounded-xl bg-brand-700 hover:bg-brand-800 text-white font-bold text-sm flex items-center justify-center gap-1.5 transition"
                  >
                    <Download className="w-4 h-4" />
                    Agreement PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSharePdf(c)}
                    className="min-h-[46px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm flex items-center justify-center gap-1.5 transition"
                  >
                    <Share2 className="w-4 h-4" />
                    Share PDF
                  </button>
                </div>

                {isActive && displayPhone && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        window.open(
                          buildWhatsAppUrl(displayPhone, `Namaste ${c.tenant_name},`),
                          '_blank',
                          'noopener'
                        )
                      }
                      className="min-h-[44px] px-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-bold text-xs flex items-center justify-center gap-1.5 transition"
                    >
                      <MessageCircle className="w-4 h-4" />
                      WhatsApp
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        openViberContact(displayPhone, `Namaste ${c.tenant_name},`, onToast)
                      }
                      className="min-h-[44px] px-3 rounded-xl bg-[#7360F2] hover:bg-[#5E4BD8] text-white font-bold text-xs flex items-center justify-center gap-1.5 transition"
                    >
                      <ViberIcon className="w-4 h-4" />
                      Viber
                    </button>
                  </div>
                )}

                <div className="flex gap-2 border-t border-slate-100 pt-2">
                  <button
                    type="button"
                    onClick={() => openEditContract(c)}
                    className="flex-1 min-h-[42px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center justify-center gap-1.5 transition"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  {isActive && (
                    <button
                      type="button"
                      onClick={() => handleEndContract(c)}
                      className="flex-1 min-h-[42px] px-3 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 font-bold text-xs flex items-center justify-center gap-1.5 transition"
                    >
                      <StopCircle className="w-3.5 h-3.5" />
                      Finish &amp; Archive
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* New / Edit / Quick Contract Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          isQuickMode
            ? 'Quick Rental Agreement PDF'
            : form.contract_id
            ? 'Edit Contract'
            : 'New Rental Contract'
        }
        subtitle={
          isQuickMode
            ? 'Generate & download a formal agreement on the spot (optionally save too)'
            : 'Dual BS/AD dates with ready-to-sign PDF export'
        }
        maxWidth="max-w-xl"
        footer={
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleDownloadPdf(form)}
                className="min-h-[48px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm flex items-center justify-center gap-1.5 transition"
              >
                <Download className="w-4 h-4" />
                Download PDF Now
              </button>
              <button
                type="button"
                onClick={() => handleSharePdf(form)}
                className="min-h-[48px] px-3 rounded-xl bg-white border-2 border-slate-300 hover:bg-slate-50 text-slate-900 font-bold text-sm flex items-center justify-center gap-1.5 transition"
              >
                <Share2 className="w-4 h-4" />
                Share PDF
              </button>
            </div>
            <button
              type="submit"
              form="contract-form"
              disabled={saving}
              className="w-full min-h-[50px] rounded-2xl bg-brand-700 hover:bg-brand-800 text-white font-bold text-base transition disabled:opacity-60"
            >
              {saving
                ? 'Saving...'
                : form.contract_id
                ? 'Save Contract Changes'
                : isQuickMode
                ? 'Also Save to Contracts Sheet'
                : 'Save Contract'}
            </button>
          </div>
        }
      >
        <form id="contract-form" onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-slate-700">
              Select Property
            </label>
            <select
              value={form.property_id}
              onChange={(e) => handlePropertySelect(e.target.value)}
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white font-bold text-slate-900 outline-none focus:border-brand-600"
            >
              <option value="">— Custom / Unlisted Property —</option>
              {activeProperties.map((p) => (
                <option key={p.property_id} value={p.property_id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          {!form.property_id && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-slate-50 p-3 rounded-2xl border border-slate-200">
              <input
                type="text"
                placeholder="Property name"
                value={form.property_name}
                onChange={(e) => setForm({ ...form, property_name: e.target.value })}
                className="sm:col-span-2 min-h-[46px] px-3 rounded-xl border border-slate-300 bg-white font-semibold"
              />
              <input
                type="text"
                placeholder="Area sq. ft."
                value={form.area_sqft}
                onChange={(e) => setForm({ ...form, area_sqft: e.target.value })}
                className="min-h-[46px] px-3 rounded-xl border border-slate-300 bg-white font-semibold"
              />
              <input
                type="text"
                placeholder="Property address"
                value={form.property_address}
                onChange={(e) => setForm({ ...form, property_address: e.target.value })}
                className="sm:col-span-3 min-h-[46px] px-3 rounded-xl border border-slate-300 bg-white font-medium"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-slate-700">
                Tenant Full Name <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Ramesh Shrestha"
                value={form.tenant_name}
                onChange={(e) => setForm({ ...form, tenant_name: e.target.value })}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 font-semibold outline-none focus:border-brand-600"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-slate-700">
                Tenant Phone (WhatsApp / Viber)
              </label>
              <input
                type="tel"
                placeholder="e.g. 9841234567"
                value={form.tenant_phone}
                onChange={(e) => setForm({ ...form, tenant_phone: e.target.value })}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 font-semibold outline-none focus:border-brand-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-slate-700">
                Name of the Business (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Shrestha Stationery"
                value={form.business_name || ''}
                onChange={(e) => setForm({ ...form, business_name: e.target.value })}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 font-medium outline-none focus:border-brand-600"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-slate-700">
                Tenant Notes (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Prefers Viber, ID filed"
                value={form.tenant_notes || ''}
                onChange={(e) => setForm({ ...form, tenant_notes: e.target.value })}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 font-medium outline-none focus:border-brand-600"
              />
            </div>
          </div>

          <DualDateInput
            label="Start Date"
            required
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
            required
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

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-slate-700">
                Monthly Rent (Rs.)
              </label>
              <input
                type="number"
                inputMode="decimal"
                placeholder="22000"
                value={form.monthly_rent}
                onChange={(e) => setForm({ ...form, monthly_rent: e.target.value })}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 font-bold tabular-nums outline-none focus:border-brand-600"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-slate-700">
                Security Deposit (Rs.)
              </label>
              <input
                type="number"
                inputMode="decimal"
                placeholder="44000"
                value={form.security_deposit}
                onChange={(e) => setForm({ ...form, security_deposit: e.target.value })}
                className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 font-bold tabular-nums outline-none focus:border-brand-600"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-slate-700">
              Additional Terms / Special Notes
            </label>
            <textarea
              rows={3}
              placeholder="e.g. Includes 1 motorbike parking. Annual 5% rent increment upon renewal."
              value={form.terms_notes}
              onChange={(e) => setForm({ ...form, terms_notes: e.target.value })}
              className="w-full p-3.5 rounded-xl border border-slate-300 font-medium outline-none focus:border-brand-600"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
