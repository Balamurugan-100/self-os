import 'dart:math';
import 'package:flutter/material.dart';
import '../api/api_client.dart';
import '../services/notification_service.dart';
import '../theme.dart';

const _recurringCategories = ['Rent', 'MF / SIP', 'Loan / EMI', 'Subscription', 'Utilities', 'Other'];
const _expenseCategories = ["Food & Drinks","Groceries","Transport & Fuel","Shopping","Rent & Housing","Bills & Utilities","Health & Fitness","Entertainment","Education","Subscriptions","Loan & EMI","Investments","Other Expenses"];
const _incomeCategories = ["Salary","Freelance","Interest","Dividends","Refunds","Gifts","Other Income"];


IconData _categoryIcon(String category) => switch (category) {
  'Food & Tea' => Icons.coffee_outlined,
  'Food & Dining' || 'Food & Drinks' => Icons.restaurant_outlined,
  'Groceries' => Icons.shopping_basket_outlined,
  'Travel' || 'Transport & Fuel' => Icons.directions_bus_outlined,
  'Bills & Utilities' || 'Utilities' => Icons.bolt_outlined,
  'Rent' || 'Rent & Housing' => Icons.home_outlined,
  'Shopping' => Icons.shopping_bag_outlined,
  'Health' || 'Health & Fitness' => Icons.favorite_border,
  'MF / SIP' || 'Investments' => Icons.trending_up,
  'Loan / EMI' || 'Loan & EMI' => Icons.account_balance_outlined,
  'Salary' => Icons.payments_outlined,
  'Subscription' || 'Subscriptions' => Icons.subscriptions_outlined,
  _ => Icons.category_outlined,
};

class _CategoryField extends StatelessWidget {
  final String value;
  final List<String> categories;
  final ValueChanged<String>? onChanged;
  const _CategoryField({required this.value, required this.categories, required this.onChanged});

  @override
  Widget build(BuildContext context) {
    return InkWell(
      borderRadius: BorderRadius.circular(10),
      onTap: onChanged == null ? null : () async {
        FocusScope.of(context).unfocus();
        final selected = await showModalBottomSheet<String>(
          context: context,
          isScrollControlled: true,
          useSafeArea: true,
          showDragHandle: true,
          builder: (_) => _CategoryPicker(value: value, categories: categories),
        );
        if (context.mounted && selected != null) onChanged?.call(selected);
      },
      child: InputDecorator(
        decoration: InputDecoration(labelText: 'Category', enabled: onChanged != null),
        child: Row(children: [
          Icon(_categoryIcon(value), size: 20, color: Obsidian.inkSecondary),
          const SizedBox(width: 12),
          Expanded(child: Text(value, style: const TextStyle(fontWeight: FontWeight.w500))),
          const Icon(Icons.chevron_right, size: 20),
        ]),
      ),
    );
  }
}

class _CategoryPicker extends StatefulWidget {
  final String value;
  final List<String> categories;
  const _CategoryPicker({required this.value, required this.categories});
  @override
  State<_CategoryPicker> createState() => _CategoryPickerState();
}

class _CategoryPickerState extends State<_CategoryPicker> {
  String query = '';
  @override
  Widget build(BuildContext context) {
    final filtered = widget.categories.where((c) => c.toLowerCase().contains(query.trim().toLowerCase())).toList();
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: SafeArea(top: false, child: SizedBox(
        height: MediaQuery.sizeOf(context).height * 0.58,
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Padding(padding: const EdgeInsets.fromLTRB(20, 0, 20, 12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              const Expanded(child: Text('Select category', style: TextStyle(fontSize: 21, fontWeight: FontWeight.w600))),
              IconButton(onPressed: () => Navigator.pop(context), icon: const Icon(Icons.close), tooltip: 'Close'),
            ]),
            const SizedBox(height: 8),
            TextField(onChanged: (v) => setState(() => query = v), decoration: const InputDecoration(hintText: 'Search categories', prefixIcon: Icon(Icons.search))),
          ])),
          Padding(padding: const EdgeInsets.symmetric(horizontal: 20), child: TextButton.icon(
            icon: const Icon(Icons.add),
            label: Text(query.trim().isEmpty ? 'Create custom category' : 'Create “${query.trim()}”'),
            onPressed: () async {
              String name = query.trim();
              final result = await showDialog<String>(context: context, builder: (ctx) => AlertDialog(
                title: const Text('New category'),
                content: TextFormField(initialValue: name, autofocus: true, maxLength: 80, onChanged: (v) => name = v, decoration: const InputDecoration(labelText: 'Category name')),
                actions: [TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')), FilledButton(onPressed: () {if (name.trim().isNotEmpty && name.trim().length <= 80) {Navigator.pop(ctx, name.trim());}}, child: const Text('Create'))],
              ));
              if (context.mounted && result != null) Navigator.pop(context, result);
            },
          )),
          Expanded(child: filtered.isEmpty
            ? const Center(child: Text('No matching categories'))
            : ListView.separated(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
              keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
              itemCount: filtered.length,
              separatorBuilder: (_, _) => const SizedBox(height: 4),
              itemBuilder: (context, index) {
                final c = filtered[index];
                final selected = c == widget.value;
                return ListTile(
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                  selected: selected,
                  selectedTileColor: Obsidian.accentSoft,
                  selectedColor: Obsidian.ink,
                  leading: Container(width: 40, height: 40, decoration: BoxDecoration(color: Obsidian.surfaceRaised, borderRadius: BorderRadius.circular(10)), child: Icon(_categoryIcon(c), color: selected ? Obsidian.accent : Obsidian.inkSecondary)),
                  title: Text(c, style: const TextStyle(fontWeight: FontWeight.w500)),
                  trailing: selected ? const Icon(Icons.check_circle, color: Obsidian.accent) : null,
                  onTap: () => Navigator.pop(context, c),
                );
              },
            )),
        ]),
      )),
    );
  }
}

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
        final todayKey = toDateKey(DateTime.now());
        final hasTxToday = _transactions.any((t) => '${t['date'] ?? ''}' == todayKey);
        NotificationService.instance.syncDailyTransactionReminder(hasTransactionToday: hasTxToday);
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

  List<String> _categoriesFor(String type) => {
    ...(type == 'income' ? _incomeCategories : _expenseCategories),
    ..._transactions.where((t) => t['type'] == type).map((t) => '${t['category'] ?? ''}'),
    ..._presets.where((t) => t['type'] == type).map((t) => '${t['category'] ?? ''}'),
  }.where((c) => c.isNotEmpty).toList();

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

  Future<void> _reconcile(String kind, Map<String, dynamic> item) async {
    final actual = TextEditingController(text: '${item['balance']}');
    final amount = TextEditingController();
    final note = TextEditingController();
    final category = TextEditingController(text: 'Other Expenses');
    final entries = <Map<String,dynamic>>[];
    final expected = (item['balance'] as num).toDouble();
    final requestId = _reconcileRequestId();
    final history = widget.api.get('/api/finance?history=${item['id']}&accountKind=$kind');
    String type = 'expense';
    bool busy = false;
    String? error;
    await Navigator.of(context).push<void>(MaterialPageRoute(builder: (ctx) => StatefulBuilder(builder: (ctx, update) {
      final parsed = double.tryParse(actual.text);
      final target = parsed != null && parsed.isFinite ? parsed : null;
      final delta = target == null ? null : ((target-expected-entries.fold<double>(0,(s,e)=>s+(e['type']=='income'?1:-1)*(e['amount'] as double)))*100).round()/100;
      return Scaffold(
        appBar: AppBar(title: const Text('Reconcile balance'), automaticallyImplyLeading: !busy),
        body: SafeArea(child: SingleChildScrollView(padding: const EdgeInsets.all(20), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('${item['name']}', style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w600)),
          const SizedBox(height: 20),
          Text('Recorded balance: ₹${expected.toStringAsFixed(2)}'),
          TextField(controller: actual, enabled: !busy, keyboardType: const TextInputType.numberWithOptions(decimal:true,signed:true), decoration: const InputDecoration(labelText:'Actual balance'), onChanged: (v) => update(() {final n=double.tryParse(v);if(n!=null&&n.isFinite){type=n>expected?'income':'expense';category.text=_categoriesFor(type).first;}})),
          const SizedBox(height: 16),
          Text('Remaining: ₹${delta?.toStringAsFixed(2) ?? "—"}'),
          if(delta!=null && target!=null) LinearProgressIndicator(value: delta==0?1.0:(1-delta.abs()/max(0.01,(target-expected).abs())).clamp(0.0,1.0).toDouble()),
          const SizedBox(height: 24),
          FutureBuilder<dynamic>(future:history,builder:(context,snapshot){
            if(snapshot.hasError)return const Text('History unavailable');
            if(!snapshot.hasData)return const SizedBox.shrink();
            final data=snapshot.data as Map;
            return ExpansionTile(title:const Text('Account history'),children:[
              for(final h in (data['history'] as List? ?? [])) ListTile(title:Text('Reconciled ₹${h['actual_balance']}'),subtitle:Text('${h['reconciled_at']} · Adjustment ₹${h['adjustment']}')),
              for(final t in (data['activity'] as List? ?? [])) ListTile(title:Text('${t['category']} · ₹${t['amount']}'),subtitle:Text('${t['type']} · ${t['description']}')),
            ]);
          }),
          const SizedBox(height: 24),
          const Text('Add missing transaction', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600)),
          const SizedBox(height: 12),
          ObsidianTabs(items: const [('expense','Expense'),('income','Income')], selected: type, onSelected: (v) {if(!busy) {update((){type=v;category.text=_categoriesFor(type).first;});}}),
          const SizedBox(height: 16),
          TextField(controller:amount,enabled:!busy,keyboardType:const TextInputType.numberWithOptions(decimal:true),decoration:const InputDecoration(labelText:'Forgotten amount')),
          const SizedBox(height: 12),
          _CategoryField(value: category.text, categories: _categoriesFor(type), onChanged: busy ? null : (v) => update(() => category.text = v)),
          const SizedBox(height: 12),
          TextField(controller:note,enabled:!busy,decoration:const InputDecoration(labelText:'Note'),onChanged:(v){update(() {final n=v.toLowerCase();if(type=='income') {if(n.contains('salary')) {category.text='Salary';} else if(n.contains('refund')) {category.text='Refunds';}} else if(RegExp('tea|coffee|food|dinner|lunch').hasMatch(n)) {category.text='Food & Drinks';} else if(RegExp('fuel|bus|train|cab').hasMatch(n)) {category.text='Transport & Fuel';} else if(RegExp('grocery|milk').hasMatch(n)) {category.text='Groceries';}});}),
          TextButton(onPressed:busy?null:(){final a=double.tryParse(amount.text);if(a!=null&&a.isFinite&&a>0)update((){entries.add({'type':type,'amount':a,'category':category.text,'note':note.text});amount.clear();note.clear();});},child:const Text('Add forgotten transaction')),
          for(int i=0;i<entries.length;i++) ListTile(title:Text('${entries[i]['type']} ₹${entries[i]['amount']}'),subtitle:Text('${entries[i]['note']}'),trailing:IconButton(onPressed:busy?null:()=>update(()=>entries.removeAt(i)),icon:const Icon(Icons.close))),
          if(error!=null) Text(error!),
        ]))),
        bottomNavigationBar: SafeArea(child: Padding(padding: const EdgeInsets.all(20), child:
          FilledButton(onPressed:busy||delta==null||target==null||!target.isFinite?null:() async {
            if(delta!=0){final yes=await showDialog<bool>(context:ctx,builder:(c)=>AlertDialog(title:const Text('Adjust remaining difference?'),content:Text('Record ₹${delta.toStringAsFixed(2)} as a balance adjustment.'),actions:[TextButton(onPressed:()=>Navigator.pop(c,false),child:const Text('Cancel')),FilledButton(onPressed:()=>Navigator.pop(c,true),child:const Text('Confirm'))]));if(yes!=true||!ctx.mounted)return;}
            update(()=>busy=true);
            try {
              await widget.api.post('/api/finance',{'kind':'reconcile','id':item['id'],'accountKind':kind,'expected':expected,'actual':target,'entries':entries,'adjust':delta!=0,'requestId':requestId});
              if(ctx.mounted) Navigator.pop(ctx);
              await _load();
            } catch (_) {if(ctx.mounted)update((){busy=false;error='Could not reconcile. Refresh and retry.';});}
          },child:Text(busy?'Saving…':'Complete reconciliation')))),
      );
    })));
    actual.dispose();amount.dispose();note.dispose();category.dispose();
  }

  String _reconcileRequestId() {
    final random = Random.secure();
    final chars = List.generate(32, (_) => random.nextInt(16).toRadixString(16));
    chars[12]='4';chars[16]=(8+random.nextInt(4)).toRadixString(16);
    final s=chars.join();
    return '${s.substring(0,8)}-${s.substring(8,12)}-${s.substring(12,16)}-${s.substring(16,20)}-${s.substring(20)}';
  }

  Future<void> _editBalance(String kind, Map<String, dynamic> item) async {
    if (kind != 'card') {
      await _reconcile(kind, item);
      return;
    }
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
              _CategoryField(value: cat, categories: _recurringCategories, onChanged: (v) => setSheet(() => cat = v)),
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

  Future<void> _showAddTxSheet({bool isPreset = false}) async {
    final sources = _allSources;
    final transferSources = <String, String>{
      for (final a in _accounts) 'account:${a['id']}': '${a['name']}',
      for (final a in _cash) 'cash:${a['id']}': '${a['name']}',
    };
    bool excludeFromStats = false;
    final labelCtrl = TextEditingController();
    final amtCtrl = TextEditingController();
    String type = 'expense';
    String cat = 'Food & Drinks';
    String source = sources.isNotEmpty ? sources.first : '';
    DateTime txDate = DateTime.now();
    String? from;
    String? to;
    bool saving = false;
    String? error;
    try {
      await showModalBottomSheet<void>(
        context: context, isScrollControlled: true, showDragHandle: true,
        builder: (ctx) => StatefulBuilder(builder: (ctx, setSheet) => SingleChildScrollView(
          padding: EdgeInsets.fromLTRB(20, 4, 20, MediaQuery.of(ctx).viewInsets.bottom + 24),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text(isPreset ? 'Save preset' : 'New transaction', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600)),
            const SizedBox(height: 14),
            ObsidianTabs(items: [('expense', 'Expense'), ('income', 'Income'), if (!isPreset) ('transfer', 'Transfer')], selected: type, onSelected: (v) { if (!saving) setSheet(() { type = v; if (v != 'transfer') {cat = _categoriesFor(v).first;} error = null; }); }),
            const SizedBox(height: 14),
            TextField(controller: amtCtrl, autofocus: true, enabled: !saving, keyboardType: const TextInputType.numberWithOptions(decimal: true), decoration: const InputDecoration(hintText: 'Amount (₹)')),
            const SizedBox(height: 12),
            TextField(controller: labelCtrl, enabled: !saving, decoration: InputDecoration(hintText: isPreset ? 'Label (e.g., Tea)' : 'Note (optional)')),
            const SizedBox(height: 12),
            if (type == 'transfer') ...[
              if (transferSources.length < 2) const Text('Add at least two accounts or cash wallets first.'),
              DropdownButtonFormField<String>(initialValue: from, decoration: const InputDecoration(labelText: 'From account'), isExpanded: true, items: transferSources.entries.map((e) => DropdownMenuItem(value: e.key, child: Text(e.value))).toList(), onChanged: saving ? null : (v) => setSheet(() { from = v; if (to == v) to = null; })),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(key: ValueKey(from), initialValue: to, decoration: const InputDecoration(labelText: 'To account'), isExpanded: true, items: transferSources.entries.where((e) => e.key != from).map((e) => DropdownMenuItem(value: e.key, child: Text(e.value))).toList(), onChanged: saving ? null : (v) => setSheet(() => to = v)),
            ] else ...[
              _CategoryField(value: cat, categories: _categoriesFor(type), onChanged: saving ? null : (v) => setSheet(() => cat = v)),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(initialValue: source, decoration: const InputDecoration(labelText: 'Source'), isExpanded: true, items: sources.isEmpty ? const [DropdownMenuItem(value: '', child: Text('Unassigned'))] : sources.toSet().map((s) => DropdownMenuItem(value: s, child: Text(s, overflow: TextOverflow.ellipsis))).toList(), onChanged: saving ? null : (v) => setSheet(() => source = v ?? '')),
            ],
            if (!isPreset && type == 'expense') SwitchListTile(contentPadding: EdgeInsets.zero, title: const Text('Exclude from spending statistics'), subtitle: const Text('Account balance is unchanged by this preference'), value: excludeFromStats, onChanged: saving ? null : (v) => setSheet(() => excludeFromStats = v)),
            if (!isPreset)
              Align(
                alignment: Alignment.centerLeft,
                child: OutlinedButton.icon(
                  onPressed: saving ? null : () async {
                    final picked = await showDatePicker(context: ctx, initialDate: txDate, firstDate: DateTime(2020), lastDate: DateTime(2035));
                    if (picked != null && ctx.mounted) setSheet(() => txDate = picked);
                  },
                  icon: const Icon(Icons.calendar_today_outlined, size: 15),
                  label: Text(toDateKey(txDate), style: const TextStyle(fontFeatures: Obsidian.mono)),
                ),
              ),
            if (error != null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(error!, style: TextStyle(color: Theme.of(ctx).colorScheme.error))),
            const SizedBox(height: 16),
            FilledButton(onPressed: saving ? null : () async {
              final amt = double.tryParse(amtCtrl.text.trim());
              final label = labelCtrl.text.trim();
              if (amt == null || !amt.isFinite || amt <= 0 || (isPreset && label.isEmpty) || (type == 'transfer' && (from == null || to == null || from == to))) {
                setSheet(() => error = 'Enter a valid amount and required details.');
                return;
              }
              setSheet(() { saving = true; error = null; });
              try {
                await widget.api.post('/api/finance', type == 'transfer'
                    ? {'kind': 'transfer', 'from': from, 'to': to, 'amount': amt, 'description': label}
                    : isPreset ? {'kind': 'preset', 'label': label, 'type': type, 'category': cat, 'amount': amt, 'source': source}
                    : {'kind': 'transaction', 'type': type, 'category': cat, 'amount': amt, 'source': source, 'description': label, 'date': toDateKey(txDate), 'excludeFromStats': type == 'expense' && excludeFromStats});
                if (ctx.mounted) Navigator.pop(ctx);
                if (mounted) await _load();
              } catch (e) {
                if (ctx.mounted) setSheet(() { saving = false; error = e.toString(); });
              }
            }, child: Text(saving ? 'Saving…' : type == 'transfer' ? 'Save Transfer' : isPreset ? 'Save preset' : 'Save')),
          ]),
        )),
      );
    } finally {
      labelCtrl.dispose();
      amtCtrl.dispose();
    }
  }

  Future<void> _showEditTxSheet(Map<String, dynamic> tx) async {
    final isTransfer = tx['type'] == 'transfer';
    final sources = _allSources;
    final labelCtrl = TextEditingController(text: '${tx['description'] ?? ''}');
    final amtCtrl = TextEditingController(text: '${tx['amount'] ?? ''}');
    String type = tx['type'] == 'income' ? 'income' : 'expense';
    String cat = '${tx['category'] ?? _categoriesFor(type).first}';
    String source = '${tx['source'] ?? ''}';
    bool excludeFromStats = tx['excludeFromStats'] == true;
    final rawDate = '${tx['date'] ?? ''}';
    DateTime txDate = DateTime.tryParse(rawDate) ?? DateTime.now();
    bool saving = false;
    String? error;

    try {
      await showModalBottomSheet<void>(
        context: context, isScrollControlled: true, showDragHandle: true,
        builder: (ctx) => StatefulBuilder(builder: (ctx, setSheet) => SingleChildScrollView(
          padding: EdgeInsets.fromLTRB(20, 4, 20, MediaQuery.of(ctx).viewInsets.bottom + 24),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text(isTransfer ? 'Edit transfer' : 'Edit transaction', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600)),
            const SizedBox(height: 14),
            if (!isTransfer) ...[
              ObsidianTabs(
                items: const [('expense', 'Expense'), ('income', 'Income')],
                selected: type,
                onSelected: (v) { if (!saving) setSheet(() { type = v; cat = _categoriesFor(v).first; error = null; }); },
              ),
              const SizedBox(height: 14),
              TextField(controller: amtCtrl, enabled: !saving, keyboardType: const TextInputType.numberWithOptions(decimal: true), decoration: const InputDecoration(labelText: 'Amount (₹)')),
              const SizedBox(height: 12),
            ],
            TextField(controller: labelCtrl, enabled: !saving, decoration: const InputDecoration(labelText: 'Note (optional)')),
            const SizedBox(height: 12),
            if (!isTransfer) ...[
              _CategoryField(value: cat, categories: _categoriesFor(type), onChanged: saving ? null : (v) => setSheet(() => cat = v)),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: source.isEmpty ? '' : source,
                decoration: const InputDecoration(labelText: 'Source'),
                isExpanded: true,
                items: {...sources, source}.map((s) => DropdownMenuItem(value: s, child: Text(s.isEmpty ? 'Unassigned' : s, overflow: TextOverflow.ellipsis))).toList(),
                onChanged: saving ? null : (v) => setSheet(() => source = v ?? ''),
              ),
              const SizedBox(height: 12),
            ],
            Align(
              alignment: Alignment.centerLeft,
              child: OutlinedButton.icon(
                onPressed: saving ? null : () async {
                  final picked = await showDatePicker(context: ctx, initialDate: txDate, firstDate: DateTime(2020), lastDate: DateTime(2035));
                  if (picked != null && ctx.mounted) setSheet(() => txDate = picked);
                },
                icon: const Icon(Icons.calendar_today_outlined, size: 15),
                label: Text(toDateKey(txDate), style: const TextStyle(fontFeatures: Obsidian.mono)),
              ),
            ),
            if (!isTransfer && type == 'expense')
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text('Exclude from spending statistics'),
                value: excludeFromStats,
                onChanged: saving ? null : (v) => setSheet(() => excludeFromStats = v),
              ),
            if (error != null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(error!, style: TextStyle(color: Theme.of(ctx).colorScheme.error))),
            const SizedBox(height: 16),
            FilledButton(
              onPressed: saving ? null : () async {
                final amt = double.tryParse(amtCtrl.text.trim());
                if (!isTransfer && (amt == null || !amt.isFinite || amt <= 0)) {
                  setSheet(() => error = 'Enter a valid amount.');
                  return;
                }
                setSheet(() { saving = true; error = null; });
                try {
                  final payload = isTransfer
                      ? {'kind': 'transaction', 'id': '${tx['id']}', 'description': labelCtrl.text.trim(), 'date': toDateKey(txDate)}
                      : {
                          'kind': 'transaction',
                          'id': '${tx['id']}',
                          'type': type,
                          'category': cat,
                          'amount': amt,
                          'source': source,
                          'description': labelCtrl.text.trim(),
                          'date': toDateKey(txDate),
                          'excludeFromStats': type == 'expense' && excludeFromStats,
                        };
                  await widget.api.patch('/api/finance', payload);
                  if (ctx.mounted) Navigator.pop(ctx);
                  if (mounted) await _load();
                } catch (e) {
                  if (ctx.mounted) setSheet(() { saving = false; error = e.toString(); });
                }
              },
              child: Text(saving ? 'Saving…' : 'Save changes'),
            ),
          ]),
        )),
      );
    } finally {
      labelCtrl.dispose();
      amtCtrl.dispose();
    }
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
      floatingActionButton: FloatingActionButton(
        tooltip: 'Add transaction',
        onPressed: _loading || _error != null ? null : () => _showAddTxSheet(),
        child: const Icon(Icons.add_rounded),
      ),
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
                    padding: const EdgeInsets.fromLTRB(20, 4, 20, 100),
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
                                    '${p['label']}  ${_hideSensitive ? '₹ ———' : '₹${p['amount']}'}',
                                    style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w500, fontFeatures: Obsidian.mono),
                                  ),
                                ),
                              );
                            }).toList(),
                          ),
                          const SizedBox(height: 18),
                        ],
                        const SectionLabel(label: 'Transactions'),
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
                                            '${tx['category']}${'${tx['source'] ?? ''}'.isNotEmpty ? ' · ${tx['source']}' : ''}${'${tx['date'] ?? ''}'.isNotEmpty ? ' · ${tx['date']}' : ''}',
                                            style: const TextStyle(fontSize: 12, color: Obsidian.inkMuted),
                                          ),
                                        ],
                                      ),
                                    ),
                                    Text(
                                       _hideSensitive ? '₹ ———' : '${isTransfer ? '↔ ' : isIn ? '+' : '-'}${formatInr((tx['amount'] as num?) ?? 0, compact: true)}',
                                      style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, fontFeatures: Obsidian.mono, color: isIn ? Obsidian.mint : Obsidian.ink),
                                    ),
                                    IconButton(
                                      tooltip: 'Edit transaction',
                                      visualDensity: VisualDensity.compact,
                                      icon: const Icon(Icons.edit_outlined, size: 17, color: Obsidian.inkSecondary),
                                      onPressed: () => _showEditTxSheet(tx),
                                    ),
                                    if (!isIn && !isTransfer) IconButton(tooltip: tx['excludeFromStats'] == true ? 'Include in statistics' : 'Exclude from statistics', icon: Icon(tx['excludeFromStats'] == true ? Icons.visibility_off_outlined : Icons.bar_chart), onPressed: () async {try {await widget.api.patch('/api/finance', {'kind':'transaction','id':tx['id'],'excludeFromStats':tx['excludeFromStats'] != true}); if(mounted) await _load();} catch (_) {if(context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Could not update statistics preference')));}}),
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
