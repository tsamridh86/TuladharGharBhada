import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  Home,
  ReceiptText,
  Building2,
  FileSignature,
  Settings,
  RefreshCw,
  Database,
  Sparkles,
  WifiOff,
  Sheet,
} from 'lucide-react';

import {
  getStoredSession,
  requestAccessToken,
  revokeToken,
  fetchAllData,
  setupSheetTabs,
  appendRow,
  updateRowById,
  saveSettingsObject,
  getSheetId,
  SheetsApiError,
  TAB_NAMES,
} from './services/googleSheets';
import { getCurrentBsMonthKey } from './utils/nepaliDate';
import {
  settingsRowsToObject,
  getActiveContract,
} from './utils/ledger';
import { buildDemoDataset } from './utils/demoData';

import SignInScreen from './components/SignInScreen';
import ReconnectModal from './components/ReconnectModal';
import AccessDeniedBanner from './components/AccessDeniedBanner';
import Toast from './components/Toast';
import BillGeneratorModal from './components/BillGeneratorModal';
import RecordPaymentModal from './components/RecordPaymentModal';
import BillDetailModal from './components/BillDetailModal';
import FinishContractModal from './components/FinishContractModal';

import DashboardView from './views/DashboardView';
import BillsView from './views/BillsView';
import PropertiesView from './views/PropertiesView';
import ContractsView from './views/ContractsView';
import SettingsView from './views/SettingsView';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Home', icon: Home },
  { id: 'bills', label: 'Bills', icon: ReceiptText },
  { id: 'properties', label: 'Properties', icon: Building2 },
  { id: 'contracts', label: 'Contracts', icon: FileSignature },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [isDemo, setIsDemo] = useState(false);
  const [session, setSession] = useState(() => getStoredSession());
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const [activeTab, setActiveTab] = useState('dashboard');
  const [selectedMonthBs, setSelectedMonthBs] = useState(() => getCurrentBsMonthKey());

  // Sheet data state
  const [loadingData, setLoadingData] = useState(false);
  const [sheetTitle, setSheetTitle] = useState('');
  const [needsSetup, setNeedsSetup] = useState(false);
  const [missingTabs, setMissingTabs] = useState([]);
  const [apiErrorStatus, setApiErrorStatus] = useState(null); // 403 | 404 | 'NO_SHEET_ID' | 'NETWORK' | null
  const [apiErrorMessage, setApiErrorMessage] = useState('');

  const [properties, setProperties] = useState([]);
  const [contracts, setContracts] = useState([]);
  const [bills, setBills] = useState([]);
  const [payments, setPayments] = useState([]);
  const [settingsRows, setSettingsRows] = useState([]);

  // Modals (kept mounted on 401 so parents never lose form entries!)
  const [billModalState, setBillModalState] = useState({
    open: false,
    propertyId: '',
    monthBs: '',
  });
  const [paymentModalState, setPaymentModalState] = useState({
    open: false,
    propertyId: '',
    billId: '',
  });
  const [detailBillId, setDetailBillId] = useState(null);
  const [finishContractState, setFinishContractState] = useState({
    open: false,
    contract: null,
    property: null,
    balance: 0,
  });
  const [billsPropertyFilter, setBillsPropertyFilter] = useState('');

  // Reconnect modal for 401 errors
  const [reconnectOpen, setReconnectOpen] = useState(false);
  const pendingActionRef = useRef(null);

  // Toast
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((message, type = 'info') => {
    setToast({ message, type });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 4000);
  }, []);

  const settings = useMemo(() => settingsRowsToObject(settingsRows), [settingsRows]);

  const applyDataset = useCallback((data) => {
    setSheetTitle(data.title || '');
    setNeedsSetup(Boolean(data.needsSetup));
    setMissingTabs(data.missingTabs || []);
    setProperties(data.properties || []);
    setContracts(data.contracts || []);
    setBills(data.bills || []);
    setPayments(data.payments || []);
    setSettingsRows(data.settingsRows || []);
  }, []);

  /**
   * Central error handler for every Google Sheets call.
   * Preserves form state on 401 and pops up one-tap reconnect!
   */
  const handleSheetsError = useCallback(
    (err, retryFn = null) => {
      if (err instanceof SheetsApiError) {
        if (err.status === 401) {
          pendingActionRef.current = retryFn;
          setReconnectOpen(true);
          return;
        }
        if (err.status === 403) {
          setApiErrorStatus(403);
          setApiErrorMessage(err.message);
          showToast(err.message, 'error');
          return;
        }
        if (err.status === 'NO_SHEET_ID' || err.status === 404) {
          setApiErrorStatus(err.status);
          setApiErrorMessage(err.message);
          showToast(err.message, 'error');
          return;
        }
        if (err.status === 'NETWORK') {
          setApiErrorStatus('NETWORK');
          setApiErrorMessage(err.message);
          showToast(err.message, 'error');
          return;
        }
      }
      showToast(err?.message || 'Something went wrong. Please try again.', 'error');
    },
    [showToast]
  );

  const loadSheetData = useCallback(
    async (overrideSheetId = null) => {
      if (isDemo) return;
      const sid = overrideSheetId ?? getSheetId();
      if (!sid) {
        setApiErrorStatus('NO_SHEET_ID');
        setApiErrorMessage('Please enter your Google Sheet ID in Settings to get started.');
        setActiveTab('settings');
        return;
      }

      setLoadingData(true);
      setApiErrorStatus(null);
      setApiErrorMessage('');
      try {
        const data = await fetchAllData(sid);
        applyDataset(data);
        if (data.needsSetup) {
          showToast('New sheet detected — tap "Setup Sheet Tabs" to initialize headers.', 'info');
        }
      } catch (err) {
        handleSheetsError(err, () => loadSheetData(overrideSheetId));
      } finally {
        setLoadingData(false);
      }
    },
    [isDemo, applyDataset, handleSheetsError, showToast]
  );

  // Restore active tab session if user already signed in during this browser tab
  useEffect(() => {
    const existing = getStoredSession();
    setSession(existing);
    setAuthReady(true);
    if (existing.accessToken) {
      loadSheetData();
    }
  }, []);

  const handleSignIn = async () => {
    setAuthLoading(true);
    setAuthError('');
    try {
      const nextSession = await requestAccessToken({ prompt: 'consent' });
      setIsDemo(false);
      setSession(nextSession);
      setReconnectOpen(false);
      await loadSheetData();
      showToast('Signed in to Google Sheets!', 'success');
    } catch (err) {
      setAuthError(err?.message || 'Google Sign-In failed.');
      throw err;
    } finally {
      setAuthLoading(false);
    }
  };

  const handleReconnect = async () => {
    const nextSession = await requestAccessToken({
      prompt: '',
      loginHint: session?.user?.email || '',
    });
    setSession(nextSession);
    setReconnectOpen(false);
    showToast('Reconnected! Continuing your action...', 'success');
    const retry = pendingActionRef.current;
    pendingActionRef.current = null;
    if (retry) {
      await retry();
    } else {
      await loadSheetData();
    }
  };

  const handleSignOut = async () => {
    await revokeToken(session?.accessToken);
    setSession({ accessToken: null, expiresAt: 0, user: null });
    setIsDemo(false);
    setProperties([]);
    setContracts([]);
    setBills([]);
    setPayments([]);
    setSettingsRows([]);
    setSheetTitle('');
    setApiErrorStatus(null);
    setReconnectOpen(false);
    setActiveTab('dashboard');
    showToast('Signed out safely.', 'info');
  };

  const handleEnterDemo = () => {
    const demo = buildDemoDataset();
    setIsDemo(true);
    setApiErrorStatus(null);
    applyDataset(demo);
    setActiveTab('dashboard');
    showToast('Exploring Sample Data (Demo Mode).', 'info');
  };

  const handleExitDemo = () => {
    setIsDemo(false);
    setProperties([]);
    setContracts([]);
    setBills([]);
    setPayments([]);
    setSettingsRows([]);
    setSheetTitle('');
    setActiveTab('dashboard');
  };

  // Wrapper for write actions (handles Demo Mode locally & Sheets Mode with 401 reconnect)
  const runWrite = useCallback(
    async (sheetsFn, demoFn, successMsg) => {
      if (isDemo) {
        const res = demoFn();
        if (successMsg) showToast(successMsg, 'success');
        return res;
      }
      try {
        const res = await sheetsFn();
        if (successMsg) showToast(successMsg, 'success');
        return res;
      } catch (err) {
        handleSheetsError(err, null);
        throw err;
      }
    },
    [isDemo, showToast, handleSheetsError]
  );

  const handleSetupTabs = async () => {
    try {
      setLoadingData(true);
      const res = await setupSheetTabs();
      showToast(`All ${TAB_NAMES.length} Google Sheet tabs are ready!`, 'success');
      await loadSheetData();
      return res;
    } catch (err) {
      handleSheetsError(err, () => handleSetupTabs());
      throw err;
    } finally {
      setLoadingData(false);
    }
  };

  // CRUD handlers
  const handleSaveProperty = (newProp) =>
    runWrite(
      async () => {
        await appendRow('Properties', newProp);
        setProperties((prev) => [...prev, newProp]);
        return newProp;
      },
      () => {
        setProperties((prev) => [...prev, newProp]);
        return newProp;
      },
      `Added "${newProp.name}"`
    );

  const handleUpdateProperty = (updated) =>
    runWrite(
      async () => {
        await updateRowById('Properties', 'property_id', updated.property_id, updated);
        setProperties((prev) =>
          prev.map((p) => (p.property_id === updated.property_id ? updated : p))
        );
        return updated;
      },
      () => {
        setProperties((prev) =>
          prev.map((p) => (p.property_id === updated.property_id ? updated : p))
        );
        return updated;
      },
      updated.status === 'Archived'
        ? `Archived "${updated.name}"`
        : `Updated "${updated.name}"`
    );

  const handleSaveContract = (newContract) =>
    runWrite(
      async () => {
        await appendRow('Contracts', newContract);
        setContracts((prev) => [...prev, newContract]);
        return newContract;
      },
      () => {
        setContracts((prev) => [...prev, newContract]);
        return newContract;
      },
      `Saved contract for ${newContract.tenant_name}`
    );

  const handleUpdateContract = (updated) =>
    runWrite(
      async () => {
        await updateRowById('Contracts', 'contract_id', updated.contract_id, updated);
        setContracts((prev) =>
          prev.map((c) => (c.contract_id === updated.contract_id ? updated : c))
        );
        return updated;
      },
      () => {
        setContracts((prev) =>
          prev.map((c) => (c.contract_id === updated.contract_id ? updated : c))
        );
        return updated;
      },
      updated.status === 'Ended'
        ? `Moved "${updated.tenant_name}" to Archived Tenants.`
        : `Updated contract for ${updated.tenant_name}`
    );

  const handleSaveBill = (newBill) =>
    runWrite(
      async () => {
        await appendRow('Bills', newBill);
        setBills((prev) => [...prev, newBill]);
        return newBill;
      },
      () => {
        setBills((prev) => [...prev, newBill]);
        return newBill;
      },
      'Bill saved! Ready to share.'
    );

  const handleSavePayment = (newPayment) =>
    runWrite(
      async () => {
        await appendRow('Payments', newPayment);
        setPayments((prev) => [...prev, newPayment]);
        return newPayment;
      },
      () => {
        setPayments((prev) => [...prev, newPayment]);
        return newPayment;
      },
      'Payment recorded!'
    );

  const handleVoidPayment = (payment) => {
    const voidedObj = { ...payment, voided: 'TRUE' };
    return runWrite(
      async () => {
        await updateRowById('Payments', 'payment_id', payment.payment_id, voidedObj);
        setPayments((prev) =>
          prev.map((p) => (p.payment_id === payment.payment_id ? voidedObj : p))
        );
        return voidedObj;
      },
      () => {
        setPayments((prev) =>
          prev.map((p) => (p.payment_id === payment.payment_id ? voidedObj : p))
        );
        return voidedObj;
      },
      'Payment marked as voided.'
    );
  };

  const handleSaveSettings = (obj) =>
    runWrite(
      async () => {
        await saveSettingsObject(obj);
        setSettingsRows(Object.entries(obj).map(([key, value]) => ({ key, value })));
        return obj;
      },
      () => {
        setSettingsRows(Object.entries(obj).map(([key, value]) => ({ key, value })));
        return obj;
      },
      'Settings saved!'
    );

  const handleCopyEmail = (email) => {
    try {
      navigator.clipboard.writeText(email);
      showToast('Gmail copied to clipboard!', 'success');
    } catch {
      showToast(`Email: ${email}`, 'info');
    }
  };

  const activeDetailBill = useMemo(
    () => (detailBillId ? bills.find((b) => b.bill_id === detailBillId) || null : null),
    [bills, detailBillId]
  );

  const activeDetailContract = useMemo(
    () =>
      activeDetailBill
        ? contracts.find((c) => c.contract_id === activeDetailBill.contract_id) ||
          getActiveContract(contracts, activeDetailBill.property_id)
        : null,
    [activeDetailBill, contracts]
  );

  const isAuthenticated = Boolean(session?.accessToken) || isDemo;

  if (!authReady) return null;

  if (!isAuthenticated) {
    return (
      <>
        <Toast toast={toast} onDismiss={() => setToast(null)} />
        <SignInScreen
          onSignIn={handleSignIn}
          onEnterDemo={handleEnterDemo}
          authError={authError}
          loading={authLoading}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      <Toast toast={toast} onDismiss={() => setToast(null)} />

      {/* Non-destructive 401 Reconnect Modal */}
      <ReconnectModal
        open={reconnectOpen}
        userEmail={session?.user?.email}
        onReconnect={handleReconnect}
        onDismiss={() => setReconnectOpen(false)}
      />

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen p-4 justify-between">
        <div className="space-y-6">
          <div className="flex items-center gap-3 px-2 pt-1">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-brand-600 to-brand-800 text-white flex items-center justify-center shadow-md shadow-brand-700/20">
              <Building2 className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <p className="font-extrabold text-lg text-slate-900 leading-tight">
                GharBhada
              </p>
              <p className="text-xs font-medium text-slate-500 truncate">
                {isDemo ? 'Demo Mode' : sheetTitle || 'Rent Manager'}
              </p>
            </div>
          </div>

          <nav className="space-y-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full min-h-[50px] px-4 rounded-2xl font-bold text-sm flex items-center gap-3 transition ${
                    active
                      ? 'bg-brand-700 text-white shadow-md shadow-brand-700/20'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 border-t border-slate-100 pt-3">
          {!isDemo && (
            <button
              type="button"
              onClick={() => loadSheetData()}
              disabled={loadingData}
              className="w-full min-h-[44px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs flex items-center justify-center gap-2 transition"
            >
              <RefreshCw className={`w-4 h-4 ${loadingData ? 'animate-spin' : ''}`} />
              {loadingData ? 'Syncing...' : 'Sync Sheet'}
            </button>
          )}
          {session?.user?.email && !isDemo && (
            <p className="text-xs text-slate-400 truncate text-center px-1">
              {session.user.email}
            </p>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Mobile/Top Header */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="lg:hidden w-9 h-9 rounded-xl bg-brand-700 text-white flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="lg:hidden font-extrabold text-base text-slate-900 leading-tight truncate">
                GharBhada
              </h1>
              <p className="text-xs font-semibold text-slate-500 truncate">
                {isDemo
                  ? 'Demo Mode — Sample Data'
                  : sheetTitle
                  ? sheetTitle
                  : 'Google Sheets Rent Manager'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isDemo && (
              <button
                type="button"
                onClick={handleExitDemo}
                className="min-h-[38px] px-3 rounded-full bg-amber-100 text-amber-900 font-bold text-xs flex items-center gap-1.5 hover:bg-amber-200 transition"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Sign In Real Sheet
              </button>
            )}
            {!isDemo && (
              <button
                type="button"
                onClick={() => loadSheetData()}
                disabled={loadingData}
                aria-label="Refresh data"
                className="min-h-[42px] min-w-[42px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition"
              >
                <RefreshCw className={`w-4 h-4 ${loadingData ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            )}
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-5 pb-28 lg:pb-10 space-y-5">
          {/* 403 Permission Error Banner */}
          {apiErrorStatus === 403 && !isDemo && (
            <AccessDeniedBanner
              userEmail={session?.user?.email}
              onRetry={() => loadSheetData()}
              onSignOut={handleSignOut}
              onCopyEmail={handleCopyEmail}
              onOpenSettings={() => setActiveTab('settings')}
            />
          )}

          {/* Missing Sheet ID or 404 */}
          {(apiErrorStatus === 'NO_SHEET_ID' || apiErrorStatus === 404) &&
            activeTab !== 'settings' &&
            !isDemo && (
              <div className="bg-amber-50 border-2 border-amber-300 rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <Sheet className="w-6 h-6 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-extrabold text-amber-950">
                      {apiErrorStatus === 404
                        ? 'Google Sheet Not Found'
                        : 'Connect Your Google Sheet'}
                    </p>
                    <p className="text-sm text-amber-900">{apiErrorMessage}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  className="min-h-[48px] px-5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white font-bold text-sm shrink-0 transition"
                >
                  Open Settings
                </button>
              </div>
            )}

          {/* Network Error Banner */}
          {apiErrorStatus === 'NETWORK' && !isDemo && (
            <div className="bg-slate-100 border border-slate-300 rounded-2xl p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-sm font-semibold text-slate-800">
                <WifiOff className="w-5 h-5 text-slate-600" />
                {apiErrorMessage || 'Network offline. Check your connection.'}
              </div>
              <button
                type="button"
                onClick={() => loadSheetData()}
                className="min-h-[40px] px-3.5 rounded-xl bg-slate-900 text-white text-xs font-bold"
              >
                Retry
              </button>
            </div>
          )}

          {/* Fresh Sheet Auto-Setup Banner */}
          {needsSetup && !isDemo && apiErrorStatus !== 403 && (
            <div className="bg-emerald-50 border-2 border-emerald-300 rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Database className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-extrabold text-emerald-950">
                    First-time setup: initialize your sheet tabs
                  </p>
                  <p className="text-sm text-emerald-900">
                    Missing tabs or headers:{' '}
                    <strong>{missingTabs.join(', ')}</strong>. Tap once to create them automatically.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={loadingData}
                onClick={handleSetupTabs}
                className="min-h-[48px] px-5 rounded-xl bg-brand-700 hover:bg-brand-800 text-white font-bold text-sm shrink-0 transition disabled:opacity-60"
              >
                {loadingData ? 'Setting up...' : 'Setup Sheet Tabs'}
              </button>
            </div>
          )}

          {/* Active View */}
          {activeTab === 'dashboard' && (
            <DashboardView
              selectedMonthBs={selectedMonthBs}
              onChangeMonth={setSelectedMonthBs}
              properties={properties}
              contracts={contracts}
              bills={bills}
              payments={payments}
              settings={settings}
              onRecordPayment={(propertyId, billId) =>
                setPaymentModalState({ open: true, propertyId, billId })
              }
              onGenerateBill={(propertyId, monthBs) =>
                setBillModalState({ open: true, propertyId, monthBs })
              }
              onViewBill={(bill) => setDetailBillId(bill.bill_id)}
              onNavigate={setActiveTab}
              onToast={showToast}
            />
          )}

          {activeTab === 'bills' && (
            <BillsView
              properties={properties}
              contracts={contracts}
              bills={bills}
              payments={payments}
              selectedMonthBs={selectedMonthBs}
              initialPropertyFilter={billsPropertyFilter}
              onClearPropertyFilter={() => setBillsPropertyFilter('')}
              onGenerateBill={(propertyId, monthBs) =>
                setBillModalState({ open: true, propertyId, monthBs })
              }
              onRecordPayment={(propertyId, billId) =>
                setPaymentModalState({ open: true, propertyId, billId })
              }
              onViewBill={(bill) => setDetailBillId(bill.bill_id)}
            />
          )}

          {activeTab === 'properties' && (
            <PropertiesView
              properties={properties}
              contracts={contracts}
              bills={bills}
              payments={payments}
              settings={settings}
              onSaveProperty={handleSaveProperty}
              onUpdateProperty={handleUpdateProperty}
              onSaveContract={handleSaveContract}
              onUpdateContract={handleUpdateContract}
              onFinishContractRequest={(contract, property, balance) =>
                setFinishContractState({
                  open: true,
                  contract,
                  property,
                  balance,
                })
              }
              onViewPropertyBills={(propertyId) => {
                setBillsPropertyFilter(propertyId);
                setActiveTab('bills');
              }}
              onToast={showToast}
            />
          )}

          {activeTab === 'contracts' && (
            <ContractsView
              properties={properties}
              contracts={contracts}
              bills={bills}
              payments={payments}
              settings={settings}
              onSaveContract={handleSaveContract}
              onUpdateContract={handleUpdateContract}
              onFinishContractRequest={(contract, property, balance) =>
                setFinishContractState({
                  open: true,
                  contract,
                  property,
                  balance,
                })
              }
              onToast={showToast}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              user={session?.user}
              isDemo={isDemo}
              sheetTitle={sheetTitle}
              missingTabs={missingTabs}
              settings={settings}
              onSetupTabs={handleSetupTabs}
              onSaveSettings={handleSaveSettings}
              onSheetIdChanged={(newId) => loadSheetData(newId)}
              onReconnect={handleReconnect}
              onSignOut={handleSignOut}
              onExitDemo={handleExitDemo}
              onToast={showToast}
            />
          )}
        </main>
      </div>

      {/* Bottom Mobile Navigation Bar (Large 56px+ thumb targets) */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-slate-200 px-1 pt-1 pb-safe shadow-[0_-4px_20px_rgba(15,23,42,0.06)]"
        aria-label="Main navigation"
      >
        <div className="grid grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`min-h-[58px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition ${
                  active ? 'text-brand-800' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <div
                  className={`px-3 py-1 rounded-full transition ${
                    active ? 'bg-brand-100 text-brand-800' : ''
                  }`}
                >
                  <Icon className="w-5 h-5" strokeWidth={active ? 2.5 : 2} />
                </div>
                <span className={`text-[11px] leading-none ${active ? 'font-extrabold' : 'font-semibold'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals */}
      <BillGeneratorModal
        open={billModalState.open}
        onClose={() => setBillModalState((s) => ({ ...s, open: false }))}
        initialPropertyId={billModalState.propertyId}
        initialMonthBs={billModalState.monthBs}
        properties={properties}
        contracts={contracts}
        bills={bills}
        payments={payments}
        settings={settings}
        onSaveBill={handleSaveBill}
        onToast={showToast}
      />

      <RecordPaymentModal
        open={paymentModalState.open}
        onClose={() => setPaymentModalState((s) => ({ ...s, open: false }))}
        initialPropertyId={paymentModalState.propertyId}
        initialBillId={paymentModalState.billId}
        properties={properties}
        contracts={contracts}
        bills={bills}
        payments={payments}
        onSavePayment={handleSavePayment}
        onToast={showToast}
      />

      <BillDetailModal
        open={!!activeDetailBill}
        onClose={() => setDetailBillId(null)}
        bill={activeDetailBill}
        property={
          activeDetailBill
            ? properties.find((p) => p.property_id === activeDetailBill.property_id)
            : null
        }
        contract={activeDetailContract}
        payments={payments}
        settings={settings}
        onAddPayment={(bill) => {
          setPaymentModalState({
            open: true,
            propertyId: bill.property_id,
            billId: bill.bill_id,
          });
        }}
        onVoidPayment={handleVoidPayment}
        onToast={showToast}
      />

      <FinishContractModal
        open={finishContractState.open}
        onClose={() =>
          setFinishContractState({
            open: false,
            contract: null,
            property: null,
            balance: 0,
          })
        }
        contract={finishContractState.contract}
        property={finishContractState.property}
        balance={finishContractState.balance}
        onConfirm={handleUpdateContract}
      />
    </div>
  );
}
