import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../api/api_client.dart';
import '../theme.dart';

class HabitsScreen extends StatefulWidget {
  final ApiClient api;
  final VoidCallback onUnauthorized;

  const HabitsScreen({super.key, required this.api, required this.onUnauthorized});

  @override
  State<HabitsScreen> createState() => _HabitsScreenState();
}

class _HabitsScreenState extends State<HabitsScreen> {
  List<Map<String, dynamic>> _habits = [];
  bool _loading = true;
  String? _error;
  String _view = 'list';
  late DateTime _calMonth;
  String _selectedHabitId = 'all';
  late String _selectedDate;

  @override
  void initState() {
    super.initState();
    final now = DateTime.now();
    _calMonth = DateTime(now.year, now.month, 1);
    _selectedDate = toDateKey(now);
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = _habits.isEmpty;
      _error = null;
    });
    try {
      final res = await widget.api.get('/api/habits');
      if (mounted) {
        setState(() {
          _habits = (res as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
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

  List<String> _datesOf(Map<String, dynamic> h) =>
      ((h['completedDates'] as List?) ?? []).map((e) => '$e').toList();

  DateTime _weekStart(DateTime d) => DateTime(d.year, d.month, d.day - ((d.weekday - 1) % 7));

  int _countInRange(List<String> dates, DateTime start, DateTime end) {
    final s = toDateKey(start);
    final e = toDateKey(end);
    return dates.where((d) => d.compareTo(s) >= 0 && d.compareTo(e) <= 0).length;
  }

  String _formatGoal(Map<String, dynamic> h) {
    final freq = '${h['frequency'] ?? 'daily'}';
    final count = (h['goalCount'] as num?)?.toInt() ?? 1;
    if (freq == 'per_week') return '${count}d/wk';
    if (freq == 'per_month') return '${count}d/mo';
    if (freq == 'every_n_days') return 'every ${count}d';
    return 'daily';
  }

  String? _periodProgress(Map<String, dynamic> h) {
    final today = DateTime.now();
    final freq = '${h['frequency'] ?? 'daily'}';
    final goal = (h['goalCount'] as num?)?.toInt() ?? 1;
    final dates = _datesOf(h);
    if (freq == 'per_week') {
      final start = _weekStart(today);
      return '${_countInRange(dates, start, start.add(const Duration(days: 6)))}/$goal wk';
    }
    if (freq == 'per_month') {
      return '${_countInRange(dates, DateTime(today.year, today.month, 1), DateTime(today.year, today.month + 1, 0))}/$goal mo';
    }
    return null;
  }

  String _streakLabel(Map<String, dynamic> h) {
    final today = DateTime.now();
    final freq = '${h['frequency'] ?? 'daily'}';
    final goal = (h['goalCount'] as num?)?.toInt() ?? 1;
    final dates = _datesOf(h);

    if (freq == 'per_week') {
      var ws = _weekStart(today);
      if (_countInRange(dates, ws, ws.add(const Duration(days: 6))) < goal) {
        ws = ws.subtract(const Duration(days: 7));
      }
      var streak = 0;
      while (_countInRange(dates, ws, ws.add(const Duration(days: 6))) >= goal) {
        streak++;
        ws = ws.subtract(const Duration(days: 7));
      }
      return '${streak}w';
    }
    if (freq == 'per_month') {
      var y = today.year;
      var m = today.month;
      int cnt(int yr, int mo) => _countInRange(dates, DateTime(yr, mo, 1), DateTime(yr, mo + 1, 0));
      if (cnt(y, m) < goal) {
        m--;
        if (m < 1) { m = 12; y--; }
      }
      var streak = 0;
      while (cnt(y, m) >= goal) {
        streak++;
        m--;
        if (m < 1) { m = 12; y--; }
      }
      return '${streak}m';
    }
    final set = dates.toSet();
    var cursor = DateTime(today.year, today.month, today.day);
    if (!set.contains(toDateKey(cursor))) cursor = cursor.subtract(const Duration(days: 1));
    var streak = 0;
    while (set.contains(toDateKey(cursor))) {
      streak++;
      cursor = cursor.subtract(const Duration(days: 1));
    }
    return '${streak}d';
  }

  Future<void> _toggleDate(String habitId, String dateKey) async {
    setState(() {
      _habits = _habits.map((h) {
        if ('${h['id']}' != habitId) return h;
        final dates = _datesOf(h);
        if (dates.contains(dateKey)) {
          dates.remove(dateKey);
        } else {
          dates.add(dateKey);
        }
        return {...h, 'completedDates': dates};
      }).toList();
    });
    try {
      final res = await widget.api.post('/api/habits/$habitId/toggle', {'date': dateKey});
      if (mounted && res is Map) {
        setState(() {
          _habits = _habits.map((h) => '${h['id']}' == habitId ? {...h, 'completedDates': res['completedDates']} : h).toList();
        });
      }
    } catch (e) {
      await _load();
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    }
  }

  Future<void> _deleteHabit(String id) async {
    try {
      await widget.api.delete('/api/habits/$id');
      if (mounted) {
        setState(() {
          _habits.removeWhere((h) => '${h['id']}' == id);
          if (_selectedHabitId == id) _selectedHabitId = 'all';
        });
      }
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    }
  }

  Future<void> _showAddHabitSheet() async {
    final nameCtrl = TextEditingController();
    final goalCtrl = TextEditingController(text: '3');
    final targetCtrl = TextEditingController();
    String category = 'Health';
    String frequency = 'daily';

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
              const Text('New habit', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w600)),
              const SizedBox(height: 14),
              TextField(controller: nameCtrl, autofocus: true, decoration: const InputDecoration(hintText: 'Habit name (e.g., Gym, Water)')),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      initialValue: category,
                      decoration: const InputDecoration(labelText: 'Category'),
                      items: const ['Health', 'Fitness', 'Mindfulness', 'Productivity', 'Learning', 'Personal', 'Other']
                          .map((c) => DropdownMenuItem(value: c, child: Text(c)))
                          .toList(),
                      onChanged: (v) => setSheet(() => category = v ?? 'Health'),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      initialValue: frequency,
                      decoration: const InputDecoration(labelText: 'Goal'),
                      items: const [
                        DropdownMenuItem(value: 'daily', child: Text('Every day')),
                        DropdownMenuItem(value: 'per_week', child: Text('Days / week')),
                        DropdownMenuItem(value: 'per_month', child: Text('Days / month')),
                        DropdownMenuItem(value: 'every_n_days', child: Text('Every X days')),
                      ],
                      onChanged: (v) => setSheet(() => frequency = v ?? 'daily'),
                    ),
                  ),
                ],
              ),
              if (frequency != 'daily') ...[
                const SizedBox(height: 12),
                TextField(
                  controller: goalCtrl,
                  keyboardType: TextInputType.number,
                  decoration: InputDecoration(
                    labelText: frequency == 'per_week'
                        ? 'Days per week (1–7)'
                        : frequency == 'per_month'
                            ? 'Days per month (1–31)'
                            : 'Interval (days)',
                  ),
                ),
              ],
              const SizedBox(height: 12),
              TextField(controller: targetCtrl, decoration: const InputDecoration(hintText: 'Note (optional, e.g., 45 min)')),
              const SizedBox(height: 18),
              FilledButton(
                onPressed: () async {
                  final name = nameCtrl.text.trim();
                  if (name.isEmpty) return;
                  Navigator.pop(ctx);
                  try {
                    final created = await widget.api.post('/api/habits', {
                      'name': name,
                      'category': category,
                      'frequency': frequency,
                      'goalCount': frequency == 'daily' ? 1 : (int.tryParse(goalCtrl.text) ?? 3),
                      'target': targetCtrl.text.trim(),
                    });
                    if (mounted) setState(() => _habits.insert(0, Map<String, dynamic>.from(created as Map)));
                  } catch (e) {
                    if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
                  }
                },
                child: const Text('Save habit'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final todayKey = toDateKey(DateTime.now());
    final doneToday = _habits.where((h) => _datesOf(h).contains(todayKey)).length;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Habits'),
        actions: [
          if (_habits.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(right: 16),
              child: Center(
                child: Text(
                  '$doneToday/${_habits.length} done',
                  style: const TextStyle(fontSize: 12.5, color: Obsidian.mint, fontFeatures: Obsidian.mono),
                ),
              ),
            ),
        ],
      ),
      floatingActionButton: FloatingActionButton(
        onPressed: _showAddHabitSheet,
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
                        items: const [('list', 'Habits'), ('calendar', 'Calendar')],
                        selected: _view,
                        onSelected: (v) => setState(() => _view = v),
                      ),
                      const SizedBox(height: 16),
                      if (_habits.isEmpty)
                        const ObsidianEmpty(
                          icon: Icons.grain_rounded,
                          title: 'No habits yet',
                          subtitle: 'Tap + to track daily or custom-goal streaks.',
                        )
                      else if (_view == 'list')
                        ObsidianGroup(
                          children: _habits.map((h) => _buildHabitRow(h, todayKey)).toList(),
                        )
                      else
                        _buildCalendar(todayKey),
                    ],
                  ),
                ),
    );
  }

  Widget _buildHabitRow(Map<String, dynamic> habit, String todayKey) {
    final id = '${habit['id']}';
    final dates = _datesOf(habit);
    final doneToday = dates.contains(todayKey);
    final period = _periodProgress(habit);
    final today = DateTime.now();
    final last7 = List.generate(7, (i) => today.subtract(Duration(days: 6 - i)));

    return Padding(
      padding: const EdgeInsets.fromLTRB(14, 14, 10, 14),
      child: Column(
        children: [
          Row(
            children: [
              CircleCheck(
                checked: doneToday,
                activeColor: Obsidian.mint,
                onTap: () => _toggleDate(id, todayKey),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${habit['name']}',
                      style: TextStyle(
                        fontSize: 14.5,
                        fontWeight: FontWeight.w500,
                        decoration: doneToday ? TextDecoration.lineThrough : null,
                        color: doneToday ? Obsidian.inkMuted : Obsidian.ink,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Wrap(
                      spacing: 8,
                      children: [
                        Text(_formatGoal(habit), style: const TextStyle(fontSize: 11.5, color: Obsidian.inkMuted)),
                        if (period != null)
                          Text(period, style: const TextStyle(fontSize: 11.5, color: Obsidian.mint, fontFeatures: Obsidian.mono)),
                        Text('🔥 ${_streakLabel(habit)}', style: const TextStyle(fontSize: 11.5, color: Obsidian.inkSecondary, fontFeatures: Obsidian.mono)),
                      ],
                    ),
                  ],
                ),
              ),
              IconButton(
                visualDensity: VisualDensity.compact,
                icon: const Icon(Icons.close_rounded, size: 16, color: Obsidian.inkMuted),
                onPressed: () => _deleteHabit(id),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Padding(
            padding: const EdgeInsets.only(left: 36, right: 6),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: last7.map((d) {
                final key = toDateKey(d);
                final completed = dates.contains(key);
                final isToday = key == todayKey;
                return GestureDetector(
                  onTap: () => _toggleDate(id, key),
                  child: Column(
                    children: [
                      Text(
                        DateFormat.E().format(d).substring(0, 1),
                        style: TextStyle(
                          fontSize: 9.5,
                          color: isToday ? Obsidian.ink : Obsidian.inkMuted,
                          fontWeight: isToday ? FontWeight.w700 : FontWeight.w400,
                        ),
                      ),
                      const SizedBox(height: 5),
                      AnimatedContainer(
                        duration: const Duration(milliseconds: 140),
                        width: 26,
                        height: 26,
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(7),
                          color: completed ? Obsidian.mint : Obsidian.surfaceRaised,
                          border: isToday && !completed
                              ? Border.all(color: Obsidian.hairlineStrong, width: 1)
                              : null,
                        ),
                      ),
                    ],
                  ),
                );
              }).toList(),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildCalendar(String todayKey) {
    final singleHabit = _selectedHabitId == 'all'
        ? null
        : _habits.where((h) => '${h['id']}' == _selectedHabitId).firstOrNull;
    final firstDay = DateTime(_calMonth.year, _calMonth.month, 1);
    final offset = (firstDay.weekday - 1) % 7;
    final daysInMonth = DateTime(_calMonth.year, _calMonth.month + 1, 0).day;
    final cells = <String?>[
      ...List.filled(offset, null),
      ...List.generate(daysInMonth, (i) => toDateKey(DateTime(_calMonth.year, _calMonth.month, i + 1))),
    ];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            IconButton(
              icon: const Icon(Icons.chevron_left_rounded, color: Obsidian.inkSecondary),
              onPressed: () => setState(() => _calMonth = DateTime(_calMonth.year, _calMonth.month - 1, 1)),
            ),
            Expanded(
              child: Text(
                DateFormat.yMMMM().format(_calMonth),
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w600),
              ),
            ),
            IconButton(
              icon: const Icon(Icons.chevron_right_rounded, color: Obsidian.inkSecondary),
              onPressed: () => setState(() => _calMonth = DateTime(_calMonth.year, _calMonth.month + 1, 1)),
            ),
          ],
        ),
        const SizedBox(height: 6),
        DropdownButtonFormField<String>(
          initialValue: singleHabit != null ? _selectedHabitId : 'all',
          decoration: const InputDecoration(labelText: 'Habit filter'),
          items: [
            const DropdownMenuItem(value: 'all', child: Text('All habits')),
            ..._habits.map((h) => DropdownMenuItem(value: '${h['id']}', child: Text('${h['name']}'))),
          ],
          onChanged: (v) => setState(() => _selectedHabitId = v ?? 'all'),
        ),
        const SizedBox(height: 14),
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: Obsidian.surface,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: Obsidian.hairline, width: 0.7),
          ),
          child: Column(
            children: [
              Row(
                children: const ['M', 'T', 'W', 'T', 'F', 'S', 'S']
                    .map((w) => Expanded(
                          child: Center(
                            child: Text(w, style: const TextStyle(fontSize: 11, color: Obsidian.inkMuted, fontWeight: FontWeight.w600)),
                          ),
                        ))
                    .toList(),
              ),
              const SizedBox(height: 10),
              GridView.builder(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: 7,
                  mainAxisSpacing: 6,
                  crossAxisSpacing: 6,
                ),
                itemCount: cells.length,
                itemBuilder: (_, idx) {
                  final key = cells[idx];
                  if (key == null) return const SizedBox.shrink();
                  final dayNum = int.parse(key.substring(8, 10));
                  final isFuture = key.compareTo(todayKey) > 0;
                  final isSelected = key == _selectedDate;
                  final total = singleHabit != null ? 1 : _habits.length;
                  final done = singleHabit != null
                      ? (_datesOf(singleHabit).contains(key) ? 1 : 0)
                      : _habits.where((h) => _datesOf(h).contains(key)).length;
                  final ratio = total > 0 ? done / total : 0.0;

                  return GestureDetector(
                    onTap: isFuture
                        ? null
                        : () {
                            if (singleHabit != null) _toggleDate('${singleHabit['id']}', key);
                            setState(() => _selectedDate = key);
                          },
                    child: Container(
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(8),
                        color: isFuture
                            ? Colors.transparent
                            : ratio == 1
                                ? Obsidian.mint
                                : ratio > 0
                                    ? Obsidian.mint.withValues(alpha: 0.22 + (ratio * 0.35))
                                    : Obsidian.surfaceRaised,
                        border: isSelected ? Border.all(color: Obsidian.ink, width: 1.4) : null,
                      ),
                      child: Text(
                        '$dayNum',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          fontFeatures: Obsidian.mono,
                          color: isFuture
                              ? Obsidian.inkMuted.withValues(alpha: 0.3)
                              : ratio == 1
                                  ? Obsidian.bg
                                  : Obsidian.inkSecondary,
                        ),
                      ),
                    ),
                  );
                },
              ),
            ],
          ),
        ),
        if (singleHabit == null) ...[
          const SizedBox(height: 18),
          SectionLabel(label: DateFormat.MMMEd().format(parseDateKey(_selectedDate))),
          ObsidianGroup(
            children: _habits.map((h) {
              final done = _datesOf(h).contains(_selectedDate);
              return GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: () => _toggleDate('${h['id']}', _selectedDate),
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 13),
                  child: Row(
                    children: [
                      CircleCheck(
                        checked: done,
                        activeColor: Obsidian.mint,
                        onTap: () => _toggleDate('${h['id']}', _selectedDate),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Text(
                          '${h['name']}',
                          style: TextStyle(
                            fontSize: 14,
                            color: done ? Obsidian.inkMuted : Obsidian.ink,
                            decoration: done ? TextDecoration.lineThrough : null,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              );
            }).toList(),
          ),
        ],
      ],
    );
  }
}
