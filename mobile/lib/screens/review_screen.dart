import 'package:flutter/material.dart';
import '../api/api_client.dart';
import '../theme.dart';

class ReviewScreen extends StatefulWidget {
  final ApiClient api;
  final VoidCallback onUnauthorized;

  const ReviewScreen({super.key, required this.api, required this.onUnauthorized});

  @override
  State<ReviewScreen> createState() => _ReviewScreenState();
}

class _ReviewScreenState extends State<ReviewScreen> {
  Map<String, dynamic>? _data;
  bool _loading = true;
  bool _hideFinance = true;
  bool _carrying = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = _data == null;
      _error = null;
    });
    try {
      final res = await widget.api.get('/api/review?today=${toDateKey(DateTime.now())}');
      if (mounted) setState(() => _data = Map<String, dynamic>.from(res as Map));
    } on UnauthorizedException {
      widget.onUnauthorized();
    } catch (e) {
      if (mounted) setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _carryForward() async {
    if (_carrying) return;
    setState(() => _carrying = true);
    try {
      final res = await widget.api.post('/api/review', {'today': toDateKey(DateTime.now())});
      final count = ((res as Map)['carriedForward'] as num?)?.toInt() ?? 0;
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Carried forward $count tasks to today')),
        );
      }
      await _load();
    } on UnauthorizedException {
      widget.onUnauthorized();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Could not carry forward: $e')),
        );
      }
    } finally {
      if (mounted) setState(() => _carrying = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Weekly Review'),
        actions: [
          IconButton(
            tooltip: _hideFinance ? 'Show amounts' : 'Hide amounts',
            onPressed: () => setState(() => _hideFinance = !_hideFinance),
            icon: Icon(
              _hideFinance ? Icons.visibility_off_outlined : Icons.visibility_outlined,
              size: 19,
              color: Obsidian.inkSecondary,
            ),
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator(strokeWidth: 2, color: Obsidian.inkSecondary))
          : _error != null
              ? ObsidianEmpty(
                  icon: Icons.cloud_off_rounded,
                  title: 'Unable to load review',
                  subtitle: _error!,
                  actionLabel: 'Retry',
                  onAction: _load,
                )
              : RefreshIndicator(
                  color: Obsidian.ink,
                  backgroundColor: Obsidian.surface,
                  onRefresh: _load,
                  child: _buildBody(),
                ),
    );
  }

  Widget _buildBody() {
    final data = _data ?? {};
    final range = Map<String, dynamic>.from((data['range'] ?? {}) as Map);
    final focus = Map<String, dynamic>.from((data['focus'] ?? {}) as Map);
    final tasks = Map<String, dynamic>.from((data['tasks'] ?? {}) as Map);
    final habits = Map<String, dynamic>.from((data['habits'] ?? {}) as Map);
    final finance = Map<String, dynamic>.from((data['finance'] ?? {}) as Map);
    final overdue = (tasks['overdue'] as List?) ?? [];
    final topCats = (finance['topCategories'] as List?) ?? [];

    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
      children: [
        Text(
          '${range['start'] ?? ''} → ${range['end'] ?? ''}',
          style: const TextStyle(fontSize: 11.5, color: Obsidian.inkMuted, fontFeatures: Obsidian.mono),
        ),
        const SizedBox(height: 14),
        ObsidianGroup(
          children: [
            Padding(
              padding: const EdgeInsets.all(16),
              child: Row(
                children: [
                  Expanded(
                    child: _Metric(
                      label: 'FOCUS',
                      value: formatMinutes((focus['thisWeek'] as num?)?.toInt() ?? 0),
                      sub: _deltaText(focus['deltaPct'] as num?, '%'),
                    ),
                  ),
                  Expanded(
                    child: _Metric(
                      label: 'TASKS DONE',
                      value: '${tasks['completedThisWeek'] ?? 0}',
                      sub: _deltaText(tasks['deltaPct'] as num?, '%'),
                    ),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(16),
              child: Row(
                children: [
                  Expanded(
                    child: _Metric(
                      label: 'HABIT RATE',
                      value: '${habits['rateThisWeek'] ?? 0}%',
                      sub: _deltaText(habits['deltaPts'] as num?, ' pts'),
                    ),
                  ),
                  Expanded(
                    child: _Metric(
                      label: 'WEEK SPEND',
                      value: formatInr((finance['expenseThisWeek'] as num?) ?? 0, hidden: _hideFinance, compact: true),
                      sub: _deltaText(finance['expenseDeltaPct'] as num?, '%'),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
        const SizedBox(height: 22),
        SectionLabel(
          label: 'Overdue (${overdue.length})',
          actionLabel: overdue.isEmpty ? null : (_carrying ? 'Moving...' : 'Carry to Today'),
          onAction: overdue.isEmpty || _carrying ? null : _carryForward,
        ),
        ObsidianGroup(
          children: overdue.isEmpty
              ? const [
                  Padding(
                    padding: EdgeInsets.all(16),
                    child: Text('Inbox zero — no overdue tasks!', style: TextStyle(fontSize: 13, color: Obsidian.mint)),
                  ),
                ]
              : overdue.map((raw) {
                  final t = Map<String, dynamic>.from(raw as Map);
                  return Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                    child: Row(
                      children: [
                        Expanded(child: Text('${t['title']}', style: const TextStyle(fontSize: 13.5))),
                        Text('${t['due']}', style: const TextStyle(fontSize: 11.5, color: Obsidian.coral)),
                      ],
                    ),
                  );
                }).toList(),
        ),
        if (topCats.isNotEmpty) ...[
          const SizedBox(height: 22),
          const SectionLabel(label: 'Top Spend Categories'),
          ObsidianGroup(
            children: topCats.map((raw) {
              final c = Map<String, dynamic>.from(raw as Map);
              final pct = (c['pct'] as num?)?.toDouble() ?? 0;
              return Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text('${c['category']}', style: const TextStyle(fontSize: 13)),
                        Text(
                          '${formatInr((c['amount'] as num?) ?? 0, hidden: _hideFinance, compact: true)} · ${pct.toInt()}%',
                          style: const TextStyle(fontSize: 11.5, color: Obsidian.inkMuted, fontFeatures: Obsidian.mono),
                        ),
                      ],
                    ),
                    const SizedBox(height: 6),
                    ThinBar(value: pct / 100.0, color: Obsidian.coral),
                  ],
                ),
              );
            }).toList(),
          ),
        ],
      ],
    );
  }

  String _deltaText(num? delta, String suffix) {
    if (delta == null || delta == 0) return 'vs last wk';
    final sign = delta > 0 ? '+' : '';
    return '$sign$delta$suffix vs last wk';
  }
}

class _Metric extends StatelessWidget {
  final String label;
  final String value;
  final String sub;

  const _Metric({required this.label, required this.value, required this.sub});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w600, letterSpacing: 0.7, color: Obsidian.inkMuted),
        ),
        const SizedBox(height: 4),
        Text(value, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700, fontFeatures: Obsidian.mono)),
        const SizedBox(height: 2),
        Text(sub, style: const TextStyle(fontSize: 11, color: Obsidian.inkSecondary)),
      ],
    );
  }
}
