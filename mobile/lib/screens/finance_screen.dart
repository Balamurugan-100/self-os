import 'package:flutter/material.dart';
import '../api/api_client.dart';
import '../theme.dart';

const _recurringCategories = ['Rent', 'MF / SIP', 'Loan / EMI', 'Subscription', 'Utilities', 'Other'];
const _txCategories = [
  'Food & Tea',
  'Food & Dining',
  'Groceries',
  'Travel',
  'Bills & Utilities',
  'Rent',
  'Shopping',
  'Health',
  'MF / SIP',
  'Loan / EMI',
  'Salary',
  'Other',
];

class FinanceScreen extends StatefulWidget {
  final ApiClient api;
  final VoidCallback onUnauthorized;

  const FinanceScreen({super.key, required this.api, required this.onUnauthorized});

  @override
  State<FinanceScreen> createState() => _FinanceScreenState();
}

class _FinanceScreenState extends State<FinanceScreen> {
  String _tab = 'overview';
  bool _hideSensitive = true;
  bool _loading = true;
  String? _error;

  List<Map<String, dynamic>> _accounts = [];
  List<Map<String, dynamic>> _cash = [];
  List<Map<String, dynamic>> _cards = [];
  List<Map<String, dynamic>> _recurring = [];
  List<Map<String, dynamic>> _transactions = [];
  List<Map<String, dynamic>> _presets = [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = _accounts.isEmpty && _transactions.isEmpty && _recurring.isEmpty && _cash.isEmpty && _cards.isEmpty;
      _error = null;
    });
    try {
      final res = Map<String, dynamic>.from((await widget.api.get('/api/finance')) as Map);
      List<Map<String, dynamic>> castList(String k) =>
          ((res[k] as List?) ?? []).map((e) => Map<String, dynamic>.from(e as Map)).toList();
      if (mounted) {
        setState(() {
          _accounts = castList('accounts');
          _cash = castList('cash');
          _cards = castList('cards');
          _recurring = castList('recurring');
          _transactions = castList('transactions');
          _presets = castList('presets');
        });
      }
    } on UnauthorizedException {
      widget.onUnauthorized();
    } catch (e) {
      if (mounted) setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  double _sum(List<Map<String, dynamic>> list, String field) =>
      list.fold<double>(0, (s, item) => s + ((item[field] as num?)?.toDouble() ?? 0));

  List<String> get _allSources => [
        ..._accounts.map((a) => '${a['name']}'),
        ..._cash.map((c) => '${c['name']}'),
        ..._cards.map((c) => '${c['name']}'),
      ];

  Future<void> _deleteItem(String kind, String id) async {
    try {
      await widget.api.delete('/api/finance?kind=$kind&id=${Uri.encodeComponent(id)}');
      await _load();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    }
  }

  Future<void> _toggleRecurring(Map<String, dynamic> item) async {
    try {
      await widget.api.patch('/api/finance', {
        'kind': 'recurring',
        'id': '${item['id']}',
        'active': !(item['active'] == true),
      });
      await _load();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    }
  }

  Future<void> _logPreset(Map<String, dynamic> preset) async {
    try {
      await widget.api.post('/api/finance', {
        'kind': 'transaction',
        'type': preset['type'],
        'category': preset['category'],
        'amount': preset['amount'],
        'source': preset['source'],
        'description': preset['label'],
      });
      await _load();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Logged ${preset['label']} (${formatInr((preset['amount'] as num?) ?? 0, hidden: _hideSensitive)})')),
        );
      }
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    }
  }

  Future<void> _editBalance(String kind, Map<String, dynamic> item) async {
    final ctrl = TextEditingController(text: '${item['balance']}');
    await showDialog(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('${item['name']}', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
        content: TextField(
          controller: ctrl,
          autofocus: true,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          decoration: const InputDecoration(hintText: 'Balance (₹)'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          FilledButton(
            onPressed: () async {
              final val = double.tryParse(ctrl.text.trim());
              if (val == null) return;
              Navigator.pop(ctx);
              await widget.api.patch('/api/finance', {'kind': kind, 'id': '${item['id']}', 'balance': val});
              await _load();
            },
            child: const Text('Save'),
          ),
        ],
      ),
    );
  }

  Future<void> _showAddBalanceSheet(String kind) async {
    final nameCtrl = TextEditingController();
    final balCtrl = TextEditingController();
    final last4Ctrl = TextEditingController();
    String accType = 'bank';

    await showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) => Padding(
          padding: EdgeInsets.fromLTRB(20, 4, 20, MediaQuery.of(ctx).viewInsets.bottom + 24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                kind == 'account' ? 'New account' : kind == 'cash' ? 'New cash wallet' : 'New card',
                style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600),
              ),
              const SizedBox(height: 14),
              TextField(controller: nameCtrl, autofocus: true, decoration: const InputDecoration(hintText: 'Name')),
              if (kind == 'account') ...[
                const SizedBox(height: 12),
                DropdownButtonFormField<String>(
                  initialValue: accType,
                  decoration: const InputDecoration(labelText: 'Type'),
                  items: const [
                    DropdownMenuItem(value: 'bank', child: Text('Bank Account')),
                    DropdownMenuItem(value: 'investment', child: Text('Investment / MF')),
                  ],
                  onChanged: (v) => setSheet(() => accType = v ?? 'bank'),
                ),
              ],
              const SizedBox(height: 12),
              TextField(
                controller: balCtrl,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                decoration: InputDecoration(hintText: kind == 'card' ? 'Current due (₹)' : 'Balance (₹)'),
              ),
              if (kind == 'card') ...[
                const SizedBox(height: 12),
                TextField(controller: last4Ctrl, maxLength: 4, keyboardType: TextInputType.number, decoration: const InputDecoration(hintText: 'Last 4 digits (optional)')),
              ],
              const SizedBox(height: 16),
              FilledButton(
                onPressed: () async {
                  final name = nameCtrl.text.trim();
                  final bal = double.tryParse(balCtrl.text.trim());
                  if (name.isEmpty || bal == null) return;
                  Navigator.pop(ctx);
                  await widget.api.post('/api/finance', {
                    'kind': kind,
                    'name': name,
                    'balance': bal,
                    if (kind == 'account') 'type': accType,
                    if (kind == 'card' && last4Ctrl.text.trim().isNotEmpty) 'last4': last4Ctrl.text.trim(),
                  });
                  await _load();
                },
                child: const Text('Save'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _showAddRecurringSheet() async {
    final nameCtrl = TextEditingController();
    final amtCtrl = TextEditingController();
    final dueCtrl = TextEditingController(text: '1');
    String cat = 'Rent';

    await showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) => Padding(
          padding: EdgeInsets.fromLTRB(20, 4, 20, MediaQuery.of(ctx).viewInsets.bottom + 24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text('New recurring bill', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w600)),
              const SizedBox(height: 14),
              TextField(controller: nameCtrl, autofocus: true, decoration: const InputDecoration(hintText: 'Rent, SIP, Loan...')),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: cat,
                decoration: const InputDecoration(labelText: 'Category'),
                items: _recurringCategories.map((c) => DropdownMenuItem(value: c, child: Text(c))).toList(),
                onChanged: (v) => setSheet(() => cat = v ?? 'Rent'),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: TextField(controller: amtCtrl, keyboardType: const TextInputType.numberWithOptions(decimal: true), decoration: const InputDecoration(hintText: 'Monthly (₹)')),
                  ),
                  const SizedBox(width: 10),
                  SizedBox(
                    width: 100,
                    child: TextField(controller: dueCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(hintText: 'Day')),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: () async {
                  final amt = double.tryParse(amtCtrl.text.trim()) ?? 0;
                  if (nameCtrl.text.trim().isEmpty || amt <= 0) return;
                  Navigator.pop(ctx);
                  await widget.api.post('/api/finance', {
                    'kind': 'recurring',
                    'name': nameCtrl.text.trim(),
                    'category': cat,
                    'amount': amt,
                    'dueDay': (int.tryParse(dueCtrl.text) ?? 1).clamp(1, 31),
                  });
                  await _load();
                },
                child: const Text('Save'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _showTransferSheet() async {
    final sources = <String, String>{
      for (final a in _accounts) 'account:${a['id']}': '${a['name']}',
      for (final a in _cash) 'cash:${a['id']}': '${a['name']}',
    };
    if (sources.length < 2) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Add at least two accounts first.')));
      return;
    }
    String from = sources.keys.first;
    String to = sources.keys.last;
    String amount = '';
    String note = '';
    bool saving = false;
    await showModalBottomSheet<void>(
      context: context, isScrollControlled: true, showDragHandle: true,
      builder: (ctx) => StatefulBuilder(builder: (ctx, setSheet) => SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(20, 4, 20, MediaQuery.of(ctx).viewInsets.bottom + 24),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const Text('Transfer between accounts', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w600)),
          DropdownButtonFormField<String>(initialValue: from, decoration: const InputDecoration(labelText: 'From'), items: sources.entries.map((e) => DropdownMenuItem(value: e.key, child: Text(e.value))).toList(), onChanged: saving ? null : (v) => setSheet(() => from = v ?? from)),
          DropdownButtonFormField<String>(initialValue: to, decoration: const InputDecoration(labelText: 'To'), items: sources.entries.map((e) => DropdownMenuItem(value: e.key, child: Text(e.value))).toList(), onChanged: saving ? null : (v) => setSheet(() => to = v ?? to)),
          TextField(keyboardType: const TextInputType.numberWithOptions(decimal: true), decoration: const InputDecoration(labelText: 'Amount (₹)'), onChanged: (v) => amount = v),
          TextField(decoration: const InputDecoration(labelText: 'Note (optional)'), onChanged: (v) => note = v),
          const SizedBox(height: 16),
          FilledButton(onPressed: saving ? null : () async {
            final value = double.tryParse(amount);
            if (from == to || value == null || !value.isFinite || value <= 0) {
              ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Choose different accounts and a positive amount.')));
              return;
            }
            setSheet(() => saving = true);
            try {
              await widget.api.post('/api/finance', {'kind': 'transfer', 'from': from, 'to': to, 'amount': value, 'description': note});
              if (ctx.mounted) Navigator.pop(ctx);
              if (mounted) await _load();
            } catch (e) {
              if (ctx.mounted) setSheet(() => saving = false);
              if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
            }
          }, child: const Text('Save Transfer')),
        ]),
      )),
    );
  }

  Future<void> _showAddTxSheet({bool isPreset = false}) async {
    final sources = _allSources;
    final labelCtrl = TextEditingController();
    final amtCtrl = TextEditingController();
    String type = 'expense';
    String cat = 'Food & Tea';
    String source = sources.isNotEmpty ? sources.first : '';

    await showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheet) => Padding(
          padding: EdgeInsets.fromLTRB(20, 4, 20, MediaQuery.of(ctx).viewInsets.bottom + 24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(isPreset ? 'Save preset' : 'New transaction', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600)),
              const SizedBox(height: 14),
              ObsidianTabs(
                items: const [('expense', 'Expense'), ('income', 'Income')],
                selected: type,
                onSelected: (v) => setSheet(() => type = v),
              ),
              const SizedBox(height: 14),
              TextField(controller: amtCtrl, autofocus: true, keyboardType: const TextInputType.numberWithOptions(decimal: true), decoration: const InputDecoration(hintText: 'Amount (₹)')),
              const SizedBox(height: 12),
              TextField(controller: labelCtrl, decoration: InputDecoration(hintText: isPreset ? 'Label (e.g., Tea)' : 'Note (optional)')),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      initialValue: cat,
                      decoration: const InputDecoration(labelText: 'Category'),
                      items: _txCategories.map((c) => DropdownMenuItem(value: c, child: Text(c))).toList(),
                      onChanged: (v) => setSheet(() => cat = v ?? 'Food & Tea'),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      initialValue: source,
                      decoration: const InputDecoration(labelText: 'Source'),
                      items: sources.isEmpty
                          ? const [DropdownMenuItem(value: '', child: Text('Unassigned'))]
                          : sources.map((s) => DropdownMenuItem(value: s, child: Text(s, overflow: TextOverflow.ellipsis))).toList(),
                      onChanged: (v) => setSheet(() => source = v ?? ''),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: () async {
                  final amt = double.tryParse(amtCtrl.text.trim()) ?? 0;
                  final label = labelCtrl.text.trim();
                  if (amt <= 0 || (isPreset && label.isEmpty)) return;
                  Navigator.pop(ctx);
                  await widget.api.post('/api/finance', isPreset
                      ? {'kind': 'preset', 'label': label, 'type': type, 'category': cat, 'amount': amt, 'source': source}
                      : {'kind': 'transaction', 'type': type, 'category': cat, 'amount': amt, 'source': source, 'description': label});
                  await _load();
                },
                child: Text(isPreset ? 'Save preset' : 'Save'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final bankTotal = _sum(_accounts.where((a) => a['type'] == 'bank').toList(), 'balance');
    final mfTotal = _sum(_accounts.where((a) => a['type'] == 'investment').toList(), 'balance');
    final accountsTotal = bankTotal + mfTotal;
    final cashTotal = _sum(_cash, 'balance');
    final cardsDue = _sum(_cards, 'balance');
    final totalAssets = accountsTotal + cashTotal;
    final netWorth = totalAssets - cardsDue;
    final monthlyRecurring = _sum(_recurring.where((r) => r['active'] == true).toList(), 'amount');
    final totalIn = _sum(_transactions.where((t) => t['type'] == 'income').toList(), 'amount');
    final totalOut = _sum(_transactions.where((t) => t['type'] == 'expense').toList(), 'amount');

    return Scaffold(
      appBar: AppBar(
        title: const Text('Money'),
        actions: [
          IconButton(
            onPressed: () => setState(() => _hideSensitive = !_hideSensitive),
            icon: Icon(
              _hideSensitive ? Icons.visibility_off_outlined : Icons.visibility_outlined,
              size: 19,
              color: Obsidian.inkSecondary,
            ),
          ),
          const SizedBox(width: 4),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator(strokeWidth: 2, color: Obsidian.inkSecondary))
          : _error != null
              ? ObsidianEmpty(icon: Icons.cloud_off_rounded, title: 'Unable to load', subtitle: _error!, actionLabel: 'Retry', onAction: _load)
              : RefreshIndicator(
                  color: Obsidian.ink,
                  backgroundColor: Obsidian.surface,
                  onRefresh: _load,
                  child: ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: const EdgeInsets.fromLTRB(20, 4, 20, 36),
                    children: [
                      // Hero Balance Header
                      const Text(
                        'NET WORTH',
                        style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w600, letterSpacing: 1.0, color: Obsidian.inkMuted),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        formatInr(netWorth, hidden: _hideSensitive),
                        style: const TextStyle(
                          fontSize: 34,
                          fontWeight: FontWeight.w600,
                          letterSpacing: -1.2,
                          fontFeatures: Obsidian.mono,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        'Assets ${formatInr(totalAssets, hidden: _hideSensitive, compact: true)} · Cards ${formatInr(cardsDue, hidden: _hideSensitive, compact: true)}',
                        style: const TextStyle(fontSize: 12.5, color: Obsidian.inkMuted, fontFeatures: Obsidian.mono),
                      ),
                      const SizedBox(height: 20),

                      ObsidianTabs(
                        items: const [
                          ('overview', 'Overview'),
                          ('accounts', 'Accounts'),
                          ('recurring', 'Recurring'),
                          ('transactions', 'Activity'),
                        ],
                        selected: _tab,
                        onSelected: (v) => setState(() => _tab = v),
                      ),
                      const SizedBox(height: 20),

                      if (_tab == 'overview') ...[
                        const SectionLabel(label: 'Breakdown'),
                        ObsidianGroup(
                          children: [
                            _KVRow(label: 'Bank & MF Accounts', value: formatInr(accountsTotal, hidden: _hideSensitive), onTap: () => setState(() => _tab = 'accounts')),
                            _KVRow(label: 'Cash', value: formatInr(cashTotal, hidden: _hideSensitive), onTap: () => setState(() => _tab = 'accounts')),
                            _KVRow(label: 'Cards due', value: formatInr(cardsDue, hidden: _hideSensitive), valueColor: Obsidian.amber, onTap: () => setState(() => _tab = 'accounts')),
                          ],
                        ),
                        const SizedBox(height: 20),
                        const SectionLabel(label: 'Monthly'),
                        ObsidianGroup(
                          children: [
                            _KVRow(label: 'Recurring bills', value: '${formatInr(monthlyRecurring, hidden: _hideSensitive)}/mo', valueColor: Obsidian.coral, onTap: () => setState(() => _tab = 'recurring')),
                            _KVRow(label: 'Total in', value: formatInr(totalIn, hidden: _hideSensitive), valueColor: Obsidian.mint, onTap: () => setState(() => _tab = 'transactions')),
                            _KVRow(label: 'Total out', value: formatInr(totalOut, hidden: _hideSensitive), valueColor: Obsidian.coral, onTap: () => setState(() => _tab = 'transactions')),
                          ],
                        ),
                      ] else if (_tab == 'accounts') ...[
                        _AccountSection(
                          label: 'Bank & MF · ${formatInr(accountsTotal, hidden: _hideSensitive, compact: true)}',
                          items: _accounts,
                          hideSensitive: _hideSensitive,
                          onAdd: () => _showAddBalanceSheet('account'),
                          onEdit: (item) => _editBalance('account', item),
                          onDelete: (id) => _deleteItem('account', id),
                        ),
                        const SizedBox(height: 20),
                        _AccountSection(
                          label: 'Cash · ${formatInr(cashTotal, hidden: _hideSensitive, compact: true)}',
                          items: _cash,
                          hideSensitive: _hideSensitive,
                          onAdd: () => _showAddBalanceSheet('cash'),
                          onEdit: (item) => _editBalance('cash', item),
                          onDelete: (id) => _deleteItem('cash', id),
                        ),
                        const SizedBox(height: 20),
                        _AccountSection(
                          label: 'Cards due · ${formatInr(cardsDue, hidden: _hideSensitive, compact: true)}',
                          items: _cards,
                          hideSensitive: _hideSensitive,
                          valueColor: Obsidian.amber,
                          isCard: true,
                          onAdd: () => _showAddBalanceSheet('card'),
                          onEdit: (item) => _editBalance('card', item),
                          onDelete: (id) => _deleteItem('card', id),
                        ),
                      ] else if (_tab == 'recurring') ...[
                        SectionLabel(
                          label: '${formatInr(monthlyRecurring, hidden: _hideSensitive)} / month',
                          actionLabel: '+ Add',
                          onAction: _showAddRecurringSheet,
                        ),
                        if (_recurring.isEmpty)
                          const ObsidianEmpty(icon: Icons.repeat_rounded, title: 'No recurring bills', subtitle: 'Rent, SIP, loans, or subscriptions.')
                        else
                          ObsidianGroup(
                            children: _recurring.map((r) {
                              final active = r['active'] == true;
                              return Padding(
                                padding: const EdgeInsets.fromLTRB(16, 13, 6, 13),
                                child: Row(
                                  children: [
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Text(
                                            '${r['name']}',
                                            style: TextStyle(
                                              fontSize: 14,
                                              fontWeight: FontWeight.w500,
                                              decoration: active ? null : TextDecoration.lineThrough,
                                              color: active ? Obsidian.ink : Obsidian.inkMuted,
                                            ),
                                          ),
                                          const SizedBox(height: 2),
                                          Text('${r['category']} · day ${r['dueDay']}', style: const TextStyle(fontSize: 12, color: Obsidian.inkMuted)),
                                        ],
                                      ),
                                    ),
                                    Text(
                                      formatInr((r['amount'] as num?) ?? 0, hidden: _hideSensitive, compact: true),
                                      style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, fontFeatures: Obsidian.mono, color: active ? Obsidian.coral : Obsidian.inkMuted),
                                    ),
                                    PopupMenuButton<String>(
                                      icon: const Icon(Icons.more_vert_rounded, size: 17, color: Obsidian.inkMuted),
                                      onSelected: (v) {
                                        if (v == 'toggle') _toggleRecurring(r);
                                        if (v == 'delete') _deleteItem('recurring', '${r['id']}');
                                      },
                                      itemBuilder: (_) => [
                                        PopupMenuItem(value: 'toggle', child: Text(active ? 'Pause' : 'Resume')),
                                        const PopupMenuItem(value: 'delete', child: Text('Delete')),
                                      ],
                                    ),
                                  ],
                                ),
                              );
                            }).toList(),
                          ),
                      ] else ...[
                        SectionLabel(label: '1-click presets', actionLabel: '+ Preset', onAction: () => _showAddTxSheet(isPreset: true)),
                        if (_presets.isNotEmpty) ...[
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: _presets.map((p) {
                              return GestureDetector(
                                onTap: () => _logPreset(p),
                                onLongPress: () => _deleteItem('preset', '${p['id']}'),
                                child: Container(
                                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                                  decoration: BoxDecoration(
                                    color: Obsidian.surface,
                                    borderRadius: BorderRadius.circular(8),
                                    border: Border.all(color: Obsidian.hairlineStrong, width: 0.7),
                                  ),
                                  child: Text(
                                    '${p['label']}  ${_hideSensitive ? '•••' : '₹${p['amount']}'}',
                                    style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w500, fontFeatures: Obsidian.mono),
                                  ),
                                ),
                              );
                            }).toList(),
                          ),
                          const SizedBox(height: 18),
                        ],
                        OutlinedButton(onPressed: _showTransferSheet, child: const Text('+ Transfer')),
                        SectionLabel(label: 'Transactions', actionLabel: '+ Add', onAction: () => _showAddTxSheet()),
                        if (_transactions.isEmpty)
                          const ObsidianEmpty(icon: Icons.receipt_long_outlined, title: 'No activity yet', subtitle: 'Add a transaction or tap a 1-click preset.')
                        else
                          ObsidianGroup(
                            children: _transactions.map((tx) {
                              final isIn = tx['type'] == 'income';
                              final isTransfer = tx['type'] == 'transfer';
                              final title = '${tx['description'] ?? ''}'.isNotEmpty ? '${tx['description']}' : '${tx['category']}';
                              return Padding(
                                padding: const EdgeInsets.fromLTRB(16, 13, 6, 13),
                                child: Row(
                                  children: [
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500)),
                                          const SizedBox(height: 2),
                                          Text(
                                            '${tx['category']}${'${tx['source'] ?? ''}'.isNotEmpty ? ' · ${tx['source']}' : ''}',
                                            style: const TextStyle(fontSize: 12, color: Obsidian.inkMuted),
                                          ),
                                        ],
                                      ),
                                    ),
                                    Text(
                                      _hideSensitive ? '••••••' : '${isTransfer ? '↔ ' : isIn ? '+' : '-'}${formatInr((tx['amount'] as num?) ?? 0, compact: true)}',
                                      style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, fontFeatures: Obsidian.mono, color: isIn ? Obsidian.mint : Obsidian.ink),
                                    ),
                                    IconButton(
                                      visualDensity: VisualDensity.compact,
                                      icon: const Icon(Icons.close_rounded, size: 16, color: Obsidian.inkMuted),
                                      onPressed: () => _deleteItem('transaction', '${tx['id']}'),
                                    ),
                                  ],
                                ),
                              );
                            }).toList(),
                          ),
                      ],
                    ],
                  ),
                ),
    );
  }
}

class _KVRow extends StatelessWidget {
  final String label;
  final String value;
  final Color? valueColor;
  final VoidCallback? onTap;

  const _KVRow({required this.label, required this.value, this.valueColor, this.onTap});

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 15),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(label, style: const TextStyle(fontSize: 14, color: Obsidian.inkSecondary)),
            Text(
              value,
              style: TextStyle(
                fontSize: 14.5,
                fontWeight: FontWeight.w600,
                color: valueColor ?? Obsidian.ink,
                fontFeatures: Obsidian.mono,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _AccountSection extends StatelessWidget {
  final String label;
  final List<Map<String, dynamic>> items;
  final bool hideSensitive;
  final Color? valueColor;
  final bool isCard;
  final VoidCallback onAdd;
  final void Function(Map<String, dynamic>) onEdit;
  final void Function(String) onDelete;

  const _AccountSection({
    required this.label,
    required this.items,
    required this.hideSensitive,
    this.valueColor,
    this.isCard = false,
    required this.onAdd,
    required this.onEdit,
    required this.onDelete,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SectionLabel(label: label, actionLabel: '+ Add', onAction: onAdd),
        if (items.isEmpty)
          const Padding(
            padding: EdgeInsets.symmetric(horizontal: 4, vertical: 6),
            child: Text('None added yet.', style: TextStyle(fontSize: 13, color: Obsidian.inkMuted)),
          )
        else
          ObsidianGroup(
            children: items.map((item) {
              final sub = isCard && '${item['last4'] ?? ''}'.isNotEmpty
                  ? (hideSensitive ? '••••' : '•••• ${item['last4']}')
                  : (item['type'] == 'investment' ? 'Investment / MF' : (item['type'] == 'bank' ? 'Bank' : null));
              return GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: () => onEdit(item),
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 13, 6, 13),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('${item['name']}', style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500)),
                            if (sub != null) Text(sub, style: const TextStyle(fontSize: 12, color: Obsidian.inkMuted)),
                          ],
                        ),
                      ),
                      Text(
                        formatInr((item['balance'] as num?) ?? 0, hidden: hideSensitive, compact: true),
                        style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: valueColor ?? Obsidian.ink, fontFeatures: Obsidian.mono),
                      ),
                      IconButton(
                        visualDensity: VisualDensity.compact,
                        icon: const Icon(Icons.close_rounded, size: 16, color: Obsidian.inkMuted),
                        onPressed: () => onDelete('${item['id']}'),
                      ),
                    ],
                  ),
                ),
              );
            }).toList(),
          ),
      ],
    );
  }
}
