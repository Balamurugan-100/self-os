import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../api/api_client.dart';
import '../theme.dart';

class InsightsScreen extends StatefulWidget {
  final ApiClient api;
  final bool active;
  final void Function(int tabIndex) onJumpTab;
  final VoidCallback onOpenGoals;
  final VoidCallback onOpenLearning;
  final VoidCallback onUnauthorized;

  const InsightsScreen({
    super.key,
    this.active = true,
    required this.api,
    required this.onJumpTab,
    required this.onOpenGoals,
    required this.onOpenLearning,
    required this.onUnauthorized,
  });

  @override
  State<InsightsScreen> createState() => _InsightsScreenState();
}

class _InsightsScreenState extends State<InsightsScreen> {
  Map<String, dynamic>? _data;
  bool _loading = true;
  bool _hideFinance = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(InsightsScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.active && !oldWidget.active) _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = _data == null;
      _error = null;
    });
    try {
      final today = toDateKey(DateTime.now());
      final res = await widget.api.get('/api/dashboard?today=$today');
      if (mounted) setState(() => _data = Map<String, dynamic>.from(res as Map));
    } on UnauthorizedException {
      widget.onUnauthorized();
    } catch (e) {
      if (mounted) setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              DateFormat('EEEE, d MMM').format(DateTime.now()).toUpperCase(),
              style: const TextStyle(
                fontSize: 10.5,
                fontWeight: FontWeight.w600,
                letterSpacing: 1.0,
                color: Obsidian.inkMuted,
              ),
            ),
            const Text('Today'),
          ],
        ),
        toolbarHeight: 64,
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
          IconButton(
            tooltip: 'Refresh',
            onPressed: _load,
            icon: const Icon(Icons.refresh_rounded, size: 19, color: Obsidian.inkSecondary),
          ),
          const SizedBox(width: 4),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator(strokeWidth: 2, color: Obsidian.inkSecondary))
          : _error != null
              ? ObsidianEmpty(
                  icon: Icons.cloud_off_rounded,
                  title: 'Unable to sync',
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
    final tasks = Map<String, dynamic>.from((data['tasks'] ?? {}) as Map);
    final focus = Map<String, dynamic>.from((data['focus'] ?? {}) as Map);
    final habits = Map<String, dynamic>.from((data['habits'] ?? {}) as Map);
    final goals = Map<String, dynamic>.from((data['goals'] ?? {}) as Map);
    final learning = Map<String, dynamic>.from((data['learning'] ?? {}) as Map);
    final finance = Map<String, dynamic>.from((data['finance'] ?? {}) as Map);

    final dueTodayCount = (tasks['dueTodayCount'] as num?)?.toInt() ?? 0;
    final overdueCount = (tasks['overdueCount'] as num?)?.toInt() ?? 0;
    final topDue = (tasks['topDue'] as List?) ?? [];

    final todayMins = (focus['todayMinutes'] as num?)?.toInt() ?? 0;
    final weekMins = (focus['weekMinutes'] as num?)?.toInt() ?? 0;

    final habitsTotal = (habits['total'] as num?)?.toInt() ?? 0;
    final habitsDone = (habits['doneToday'] as num?)?.toInt() ?? 0;
    final habitRatio = habitsTotal > 0 ? habitsDone / habitsTotal : 0.0;
    final habitItems = (habits['items'] as List?) ?? [];

    final nowGoals = (goals['now'] as List?) ?? [];
    final goalsAchieved = (goals['achieved'] as num?)?.toInt() ?? 0;
    final goalsTotal = (goals['total'] as num?)?.toInt() ?? 0;

    final topics = (learning['topics'] as num?)?.toInt() ?? 0;
    final totalBlocks = (learning['totalBlocks'] as num?)?.toInt() ?? 0;
    final learnedBlocks = (learning['learnedBlocks'] as num?)?.toInt() ?? 0;
    final learnRatio = totalBlocks > 0 ? learnedBlocks / totalBlocks : 0.0;

    final netWorth = (finance['netWorth'] as num?) ?? 0;
    final recurring = (finance['monthlyRecurring'] as num?) ?? 0;
    final monthIncome = (finance['monthIncome'] as num?) ?? 0;
    final monthExpense = (finance['monthExpense'] as num?) ?? 0;

    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
      children: [
        // Hero Strip: Habit Ring + Key Numbers
        Container(
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(
            color: Obsidian.surface,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: Obsidian.hairline, width: 0.7),
          ),
          child: Row(
            children: [
              GestureDetector(
                onTap: () => widget.onJumpTab(2),
                child: RingGauge(
                  progress: habitRatio,
                  size: 74,
                  strokeWidth: 5,
                  color: Obsidian.mint,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        '$habitsDone/$habitsTotal',
                        style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700, fontFeatures: Obsidian.mono),
                      ),
                      const Text('habits', style: TextStyle(fontSize: 9.5, color: Obsidian.inkMuted)),
                    ],
                  ),
                ),
              ),
              const SizedBox(width: 20),
              Expanded(
                child: Column(
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: _Stat(
                            label: 'DUE',
                            value: '$dueTodayCount',
                            accent: overdueCount > 0 ? Obsidian.coral : Obsidian.ink,
                            onTap: () => widget.onJumpTab(1),
                          ),
                        ),
                        Expanded(
                          child: _Stat(
                            label: 'FOCUS',
                            value: formatMinutes(todayMins),
                            sub: '${formatMinutes(weekMins)} / 7d',
                            onTap: () => widget.onJumpTab(1),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    const Divider(height: 0.5, color: Obsidian.hairline),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Expanded(
                          child: _Stat(
                            label: 'NET WORTH',
                            value: formatInr(netWorth, hidden: _hideFinance, compact: true),
                            onTap: () => widget.onJumpTab(3),
                          ),
                        ),
                        Expanded(
                          child: _Stat(
                            label: 'RECURRING',
                            value: formatInr(recurring, hidden: _hideFinance, compact: true),
                            accent: Obsidian.inkSecondary,
                            onTap: () => widget.onJumpTab(3),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),

        const SizedBox(height: 24),

        // Tasks Due
        SectionLabel(
          label: 'Focus Today',
          actionLabel: 'Open',
          onAction: () => widget.onJumpTab(1),
        ),
        ObsidianGroup(
          children: topDue.isEmpty
              ? const [
                  Padding(
                    padding: EdgeInsets.all(16),
                    child: Text('Clear schedule.', style: TextStyle(fontSize: 13.5, color: Obsidian.inkMuted)),
                  ),
                ]
              : topDue.map((raw) {
                  final t = Map<String, dynamic>.from(raw as Map);
                  final overdue = t['overdue'] == true;
                  return Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 13),
                    child: Row(
                      children: [
                        Container(
                          width: 7,
                          height: 7,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: overdue ? Obsidian.coral : priorityDotColor('${t['priority']}'),
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Text(
                            '${t['title']}',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500),
                          ),
                        ),
                        Text(
                          overdue ? 'overdue' : '${t['priority']}',
                          style: TextStyle(
                            fontSize: 11.5,
                            color: overdue ? Obsidian.coral : Obsidian.inkMuted,
                            fontWeight: overdue ? FontWeight.w600 : FontWeight.w400,
                          ),
                        ),
                      ],
                    ),
                  );
                }).toList(),
        ),

        const SizedBox(height: 24),

        // Habits
        SectionLabel(
          label: 'Habits',
          actionLabel: 'Open',
          onAction: () => widget.onJumpTab(2),
        ),
        ObsidianGroup(
          children: habitItems.isEmpty
              ? const [
                  Padding(
                    padding: EdgeInsets.all(16),
                    child: Text('No habits added yet.', style: TextStyle(fontSize: 13.5, color: Obsidian.inkMuted)),
                  ),
                ]
              : habitItems.map((raw) {
                  final h = Map<String, dynamic>.from(raw as Map);
                  final done = h['doneToday'] == true;
                  return Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                    child: Row(
                      children: [
                        Icon(
                          done ? Icons.check_circle_rounded : Icons.circle_outlined,
                          size: 16,
                          color: done ? Obsidian.mint : Obsidian.inkMuted,
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Text(
                            '${h['name']}',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              fontSize: 14,
                              color: done ? Obsidian.inkMuted : Obsidian.ink,
                              decoration: done ? TextDecoration.lineThrough : null,
                            ),
                          ),
                        ),
                        Text(
                          done ? 'done' : 'pending',
                          style: TextStyle(
                            fontSize: 11.5,
                            color: done ? Obsidian.mint : Obsidian.inkMuted,
                          ),
                        ),
                      ],
                    ),
                  );
                }).toList(),
        ),

        const SizedBox(height: 24),

        // Now Goals
        SectionLabel(
          label: 'Goals · $goalsAchieved/$goalsTotal done',
          actionLabel: 'Open',
          onAction: widget.onOpenGoals,
        ),
        ObsidianGroup(
          children: nowGoals.isEmpty
              ? const [
                  Padding(
                    padding: EdgeInsets.all(16),
                    child: Text('No active goals.', style: TextStyle(fontSize: 13.5, color: Obsidian.inkMuted)),
                  ),
                ]
              : nowGoals.map((raw) {
                  final g = Map<String, dynamic>.from(raw as Map);
                  final target = (g['target'] as num?)?.toDouble() ?? 1;
                  final current = (g['current'] as num?)?.toDouble() ?? 0;
                  final unit = '${g['unit'] ?? ''}';
                  return Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Expanded(
                              child: Text(
                                '${g['title']}',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500),
                              ),
                            ),
                            Text(
                              '${current.toInt()}/${target.toInt()}${unit.isNotEmpty ? ' $unit' : ''}',
                              style: const TextStyle(fontSize: 12, color: Obsidian.inkMuted, fontFeatures: Obsidian.mono),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        ThinBar(value: target > 0 ? current / target : 0, color: Obsidian.accent),
                      ],
                    ),
                  );
                }).toList(),
        ),

        const SizedBox(height: 24),

        // Learning + Cash flow
        SectionLabel(
          label: 'Pulse',
          actionLabel: 'Learning',
          onAction: widget.onOpenLearning,
        ),
        ObsidianGroup(
          children: [
            Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text('Concept mastery', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w500)),
                      Text(
                        '$learnedBlocks/$totalBlocks · $topics topics',
                        style: const TextStyle(fontSize: 12, color: Obsidian.inkMuted, fontFeatures: Obsidian.mono),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  ThinBar(value: learnRatio, color: Obsidian.ink),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
              child: Row(
                children: [
                  Expanded(
                    child: _Stat(
                      label: 'MONTH IN',
                      value: formatInr(monthIncome, hidden: _hideFinance, compact: true),
                      accent: Obsidian.mint,
                    ),
                  ),
                  Expanded(
                    child: _Stat(
                      label: 'MONTH OUT',
                      value: formatInr(monthExpense, hidden: _hideFinance, compact: true),
                      accent: Obsidian.coral,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ],
    );
  }
}

class _Stat extends StatelessWidget {
  final String label;
  final String value;
  final String? sub;
  final Color? accent;
  final VoidCallback? onTap;

  const _Stat({required this.label, required this.value, this.sub, this.accent, this.onTap});

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: onTap,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: const TextStyle(
              fontSize: 10,
              fontWeight: FontWeight.w600,
              letterSpacing: 0.7,
              color: Obsidian.inkMuted,
            ),
          ),
          const SizedBox(height: 3),
          Text(
            value,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.w700,
              letterSpacing: -0.4,
              color: accent ?? Obsidian.ink,
              fontFeatures: Obsidian.mono,
            ),
          ),
          if (sub != null)
            Text(sub!, style: const TextStyle(fontSize: 10.5, color: Obsidian.inkMuted)),
        ],
      ),
    );
  }
}
