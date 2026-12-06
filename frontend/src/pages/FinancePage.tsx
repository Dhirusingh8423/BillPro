import { useCallback, useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  CheckCircle2,
  Download,
  FileText,
  Landmark,
  Lock,
  Plus,
  Printer,
  RotateCcw,
  Scale,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  CardSubtitle,
  CardTitle,
  DataTable,
  ErrorState,
  FilterPills,
  Input,
  Modal,
  Select,
  StatCard,
  StatCardSkeleton,
  toast,
  type ColumnDef,
} from '@/components/ui';
import { api, getApiErrorMessage } from '@/lib/api';
import { formatINR } from '@/lib/format';
import { useAuthStore } from '@/stores/authStore';

interface AccountRow {
  id: string;
  code: string;
  name: string;
  type: 'asset' | 'liability' | 'equity' | 'income' | 'expense';
  subType: string;
  isSystem: boolean;
  debitPaise: number;
  creditPaise: number;
  balancePaise: number;
}

interface JournalRow {
  id: string;
  entryNo: string;
  entryDate: string;
  sourceType: string;
  referenceNo: string;
  memo: string;
  totalDebitPaise: number;
  totalCreditPaise: number;
  status: 'posted' | 'reversed';
  reconciled: boolean;
  lines: Array<{
    accountCode: string;
    accountName: string;
    debitPaise: number;
    creditPaise: number;
  }>;
}

interface FinancialReportsData {
  disclaimer: string;
  periodLock: string | null;
  trialBalance: {
    rows: Array<{
      accountId: string;
      code: string;
      name: string;
      type: string;
      debitPaise: number;
      creditPaise: number;
      netPaise: number;
    }>;
    totalDebitPaise: number;
    totalCreditPaise: number;
    isBalanced: boolean;
  };
  profitAndLoss: {
    incomePaise: number;
    expensePaise: number;
    netProfitPaise: number;
    operationalSalesPaise: number;
  };
  balanceSheet: {
    assetsPaise: number;
    liabilitiesPaise: number;
    equityAndEarningsPaise: number;
  };
  cashFlow: {
    cashAndBankBalancePaise: number;
  };
  reconciliation: {
    operationalReceivablesPaise: number;
    operationalPayablesPaise: number;
    operationalInventoryValuationPaise: number;
    outputGstPaise: number;
    inputGstPaise: number;
  };
}

type FinanceTab = 'reports' | 'journals' | 'accounts' | 'reconcile' | 'period';

export function FinancePage({ defaultTab = 'reports' }: { defaultTab?: FinanceTab }) {
  const { activeBusinessId, activeBranchId } = useAuthStore();
  const [tab, setTab] = useState<FinanceTab>(defaultTab);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [accounts, setAccounts] = useState<AccountRow[]>([]);
  const [journals, setJournals] = useState<JournalRow[]>([]);
  const [reports, setReports] = useState<FinancialReportsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Quick Transaction Modal (Expense / Income / Receipt / Voucher)
  const [txOpen, setTxOpen] = useState(false);
  const [txForm, setTxForm] = useState({
    type: 'expense' as 'expense' | 'income' | 'receipt' | 'voucher',
    paymentAccountId: '',
    amountRupees: '',
    memo: '',
    referenceNo: '',
  });

  // Manual Journal Modal
  const [jeOpen, setJeOpen] = useState(false);
  const [jeForm, setJeForm] = useState({
    memo: '',
    debitAccountId: '',
    creditAccountId: '',
    amountRupees: '',
  });

  // Account Statement Modal
  const [stmtOpen, setStmtOpen] = useState(false);
  const [stmtData, setStmtData] = useState<{
    account: { code: string; name: string };
    rows: Array<{ entryNo: string; entryDate: string; memo: string; debitPaise: number; creditPaise: number }>;
  } | null>(null);

  // Period Lock
  const [lockDate, setLockDate] = useState('');
  const [lockReason, setLockReason] = useState('Monthly close');

  const loadFinance = useCallback(async () => {
    if (!activeBusinessId) return;
    setLoading(true);
    setError(null);
    try {
      const params: Record<string, string> = { branchId: activeBranchId };
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const [accRes, jeRes, repRes] = await Promise.all([
        api.get(`/businesses/${activeBusinessId}/finance/accounts`),
        api.get(`/businesses/${activeBusinessId}/finance/journals`, { params }),
        api.get(`/businesses/${activeBusinessId}/finance/reports`, { params }),
      ]);
      const accList = accRes.data.data.accounts as AccountRow[];
      setAccounts(accList);
      setJournals(jeRes.data.data.entries as JournalRow[]);
      setReports(repRes.data.data as FinancialReportsData);

      const cashOrBank = accList.find((a) => a.subType === 'cash' || a.subType === 'bank');
      setTxForm((prev) => ({
        ...prev,
        paymentAccountId: prev.paymentAccountId || cashOrBank?.id || accList[0]?.id || '',
      }));
      setJeForm((prev) => ({
        ...prev,
        debitAccountId: prev.debitAccountId || accList[0]?.id || '',
        creditAccountId: prev.creditAccountId || accList[1]?.id || accList[0]?.id || '',
      }));
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load finance & accounting data'));
    } finally {
      setLoading(false);
    }
  }, [activeBusinessId, activeBranchId, startDate, endDate]);

  useEffect(() => {
    void loadFinance();
  }, [loadFinance]);

  const handleQuickTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusinessId) return;
    try {
      await api.post(`/businesses/${activeBusinessId}/finance/transactions`, {
        type: txForm.type,
        branchId: activeBranchId !== 'all' ? activeBranchId : null,
        paymentAccountId: txForm.paymentAccountId,
        amountPaise: Math.round(Number(txForm.amountRupees || 0) * 100),
        memo: txForm.memo,
        referenceNo: txForm.referenceNo || undefined,
      });
      toast('Double-entry transaction posted', { variant: 'success' });
      setTxOpen(false);
      setTxForm((p) => ({ ...p, amountRupees: '', memo: '', referenceNo: '' }));
      await loadFinance();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const handlePostManualJe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusinessId) return;
    const amountPaise = Math.round(Number(jeForm.amountRupees || 0) * 100);
    try {
      await api.post(`/businesses/${activeBusinessId}/finance/journals`, {
        branchId: activeBranchId !== 'all' ? activeBranchId : null,
        memo: jeForm.memo,
        lines: [
          { accountId: jeForm.debitAccountId, debitPaise: amountPaise, creditPaise: 0 },
          { accountId: jeForm.creditAccountId, debitPaise: 0, creditPaise: amountPaise },
        ],
      });
      toast('Journal entry posted', { variant: 'success' });
      setJeOpen(false);
      setJeForm((p) => ({ ...p, memo: '', amountRupees: '' }));
      await loadFinance();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const handleReverse = async (entryId: string) => {
    if (!activeBusinessId) return;
    try {
      await api.post(`/businesses/${activeBusinessId}/finance/journals/${entryId}/reverse`, {
        reason: 'Controlled reversal from ledger',
      });
      toast('Reversal journal entry posted', { variant: 'info' });
      await loadFinance();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const handleToggleReconcile = async (entryId: string) => {
    if (!activeBusinessId) return;
    try {
      await api.post(`/businesses/${activeBusinessId}/finance/journals/${entryId}/reconcile`);
      await loadFinance();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const handleLockPeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBusinessId || !lockDate) return;
    try {
      await api.post(`/businesses/${activeBusinessId}/finance/period-lock`, {
        lockedThroughDate: lockDate,
        reason: lockReason,
      });
      toast('Financial period locked', { variant: 'success' });
      await loadFinance();
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const openAccountStatement = async (accId: string) => {
    if (!activeBusinessId) return;
    try {
      const res = await api.get(`/businesses/${activeBusinessId}/finance/accounts/${accId}/statement`);
      setStmtData(res.data.data);
      setStmtOpen(true);
    } catch (err) {
      toast(getApiErrorMessage(err), { variant: 'error' });
    }
  };

  const handleExportTrialBalance = () => {
    if (!reports) return;
    const rows = reports.trialBalance.rows.map((r) => ({
      Code: r.code,
      Account: r.name,
      Type: r.type,
      DebitINR: (r.debitPaise / 100).toFixed(2),
      CreditINR: (r.creditPaise / 100).toFixed(2),
      NetINR: (r.netPaise / 100).toFixed(2),
    }));
    const sheet = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, sheet, 'TrialBalance');
    XLSX.writeFile(wb, 'billpro-trial-balance.xlsx');
    toast('Exported Trial Balance to Excel', { variant: 'success' });
  };

  const journalColumns: ColumnDef<JournalRow>[] = [
    {
      key: 'no',
      header: 'Entry # / Date',
      render: (e) => (
        <div>
          <span className="font-mono text-xs font-bold text-bp-primary">{e.entryNo}</span>
          <p className="text-[11px] text-bp-text-secondary">
            {new Date(e.entryDate).toLocaleDateString('en-IN')} · {e.sourceType}
          </p>
        </div>
      ),
    },
    {
      key: 'memo',
      header: 'Memo & Lines',
      render: (e) => (
        <div>
          <p className="font-semibold text-bp-text text-xs">{e.memo}</p>
          <p className="text-[11px] text-bp-text-secondary">
            {e.lines.map((l) => `${l.accountCode} ${l.accountName}`).join(' / ')}
          </p>
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Dr / Cr',
      align: 'right',
      render: (e) => (
        <span className="font-display font-bold text-bp-text">{formatINR(e.totalDebitPaise)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      align: 'center',
      render: (e) => (
        <Badge variant={e.status === 'posted' ? 'success' : 'warning'}>{e.status}</Badge>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (e) =>
        e.status === 'posted' && e.sourceType !== 'reversal' ? (
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            onClick={() => void handleReverse(e.id)}
          >
            Reverse
          </Button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-bp-text">
            Finance &amp; Double-Entry Accounting
          </h1>
          <p className="text-sm text-bp-text-secondary">
            Chart of accounts, balanced journal entries, bank reconciliation, and management reports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            leftIcon={<Download className="h-4 w-4" />}
            onClick={handleExportTrialBalance}
          >
            Excel
          </Button>
          <Button
            variant="outline"
            leftIcon={<Printer className="h-4 w-4" />}
            onClick={() => window.print()}
          >
            PDF
          </Button>
          <Button variant="soft" leftIcon={<Scale className="h-4 w-4" />} onClick={() => setJeOpen(true)}>
            Journal Entry
          </Button>
          <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setTxOpen(true)}>
            Expense / Receipt
          </Button>
        </div>
      </div>

      {/* Disclaimer & Date Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-[16px] border border-bp-border bg-bp-surface p-3.5">
        <p className="text-xs font-medium text-bp-text-secondary">
          {reports?.disclaimer ?? 'Management Report — Unaudited Internal Financial Summary'}
        </p>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            type="date"
            aria-label="Start date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="h-8 rounded-lg border border-bp-border bg-bp-surface-subtle px-2.5 text-xs"
          />
          <span>to</span>
          <input
            type="date"
            aria-label="End date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="h-8 rounded-lg border border-bp-border bg-bp-surface-subtle px-2.5 text-xs"
          />
        </div>
      </div>

      {loading || !reports ? (
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title="Cash & Bank Balance"
            value={formatINR(reports.cashFlow.cashAndBankBalancePaise)}
            icon={<Landmark className="h-4 w-4" />}
            subtitle="From posted ledger entries"
          />
          <StatCard
            title="Net Profit (Unaudited)"
            value={formatINR(reports.profitAndLoss.netProfitPaise)}
            delta={reports.trialBalance.isBalanced ? 'Balanced' : 'Unbalanced'}
            deltaType={reports.trialBalance.isBalanced ? 'positive' : 'negative'}
            icon={<Scale className="h-4 w-4" />}
            subtitle={`Income ${formatINR(reports.profitAndLoss.incomePaise)}`}
          />
          <StatCard
            title="Open Receivables"
            value={formatINR(reports.reconciliation.operationalReceivablesPaise)}
            icon={<FileText className="h-4 w-4" />}
            subtitle="From finalized invoices"
          />
          <StatCard
            title="Inventory Valuation"
            value={formatINR(reports.reconciliation.operationalInventoryValuationPaise)}
            icon={<CheckCircle2 className="h-4 w-4" />}
            subtitle={`Payables ${formatINR(reports.reconciliation.operationalPayablesPaise)}`}
          />
        </div>
      )}

      <FilterPills
        value={tab}
        onChange={(v) => setTab(v as FinanceTab)}
        options={[
          { label: 'Financial Statements', value: 'reports' },
          { label: 'General Ledger', value: 'journals', count: journals.length },
          { label: 'Chart of Accounts', value: 'accounts', count: accounts.length },
          { label: 'Bank Reconciliation', value: 'reconcile' },
          { label: 'Period Controls', value: 'period' },
        ]}
      />

      {error ? (
        <ErrorState description={error} onRetry={() => void loadFinance()} />
      ) : tab === 'reports' && reports ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Profit &amp; Loss (Unaudited)</CardTitle>
                  <CardSubtitle>Management P&amp;L summary</CardSubtitle>
                </div>
              </CardHeader>
              <div className="space-y-2 text-xs tabular-nums">
                <div className="flex justify-between">
                  <span className="text-bp-text-secondary">Ledger Income</span>
                  <span className="font-semibold">{formatINR(reports.profitAndLoss.incomePaise)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-bp-text-secondary">Ledger Expenses</span>
                  <span className="font-semibold">{formatINR(reports.profitAndLoss.expensePaise)}</span>
                </div>
                <div className="flex justify-between border-t border-bp-border pt-2 font-display text-sm font-bold">
                  <span>Net Profit / Loss</span>
                  <span className="text-bp-primary">{formatINR(reports.profitAndLoss.netProfitPaise)}</span>
                </div>
              </div>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Balance Sheet (Unaudited)</CardTitle>
                  <CardSubtitle>Assets = Liabilities + Equity</CardSubtitle>
                </div>
              </CardHeader>
              <div className="space-y-2 text-xs tabular-nums">
                <div className="flex justify-between">
                  <span className="text-bp-text-secondary">Total Assets</span>
                  <span className="font-semibold">{formatINR(reports.balanceSheet.assetsPaise)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-bp-text-secondary">Total Liabilities</span>
                  <span className="font-semibold">{formatINR(reports.balanceSheet.liabilitiesPaise)}</span>
                </div>
                <div className="flex justify-between border-t border-bp-border pt-2 font-display text-sm font-bold">
                  <span>Equity + Earnings</span>
                  <span>{formatINR(reports.balanceSheet.equityAndEarningsPaise)}</span>
                </div>
              </div>
            </Card>

            <Card>
              <CardHeader>
                <div>
                  <CardTitle>Operational Reconciliation</CardTitle>
                  <CardSubtitle>Invoices, Purchases &amp; Stock</CardSubtitle>
                </div>
              </CardHeader>
              <div className="space-y-2 text-xs tabular-nums">
                <div className="flex justify-between">
                  <span className="text-bp-text-secondary">Billed Sales (Invoices)</span>
                  <span className="font-semibold">{formatINR(reports.profitAndLoss.operationalSalesPaise)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-bp-text-secondary">Output GST</span>
                  <span className="font-semibold">{formatINR(reports.reconciliation.outputGstPaise)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-bp-text-secondary">Input GST Credit</span>
                  <span className="font-semibold">{formatINR(reports.reconciliation.inputGstPaise)}</span>
                </div>
              </div>
            </Card>
          </div>

          <DataTable
            data={reports.trialBalance.rows}
            keyExtractor={(r) => r.accountId}
            columns={[
              { key: 'code', header: 'Code', render: (r) => <span className="font-mono text-xs">{r.code}</span> },
              { key: 'name', header: 'Account', render: (r) => <span className="font-semibold">{r.name}</span> },
              { key: 'type', header: 'Type', render: (r) => <Badge variant="default">{r.type}</Badge> },
              { key: 'dr', header: 'Debit', align: 'right', render: (r) => formatINR(r.debitPaise) },
              { key: 'cr', header: 'Credit', align: 'right', render: (r) => formatINR(r.creditPaise) },
              { key: 'net', header: 'Net Balance', align: 'right', render: (r) => <span className="font-bold">{formatINR(r.netPaise)}</span> },
            ]}
          />
        </div>
      ) : tab === 'journals' ? (
        <DataTable
          data={journals}
          columns={journalColumns}
          keyExtractor={(e) => e.id}
          emptyTitle="No journal entries yet"
          emptyDescription="Post an expense, receipt, or manual journal entry."
        />
      ) : tab === 'accounts' ? (
        <DataTable
          data={accounts}
          keyExtractor={(a) => a.id}
          onRowClick={(a) => void openAccountStatement(a.id)}
          columns={[
            { key: 'code', header: 'Code', render: (a) => <span className="font-mono text-xs font-bold">{a.code}</span> },
            { key: 'name', header: 'Account Name', render: (a) => <span className="font-semibold">{a.name}</span> },
            { key: 'type', header: 'Class', render: (a) => <Badge variant="primary">{a.type}</Badge> },
            { key: 'bal', header: 'Balance', align: 'right', render: (a) => <span className="font-display font-bold">{formatINR(a.balancePaise)}</span> },
          ]}
        />
      ) : tab === 'reconcile' ? (
        <DataTable
          data={journals.filter((j) => j.status === 'posted')}
          keyExtractor={(j) => j.id}
          columns={[
            { key: 'no', header: 'Entry #', render: (j) => <span className="font-mono text-xs font-bold">{j.entryNo}</span> },
            { key: 'memo', header: 'Memo', render: (j) => <span className="text-xs">{j.memo}</span> },
            { key: 'amt', header: 'Amount', align: 'right', render: (j) => formatINR(j.totalDebitPaise) },
            {
              key: 'rec',
              header: 'Reconciliation',
              align: 'right',
              render: (j) => (
                <Button
                  size="sm"
                  variant={j.reconciled ? 'soft' : 'outline'}
                  onClick={() => void handleToggleReconcile(j.id)}
                >
                  {j.reconciled ? 'Reconciled' : 'Mark Cleared'}
                </Button>
              ),
            },
          ]}
        />
      ) : (
        <Card className="max-w-lg space-y-4">
          <CardHeader>
            <div>
              <CardTitle>Financial Period Lock</CardTitle>
              <CardSubtitle>
                {reports?.periodLock
                  ? `Currently locked through ${new Date(reports.periodLock).toLocaleDateString('en-IN')}`
                  : 'No period lock active'}
              </CardSubtitle>
            </div>
            <Lock className="h-4 w-4 text-bp-primary" />
          </CardHeader>
          <form onSubmit={handleLockPeriod} className="space-y-4">
            <Input
              label="Lock Entries Through Date"
              type="date"
              required
              value={lockDate}
              onChange={(e) => setLockDate(e.target.value)}
            />
            <Input
              label="Reason"
              value={lockReason}
              onChange={(e) => setLockReason(e.target.value)}
            />
            <Button type="submit">Apply Period Lock</Button>
          </form>
        </Card>
      )}

      {/* Quick Expense / Income / Receipt / Voucher Modal */}
      <Modal
        open={txOpen}
        onClose={() => setTxOpen(false)}
        title="Record Finance Transaction"
        description="Posts a balanced double-entry journal automatically."
        footer={
          <>
            <Button variant="ghost" onClick={() => setTxOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="quick-tx-form">
              Post Transaction
            </Button>
          </>
        }
      >
        <form id="quick-tx-form" onSubmit={handleQuickTx} className="space-y-4">
          <Select
            label="Transaction Type"
            value={txForm.type}
            onChange={(e) => setTxForm({ ...txForm, type: e.target.value as typeof txForm.type })}
            options={[
              { label: 'Operating Expense', value: 'expense' },
              { label: 'Other Business Income', value: 'income' },
              { label: 'Customer Payment Receipt', value: 'receipt' },
              { label: 'Supplier Payment Voucher', value: 'voucher' },
            ]}
          />
          <Select
            label="Cash / Bank Account"
            value={txForm.paymentAccountId}
            onChange={(e) => setTxForm({ ...txForm, paymentAccountId: e.target.value })}
            options={accounts
              .filter((a) => a.subType === 'cash' || a.subType === 'bank')
              .map((a) => ({ label: `${a.code} — ${a.name}`, value: a.id }))}
          />
          <Input
            label="Amount (₹)"
            type="number"
            step="0.01"
            required
            value={txForm.amountRupees}
            onChange={(e) => setTxForm({ ...txForm, amountRupees: e.target.value })}
          />
          <Input
            label="Memo / Description"
            required
            placeholder="e.g. Office electricity bill"
            value={txForm.memo}
            onChange={(e) => setTxForm({ ...txForm, memo: e.target.value })}
          />
          <Input
            label="Reference # (Optional)"
            value={txForm.referenceNo}
            onChange={(e) => setTxForm({ ...txForm, referenceNo: e.target.value })}
          />
        </form>
      </Modal>

      {/* Manual Journal Entry Modal */}
      <Modal
        open={jeOpen}
        onClose={() => setJeOpen(false)}
        title="Post Balanced Journal Entry"
        footer={
          <>
            <Button variant="ghost" onClick={() => setJeOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="manual-je-form">
              Post Journal
            </Button>
          </>
        }
      >
        <form id="manual-je-form" onSubmit={handlePostManualJe} className="space-y-4">
          <Input
            label="Memo"
            required
            value={jeForm.memo}
            onChange={(e) => setJeForm({ ...jeForm, memo: e.target.value })}
          />
          <Select
            label="Debit Account"
            value={jeForm.debitAccountId}
            onChange={(e) => setJeForm({ ...jeForm, debitAccountId: e.target.value })}
            options={accounts.map((a) => ({ label: `${a.code} — ${a.name}`, value: a.id }))}
          />
          <Select
            label="Credit Account"
            value={jeForm.creditAccountId}
            onChange={(e) => setJeForm({ ...jeForm, creditAccountId: e.target.value })}
            options={accounts.map((a) => ({ label: `${a.code} — ${a.name}`, value: a.id }))}
          />
          <Input
            label="Amount (₹)"
            type="number"
            step="0.01"
            required
            value={jeForm.amountRupees}
            onChange={(e) => setJeForm({ ...jeForm, amountRupees: e.target.value })}
          />
        </form>
      </Modal>

      {/* Account Statement Modal */}
      <Modal
        open={stmtOpen}
        onClose={() => setStmtOpen(false)}
        title={stmtData ? `Account Statement — ${stmtData.account.code} ${stmtData.account.name}` : 'Account Statement'}
        size="lg"
      >
        {stmtData && (
          <div className="divide-y divide-bp-border max-h-80 overflow-y-auto text-xs tabular-nums">
            {stmtData.rows.length === 0 ? (
              <p className="py-6 text-center text-bp-text-secondary">No posted entries for this account.</p>
            ) : (
              stmtData.rows.map((r, i) => (
                <div key={i} className="py-2.5 flex justify-between gap-3">
                  <div>
                    <p className="font-mono font-bold text-bp-primary">{r.entryNo}</p>
                    <p className="text-bp-text-secondary">
                      {new Date(r.entryDate).toLocaleDateString('en-IN')} · {r.memo}
                    </p>
                  </div>
                  <div className="text-right font-semibold">
                    {r.debitPaise > 0 ? `Dr ${formatINR(r.debitPaise)}` : `Cr ${formatINR(r.creditPaise)}`}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
