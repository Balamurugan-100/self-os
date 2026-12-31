import 'package:flutter/material.dart';
import '../api/api_client.dart';
import '../theme.dart';

const _goalCategories = ['Reading', 'Career', 'Fitness', 'Finance', 'Education', 'Personal', 'Other'];
const _horizonLabels = {'short': 'Now', 'long': 'Long-term', 'not_now': 'Someday'};

class GoalsScreen extends StatefulWidget {
  final ApiClient api;
  final VoidCallback onUnauthorized;

  const GoalsScreen({super.key, required this.api, required this.onUnauthorized});

  @override
  State<GoalsScreen> createState() => _GoalsScreenState();
}

class _GoalsScreenState extends State<GoalsScreen> {
  List<Map<String, dynamic>> _goals = [];
  bool _loading = true;
  String? _error;
  String _tab = 'short';

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = _goals.isEmpty;
      _error = null;
    });
    try {
      final res = await widget.api.get('/api/goals');
      if (mounted) {
        setState(() => _goals = (res as List).map((e) => Map<String, dynamic>.from(e as Map)).toList());
      }
    } on UnauthorizedException {
      widget.onUnauthorized();
    } catch (e) {
      if (mounted) setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _patchGoal(String id, Map<String, dynamic> patch) async {
    try {
      final updated = await widget.api.patch('/api/goals/$id', patch);
      if (mounted) {
        setState(() {
          _goals = _goals.map((g) => '${g['id']}' == id ? Map<String, dynamic>.from(updated as Map) : g).toList();
        });
      }
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    }
  }

  Future<void> _deleteGoal(String id) async {
    try {
      await widget.api.delete('/api/goals/$id');
      if (mounted) setState(() => _goals.removeWhere((g) => '${g['id']}' == id));
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    }
  }

  Future<void> _showAddGoalSheet() async {
    final titleCtrl = TextEditingController();
    final targetCtrl = TextEditingController();
    final unitCtrl = TextEditingController(text: 'chapters');
    String horizon = _tab == 'all' ? 'short' : _tab;
    String category = 'Reading';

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
              const Text('New goal', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w600)),
              const SizedBox(height: 14),
              TextField(controller: titleCtrl, autofocus: true, decoration: const InputDecoration(hintText: 'Goal (e.g., Atomic Habits)')),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      initialValue: horizon,
                      decoration: const InputDecoration(labelText: 'Timeframe'),
                      items: const [
                        DropdownMenuItem(value: 'short', child: Text('Now')),
                        DropdownMenuItem(value: 'long', child: Text('Long-term')),
                        DropdownMenuItem(value: 'not_now', child: Text('Someday')),
                      ],
                      onChanged: (v) => setSheet(() => horizon = v ?? 'short'),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      initialValue: category,
                      decoration: const InputDecoration(labelText: 'Category'),
                      items: _goalCategories.map((c) => DropdownMenuItem(value: c, child: Text(c))).toList(),
                      onChanged: (v) => setSheet(() => category = v ?? 'Reading'),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(child: TextField(controller: targetCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(hintText: 'Target (e.g., 27)'))),
                  const SizedBox(width: 10),
                  Expanded(child: TextField(controller: unitCtrl, decoration: const InputDecoration(hintText: 'Unit'))),
                ],
              ),
              const SizedBox(height: 18),
              FilledButton(
                onPressed: () async {
                  final title = titleCtrl.text.trim();
                  final target = double.tryParse(targetCtrl.text.trim()) ?? 0;
                  if (title.isEmpty || target <= 0) return;
                  Navigator.pop(ctx);
                  try {
                    final created = await widget.api.post('/api/goals', {
                      'title': title,
                      'horizon': horizon,
                      'category': category,
                      'target': target,
                      'unit': unitCtrl.text.trim(),
                    });
                    if (mounted) {
                      setState(() {
                        _goals.insert(0, Map<String, dynamic>.from(created as Map));
                        _tab = horizon;
                      });
                    }
                  } catch (e) {
                    if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
                  }
                },
                child: const Text('Save goal'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final visible = _tab == 'all' ? _goals : _goals.where((g) => '${g['horizon']}' == _tab).toList();

    return Scaffold(
      appBar: AppBar(title: const Text('Goals')),
      floatingActionButton: FloatingActionButton(
        onPressed: _showAddGoalSheet,
        child: const Icon(Icons.add_rounded),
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
                    padding: const EdgeInsets.fromLTRB(20, 4, 20, 96),
                    children: [
                      ObsidianTabs(
                        items: const [('short', 'Now'), ('long', 'Long-term'), ('not_now', 'Someday'), ('all', 'All')],
                        selected: _tab,
                        onSelected: (v) => setState(() => _tab = v),
                      ),
                      const SizedBox(height: 18),
                      if (visible.isEmpty)
                        const ObsidianEmpty(icon: Icons.outlined_flag_rounded, title: 'No goals here', subtitle: 'Tap + to add a book, milestone, or target.')
                      else
                        ObsidianGroup(
                          children: visible.map((g) {
                            final id = '${g['id']}';
                            final target = (g['target'] as num?)?.toDouble() ?? 1;
                            final current = (g['current'] as num?)?.toDouble() ?? 0;
                            final unit = '${g['unit'] ?? ''}';
                            final ratio = target > 0 ? (current / target).clamp(0.0, 1.0) : 0.0;
                            final done = current >= target;

                            return Padding(
                              padding: const EdgeInsets.fromLTRB(16, 14, 8, 14),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Expanded(
                                        child: Text(
                                          '${g['title']}',
                                          style: TextStyle(
                                            fontSize: 14.5,
                                            fontWeight: FontWeight.w500,
                                            decoration: done ? TextDecoration.lineThrough : null,
                                            color: done ? Obsidian.inkMuted : Obsidian.ink,
                                          ),
                                        ),
                                      ),
                                      Text(
                                        '${current.toInt()}/${target.toInt()}',
                                        style: const TextStyle(fontSize: 12.5, color: Obsidian.inkSecondary, fontFeatures: Obsidian.mono),
                                      ),
                                      PopupMenuButton<String>(
                                        icon: const Icon(Icons.more_vert_rounded, size: 17, color: Obsidian.inkMuted),
                                        onSelected: (v) {
                                          if (v == 'delete') {
                                            _deleteGoal(id);
                                          } else {
                                            _patchGoal(id, {'horizon': v});
                                          }
                                        },
                                        itemBuilder: (_) => const [
                                          PopupMenuItem(value: 'short', child: Text('Move to Now')),
                                          PopupMenuItem(value: 'long', child: Text('Move to Long-term')),
                                          PopupMenuItem(value: 'not_now', child: Text('Move to Someday')),
                                          PopupMenuItem(value: 'delete', child: Text('Delete')),
                                        ],
                                      ),
                                    ],
                                  ),
                                  Padding(
                                    padding: const EdgeInsets.only(right: 10),
                                    child: ThinBar(value: ratio, color: done ? Obsidian.mint : Obsidian.accent),
                                  ),
                                  const SizedBox(height: 10),
                                  Padding(
                                    padding: const EdgeInsets.only(right: 8),
                                    child: Row(
                                      children: [
                                        Text(
                                          [
                                            '${g['category']}',
                                            if (_tab == 'all') _horizonLabels['${g['horizon']}'] ?? 'Now',
                                            if (unit.isNotEmpty) unit,
                                          ].join(' · '),
                                          style: const TextStyle(fontSize: 11.5, color: Obsidian.inkMuted),
                                        ),
                                        const Spacer(),
                                        _StepperBtn(
                                          label: '−',
                                          enabled: current > 0,
                                          onTap: () => _patchGoal(id, {'current': current - 1}),
                                        ),
                                        const SizedBox(width: 6),
                                        _StepperBtn(
                                          label: '+',
                                          enabled: !done,
                                          primary: true,
                                          onTap: () => _patchGoal(id, {'current': current + 1}),
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                            );
                          }).toList(),
                        ),
                    ],
                  ),
                ),
    );
  }
}

class _StepperBtn extends StatelessWidget {
  final String label;
  final bool enabled;
  final bool primary;
  final VoidCallback onTap;

  const _StepperBtn({required this.label, required this.enabled, this.primary = false, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: enabled ? onTap : null,
      child: Container(
        width: 30,
        height: 26,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(6),
          color: !enabled
              ? Obsidian.surfaceRaised.withValues(alpha: 0.4)
              : primary
                  ? Obsidian.ink
                  : Obsidian.surfaceRaised,
          border: primary ? null : Border.all(color: Obsidian.hairlineStrong, width: 0.7),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 15,
            fontWeight: FontWeight.w600,
            color: !enabled
                ? Obsidian.inkMuted.withValues(alpha: 0.4)
                : primary
                    ? Obsidian.bg
                    : Obsidian.ink,
          ),
        ),
      ),
    );
  }
}
