import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:intl/intl.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../api/api_client.dart';
import '../services/notification_service.dart';
import '../state/active_focus.dart';
import '../theme.dart';
import '../widgets/companion_orb.dart';
import 'reminders_screen.dart';

const _checkInPrefsKey = 'selfos_daily_checkins_v1';
const _moods = ['Sharp', 'Calm', 'Fired Up', 'Tired', 'Stressed'];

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
  String? _busyHabitId;
  String? _busyTaskId;
  String? _busyPresetId;
  int? _loggingFocus;

  Map<String, Map<String, dynamic>> _checkIns = {};
  int _energy = 0;
  String _mood = '';
  final _winController = TextEditingController();
  final _tomorrowController = TextEditingController();

  @override
  void initState() {
    super.initState();
    _loadCheckIns();
    _load();
  }

  @override
  void dispose() {
    _winController.dispose();
    _tomorrowController.dispose();
    super.dispose();
  }

  Future<void> _loadCheckIns() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_checkInPrefsKey);
      if (raw == null || raw.isEmpty) return;
      final decoded = Map<String, dynamic>.from(jsonDecode(raw) as Map);
      final mapped = decoded.map(
        (k, v) => MapEntry(k, Map<String, dynamic>.from(v as Map)),
      );
      final today = mapped[toDateKey(DateTime.now())];
      if (!mounted) return;
      setState(() {
        _checkIns = mapped;
        if (today != null) {
          _energy = (today['energy'] as num?)?.toInt() ?? 0;
          _mood = '${today['mood'] ?? ''}';
          _winController.text = '${today['win'] ?? ''}';
          _tomorrowController.text = '${today['tomorrow'] ?? ''}';
        }
      });
    } catch (_) {}
  }

  Future<void> _saveCheckIn() async {
    final key = toDateKey(DateTime.now());
    final entry = {
      'energy': _energy,
      'mood': _mood,
      'win': _winController.text.trim(),
      'tomorrow': _tomorrowController.text.trim(),
    };
    setState(() => _checkIns[key] = entry);
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_checkInPrefsKey, jsonEncode(_checkIns));
    } catch (_) {}
  }

  Future<void> _quickLogFocus(int minutes) async {
    if (_loggingFocus != null) return;
    setState(() => _loggingFocus = minutes);
    try {
      await widget.api.post('/api/time', {
        'title': 'Focus block (${minutes}m)',
        'category': 'work',
        'durationMinutes': minutes,
      });
      await _load(silent: true);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Logged +${minutes}m focus')),
        );
      }
    } on UnauthorizedException {
      widget.onUnauthorized();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Could not log focus: $e')),
        );
      }
    } finally {
      if (mounted) setState(() => _loggingFocus = null);
    }
  }

  Future<void> _quickLogPreset(Map<String, dynamic> preset) async {
    final id = '${preset['id']}';
    if (_busyPresetId != null) return;
    setState(() => _busyPresetId = id);
    try {
      await widget.api.post('/api/finance', {
        'kind': 'transaction',
        'type': '${preset['type']}' == 'income' ? 'income' : 'expense',
        'category': '${preset['category'] ?? 'Other'}',
        'amount': (preset['amount'] as num?)?.toDouble() ?? 0,
        'source': '${preset['source'] ?? ''}',
        'description': '${preset['label'] ?? ''}',
      });
      await _load(silent: true);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Logged ${preset['label']}')),
        );
      }
    } on UnauthorizedException {
      widget.onUnauthorized();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Could not log preset: $e')),
        );
      }
    } finally {
      if (mounted) setState(() => _busyPresetId = null);
    }
  }

  Future<void> _copyDailySummary() async {
    final data = _data;
    if (data == null) return;
    final todayKey = toDateKey(DateTime.now());
    final summary = Map<String, dynamic>.from((data['summary'] ?? {}) as Map);
    final tasks = Map<String, dynamic>.from((data['tasks'] ?? {}) as Map);
    final focus = Map<String, dynamic>.from((data['focus'] ?? {}) as Map);
    final habits = Map<String, dynamic>.from((data['habits'] ?? {}) as Map);
    final lines = [
      '## SelfOS Daily Summary — $todayKey',
      '- **Day Score:** ${summary['dayScore'] ?? 0}/100',
      '- **Tasks:** ${summary['completedTasksToday'] ?? 0} done · ${tasks['dueTodayCount'] ?? 0} due (${tasks['overdueCount'] ?? 0} overdue)',
      '- **Focus:** ${formatMinutes((focus['todayMinutes'] as num?)?.toInt() ?? 0)} today · ${formatMinutes((focus['weekMinutes'] as num?)?.toInt() ?? 0)} last 7d',
      '- **Habits:** ${habits['doneToday'] ?? 0}/${habits['total'] ?? 0}',
      if (_mood.isNotEmpty || _energy > 0)
        '- **Check-in:** ${_mood.isEmpty ? '—' : _mood} · Energy ${_energy > 0 ? _energy : '—'}/5',
      if (_winController.text.trim().isNotEmpty) '- **Win:** ${_winController.text.trim()}',
      if (_tomorrowController.text.trim().isNotEmpty) '- **Tomorrow #1:** ${_tomorrowController.text.trim()}',
    ];
    await Clipboard.setData(ClipboardData(text: lines.join('\n')));
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Daily summary copied to clipboard')),
      );
    }
  }

  @override
  void didUpdateWidget(InsightsScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.active && !oldWidget.active) _load();
  }

  String _greeting() {
    final h = DateTime.now().hour;
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  }

  Future<void> _load({bool silent = false}) async {
    if (!silent) {
      setState(() {
        _loading = _data == null;
        _error = null;
      });
    }
    try {
      final today = toDateKey(DateTime.now());
      final res = await widget.api.get('/api/dashboard?today=$today');
      if (mounted) {
        final next = Map<String, dynamic>.from(res as Map);
        final fin = Map<String, dynamic>.from((next['finance'] ?? {}) as Map);
        final hasTxToday = ((fin['todayExpense'] as num?) ?? 0) > 0 || ((fin['todayIncome'] as num?) ?? 0) > 0;
        NotificationService.instance.syncDailyTransactionReminder(hasTransactionToday: hasTxToday);

        final tks = Map<String, dynamic>.from((next['tasks'] ?? {}) as Map);
        final hbs = Map<String, dynamic>.from((next['habits'] ?? {}) as Map);
        final bills = ((fin['upcomingRecurring'] as List?) ?? [])
            .map((e) => Map<String, dynamic>.from(e as Map))
            .where((b) => ((b['daysUntil'] as num?)?.toInt() ?? 99) <= 2)
            .toList();
        final totalHabits = (hbs['total'] as num?)?.toInt() ?? 0;
        final doneHabits = (hbs['doneToday'] as num?)?.toInt() ?? 0;
        NotificationService.instance.syncSmartStateAlerts(
          overdueCount: (tks['overdueCount'] as num?)?.toInt() ?? 0,
          pendingHabits: (totalHabits - doneHabits).clamp(0, totalHabits),
          totalHabits: totalHabits,
          upcomingBillsSoon: bills.length,
          nextBillName: bills.isNotEmpty ? '${bills.first['name'] ?? ''}' : null,
        );
        setState(() {
          _data = next;
          _error = null;
        });
      }
    } on UnauthorizedException {
      widget.onUnauthorized();
    } catch (e) {
      if (mounted && _data == null) setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _completeTask(String id) async {
    if (_busyTaskId != null) return;
    setState(() => _busyTaskId = id);
    try {
      await widget.api.patch('/api/tasks/$id', {'completed': true});
      await _load(silent: true);
    } on UnauthorizedException {
      widget.onUnauthorized();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Could not complete task: $e')),
        );
      }
    } finally {
      if (mounted) setState(() => _busyTaskId = null);
    }
  }

  Future<void> _toggleHabit(String id) async {
    if (_busyHabitId != null) return;
    setState(() => _busyHabitId = id);
    try {
      await widget.api.post('/api/habits/$id/toggle', {'date': toDateKey(DateTime.now())});
      await _load(silent: true);
    } on UnauthorizedException {
      widget.onUnauthorized();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Could not toggle habit: $e')),
        );
      }
    } finally {
      if (mounted) setState(() => _busyHabitId = null);
    }
  }

  void _navigateForHref(String href) {
    switch (href) {
      case '/tasks':
        widget.onJumpTab(1);
        break;
      case '/habits':
        widget.onJumpTab(2);
        break;
      case '/finance':
        widget.onJumpTab(3);
        break;
      case '/goals':
        widget.onOpenGoals();
        break;
      case '/learning':
        widget.onOpenLearning();
        break;
      default:
        break;
    }
  }

  Future<void> _showQuickAddSheet() async {
    final controller = TextEditingController();
    String priority = 'medium';
    bool saving = false;

    final created = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Obsidian.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) => Padding(
          padding: EdgeInsets.fromLTRB(20, 20, 20, MediaQuery.of(ctx).viewInsets.bottom + 20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Quick Task for Today',
                style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: controller,
                autofocus: true,
                textInputAction: TextInputAction.done,
                decoration: const InputDecoration(hintText: 'What needs to get done?'),
              ),
              const SizedBox(height: 12),
              Row(
                children: ['low', 'medium', 'high', 'urgent'].map((p) {
                  final selected = priority == p;
                  return Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ChoiceChip(
                      label: Text(p, style: const TextStyle(fontSize: 12)),
                      selected: selected,
                      onSelected: (_) => setSheetState(() => priority = p),
                    ),
                  );
                }).toList(),
              ),
              const SizedBox(height: 16),
              SizedBox(
                width: double.infinity,
                child: FilledButton(
                  onPressed: saving
                      ? null
                      : () async {
                          final title = controller.text.trim();
                          if (title.isEmpty) return;
                          setSheetState(() => saving = true);
                          try {
                            await widget.api.post('/api/tasks', {
                              'title': title,
                              'priority': priority,
                              'due': toDateKey(DateTime.now()),
                            });
                            if (ctx.mounted) Navigator.pop(ctx, true);
                          } on UnauthorizedException {
                            if (ctx.mounted) Navigator.pop(ctx, false);
                            widget.onUnauthorized();
                          } catch (_) {
                            setSheetState(() => saving = false);
                          }
                        },
                  child: Text(saving ? 'Adding...' : 'Add to Today'),
                ),
              ),
            ],
          ),
        ),
      ),
    );
    controller.dispose();
    if (created == true) _load(silent: true);
  }

  void _openReminders() {
    final intel = Map<String, dynamic>.from((_data?['intelligence'] ?? {}) as Map);
    final smartAlerts = ((intel['reminders'] as List?) ?? [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => RemindersScreen(
          api: widget.api,
          smartAlerts: smartAlerts,
          onNavigateHref: _navigateForHref,
          onChanged: () => _load(silent: true),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final intelForBadge = Map<String, dynamic>.from((_data?['intelligence'] ?? {}) as Map);
    final alertCount = ((intelForBadge['reminders'] as List?) ?? []).length;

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
            Text(_greeting()),
          ],
        ),
        toolbarHeight: 64,
        actions: [
          Stack(
            alignment: Alignment.center,
            children: [
              IconButton(
                tooltip: 'Reminders & alerts',
                onPressed: _openReminders,
                icon: const Icon(Icons.notifications_none_rounded, size: 20, color: Obsidian.inkSecondary),
              ),
              if (alertCount > 0)
                Positioned(
                  right: 10,
                  top: 14,
                  child: Container(
                    width: 8,
                    height: 8,
                    decoration: const BoxDecoration(shape: BoxShape.circle, color: Obsidian.accent),
                  ),
                ),
            ],
          ),
          IconButton(
            tooltip: 'Copy daily summary',
            onPressed: _data == null ? null : _copyDailySummary,
            icon: const Icon(Icons.copy_rounded, size: 18, color: Obsidian.inkSecondary),
          ),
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
      floatingActionButton: FloatingActionButton(
        tooltip: 'Quick add task',
        onPressed: _showQuickAddSheet,
        child: const Icon(Icons.add_rounded),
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
    final summary = Map<String, dynamic>.from((data['summary'] ?? {}) as Map);
    final breakdown = Map<String, dynamic>.from((summary['breakdown'] ?? {}) as Map);
    final insights = (data['insights'] as List?) ?? [];
    final intel = Map<String, dynamic>.from((data['intelligence'] ?? {}) as Map);
    final forecast = Map<String, dynamic>.from((intel['spendForecast'] ?? {}) as Map);
    final focusPattern = Map<String, dynamic>.from((intel['focusPattern'] ?? {}) as Map);
    final momentumTrend = Map<String, dynamic>.from((intel['momentumTrend'] ?? {}) as Map);
    final anomalies = (intel['anomalies'] as List?) ?? [];
    final habitRisks = (intel['habitRisks'] as List?) ?? [];
    final correlations = (intel['correlations'] as List?) ?? [];
    final recommendedAction = intel['recommendedAction'] is Map
        ? Map<String, dynamic>.from(intel['recommendedAction'] as Map)
        : null;
    final comeback = intel['comeback'] is Map
        ? Map<String, dynamic>.from(intel['comeback'] as Map)
        : null;
    final safeDailyBudget = forecast['safeDailyBudget'] as num?;
    final forecastDeltaPct = forecast['deltaPct'] as num?;

    final tasks = Map<String, dynamic>.from((data['tasks'] ?? {}) as Map);
    final focus = Map<String, dynamic>.from((data['focus'] ?? {}) as Map);
    final habits = Map<String, dynamic>.from((data['habits'] ?? {}) as Map);
    final goals = Map<String, dynamic>.from((data['goals'] ?? {}) as Map);
    final learning = Map<String, dynamic>.from((data['learning'] ?? {}) as Map);
    final finance = Map<String, dynamic>.from((data['finance'] ?? {}) as Map);

    final dayScore = (summary['dayScore'] as num?)?.toInt() ?? 0;
    final habitStreakDays = (summary['habitStreakDays'] as num?)?.toInt() ?? 0;
    final completedToday = (summary['completedTasksToday'] as num?)?.toInt() ?? 0;
    final focusTargetMins = (summary['focusTargetMinutes'] as num?)?.toInt() ?? 120;

    final dueTodayCount = (tasks['dueTodayCount'] as num?)?.toInt() ?? 0;
    final overdueCount = (tasks['overdueCount'] as num?)?.toInt() ?? 0;
    final topDue = (tasks['topDue'] as List?) ?? [];

    final todayMins = (focus['todayMinutes'] as num?)?.toInt() ?? 0;
    final weekMins = (focus['weekMinutes'] as num?)?.toInt() ?? 0;
    final dailyTrend = (focus['dailyTrend'] as List?) ?? [];
    final recentSessions = (focus['recentSessions'] as List?) ?? [];

    final habitsTotal = (habits['total'] as num?)?.toInt() ?? 0;
    final habitsDone = (habits['doneToday'] as num?)?.toInt() ?? 0;
    final habitItems = (habits['items'] as List?) ?? [];

    final nowGoals = (goals['now'] as List?) ?? [];
    final goalsAchieved = (goals['achieved'] as num?)?.toInt() ?? 0;
    final goalsTotal = (goals['total'] as num?)?.toInt() ?? 0;

    final topics = (learning['topics'] as num?)?.toInt() ?? 0;
    final totalBlocks = (learning['totalBlocks'] as num?)?.toInt() ?? 0;
    final learnedBlocks = (learning['learnedBlocks'] as num?)?.toInt() ?? 0;
    final learnRatio = totalBlocks > 0 ? learnedBlocks / totalBlocks : 0.0;

    final netWorth = (finance['netWorth'] as num?) ?? 0;
    final todayExpense = (finance['todayExpense'] as num?) ?? 0;
    final monthIncome = (finance['monthIncome'] as num?) ?? 0;
    final monthExpense = (finance['monthExpense'] as num?) ?? 0;
    final upcomingRecurring = (finance['upcomingRecurring'] as List?) ?? [];
    final topCategories = (finance['topCategories'] as List?) ?? [];
    final financePresets = (finance['presets'] as List?) ?? [];

    final scoreColor = dayScore >= 75
        ? Obsidian.mint
        : dayScore >= 45
            ? Obsidian.accent
            : Obsidian.amber;

    final maxTrend = dailyTrend.fold<int>(
      focusTargetMins > 0 ? focusTargetMins : 60,
      (prev, raw) {
        final m = ((raw as Map)['minutes'] as num?)?.toInt() ?? 0;
        return m > prev ? m : prev;
      },
    );

    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 96),
      children: [
        // Minimal Reactive Companion Orb
        CompanionOrb(
          dayScore: dayScore,
          overdueCount: overdueCount,
          habitsRemaining: (habitsTotal - habitsDone).clamp(0, habitsTotal),
          habitStreakDays: habitStreakDays,
          todayFocusMinutes: todayMins,
          primeWindow: '${focusPattern['primeWindow'] ?? ''}',
          comebackActive: comeback?['active'] == true,
          comebackDays: (comeback?['daysQuiet'] as num?)?.toInt() ?? 0,
        ),
        const SizedBox(height: 12),

        // Hero Strip: Day Score Ring + Core Numbers
        Container(
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(
            color: Obsidian.surface,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: Obsidian.hairline, width: 0.7),
          ),
          child: Row(
            children: [
              RingGauge(
                progress: dayScore / 100.0,
                size: 78,
                strokeWidth: 5.5,
                color: scoreColor,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      '$dayScore',
                      style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, fontFeatures: Obsidian.mono),
                    ),
                    const Text('score', style: TextStyle(fontSize: 9.5, color: Obsidian.inkMuted)),
                  ],
                ),
              ),
              const SizedBox(width: 18),
              Expanded(
                child: Column(
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: _Stat(
                            label: 'DUE',
                            value: '$dueTodayCount',
                            sub: overdueCount > 0 ? '$overdueCount overdue' : '$completedToday done',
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
                            label: 'HABITS',
                            value: '$habitsDone/$habitsTotal',
                            sub: habitStreakDays > 0 ? '${habitStreakDays}d streak' : '${breakdown['habits'] ?? 0}%',
                            accent: Obsidian.mint,
                            onTap: () => widget.onJumpTab(2),
                          ),
                        ),
                        Expanded(
                          child: _Stat(
                            label: 'TODAY OUT',
                            value: formatInr(todayExpense, hidden: _hideFinance, compact: true),
                            sub: formatInr(netWorth, hidden: _hideFinance, compact: true),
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

        // Gentle Comeback Mode (anti-guilt restart after 2+ quiet days)
        if (comeback != null && comeback['active'] == true) ...[
          const SizedBox(height: 14),
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: Obsidian.surface,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: Obsidian.amber.withValues(alpha: 0.45), width: 0.8),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Welcome back', style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: Obsidian.amber)),
                const SizedBox(height: 3),
                Text('${comeback['message'] ?? ''}', style: const TextStyle(fontSize: 12, color: Obsidian.inkSecondary)),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  children: [
                    ActionChip(
                      visualDensity: VisualDensity.compact,
                      label: const Text('+15m focus', style: TextStyle(fontSize: 11.5)),
                      onPressed: () => _quickLogFocus(15),
                    ),
                    ActionChip(
                      visualDensity: VisualDensity.compact,
                      label: const Text('Pick 1 task', style: TextStyle(fontSize: 11.5)),
                      onPressed: _showQuickAddSheet,
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],

        // Smart Daily Insights strip
        if (insights.isNotEmpty) ...[
          const SizedBox(height: 14),
          SizedBox(
            height: 76,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: insights.length,
              separatorBuilder: (_, _) => const SizedBox(width: 10),
              itemBuilder: (_, i) {
                final ins = Map<String, dynamic>.from(insights[i] as Map);
                final tone = '${ins['tone'] ?? 'info'}';
                final borderColor = tone == 'danger'
                    ? Obsidian.coral.withValues(alpha: 0.45)
                    : tone == 'warn'
                        ? Obsidian.amber.withValues(alpha: 0.45)
                        : tone == 'good'
                            ? Obsidian.mint.withValues(alpha: 0.45)
                            : Obsidian.hairline;
                final dotColor = tone == 'danger'
                    ? Obsidian.coral
                    : tone == 'warn'
                        ? Obsidian.amber
                        : tone == 'good'
                            ? Obsidian.mint
                            : Obsidian.accent;
                return GestureDetector(
                  onTap: () => _navigateForHref('${ins['href'] ?? ''}'),
                  child: Container(
                    width: 215,
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
                    decoration: BoxDecoration(
                      color: Obsidian.surface,
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: borderColor, width: 0.8),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Row(
                          children: [
                            Container(
                              width: 6,
                              height: 6,
                              decoration: BoxDecoration(shape: BoxShape.circle, color: dotColor),
                            ),
                            const SizedBox(width: 6),
                            Expanded(
                              child: Text(
                                '${ins['title']}',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 4),
                        Text(
                          '${ins['detail']}',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 11, color: Obsidian.inkMuted),
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
          ),
        ],

        const SizedBox(height: 22),

        // Smart Forecast & Signals (on-server statistical engine)
        if (intel.isNotEmpty) ...[
          const SectionLabel(label: 'Smart Forecast'),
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
                        const Text('Projected Month Spend', style: TextStyle(fontSize: 12, color: Obsidian.inkMuted)),
                        Text(
                          '${forecast['confidence'] ?? 'low'} conf',
                          style: const TextStyle(fontSize: 10.5, color: Obsidian.accent),
                        ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text(
                      formatInr((forecast['projectedMonthTotal'] as num?) ?? 0, hidden: _hideFinance, compact: true),
                      style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700, fontFeatures: Obsidian.mono),
                    ),
                    if (forecastDeltaPct != null || safeDailyBudget != null) ...[
                      const SizedBox(height: 4),
                      Text(
                        [
                          if (forecastDeltaPct != null)
                            '${forecastDeltaPct > 0 ? '+' : ''}$forecastDeltaPct% vs last mo',
                          if (safeDailyBudget != null)
                            'Safe ${formatInr(safeDailyBudget, hidden: _hideFinance, compact: true)}/day',
                        ].join(' · '),
                        style: const TextStyle(fontSize: 11.5, color: Obsidian.mint),
                      ),
                    ],
                    const SizedBox(height: 4),
                    Text(
                      '${momentumTrend['label'] ?? ''}',
                      style: const TextStyle(fontSize: 11.5, color: Obsidian.inkSecondary),
                    ),
                    if (anomalies.isNotEmpty) ...[
                      const SizedBox(height: 8),
                      Text(
                        'Spend spike (${(anomalies.first as Map)['zScore']}σ) on ${(anomalies.first as Map)['date']}',
                        style: const TextStyle(fontSize: 11.5, color: Obsidian.amber),
                      ),
                    ],
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                child: Row(
                  children: [
                    Expanded(
                      child: _Stat(
                        label: 'PRIME FOCUS',
                        value: '${focusPattern['primeWindow'] ?? '—'}',
                        sub: 'Best: ${focusPattern['bestWeekday'] ?? '—'}',
                      ),
                    ),
                    Expanded(
                      child: _Stat(
                        label: 'CONSISTENCY',
                        value: '${focusPattern['consistencyScore'] ?? 0}%',
                        sub: '${(habitRisks.length)} habits tracked',
                        accent: Obsidian.accent,
                      ),
                    ),
                  ],
                ),
              ),
              if (habitRisks.isNotEmpty)
                ...habitRisks.take(2).map((raw) {
                  final hr = Map<String, dynamic>.from(raw as Map);
                  final risk = '${hr['risk'] ?? 'low'}';
                  return Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text('${hr['name']}', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500)),
                              Text('${hr['reason']}', style: const TextStyle(fontSize: 11, color: Obsidian.inkMuted)),
                            ],
                          ),
                        ),
                        Text(
                          '${hr['completionProb']}%',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            fontFeatures: Obsidian.mono,
                            color: risk == 'high'
                                ? Obsidian.coral
                                : risk == 'medium'
                                    ? Obsidian.amber
                                    : Obsidian.mint,
                          ),
                        ),
                      ],
                    ),
                  );
                }),
              if (correlations.isNotEmpty)
                ...correlations.take(2).map((raw) {
                  final c = Map<String, dynamic>.from(raw as Map);
                  final pos = '${c['direction']}' == 'positive';
                  return Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(
                          pos ? Icons.trending_up_rounded : Icons.trending_down_rounded,
                          size: 16,
                          color: pos ? Obsidian.mint : Obsidian.amber,
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text('${c['title']}', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600)),
                              Text('${c['detail']}', style: const TextStyle(fontSize: 11, color: Obsidian.inkMuted)),
                            ],
                          ),
                        ),
                      ],
                    ),
                  );
                }),
              if (recommendedAction != null)
                InkWell(
                  onTap: () => _navigateForHref('${recommendedAction['href'] ?? ''}'),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                    child: Row(
                      children: [
                        const Icon(Icons.bolt_rounded, size: 17, color: Obsidian.accent),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                '${recommendedAction['title'] ?? ''}',
                                style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600),
                              ),
                              Text(
                                '${recommendedAction['reason'] ?? ''}',
                                style: const TextStyle(fontSize: 11, color: Obsidian.inkMuted),
                              ),
                            ],
                          ),
                        ),
                        const Icon(Icons.chevron_right_rounded, size: 18, color: Obsidian.inkMuted),
                      ],
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 22),
        ],

        // Interactive Tasks Due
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
                  final id = '${t['id']}';
                  final overdue = t['overdue'] == true;
                  final busy = _busyTaskId == id;
                  return InkWell(
                    onTap: busy ? null : () => _completeTask(id),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                      child: Row(
                        children: [
                          Icon(
                            busy ? Icons.hourglass_top_rounded : Icons.radio_button_unchecked_rounded,
                            size: 18,
                            color: overdue ? Obsidian.coral : Obsidian.inkMuted,
                          ),
                          const SizedBox(width: 10),
                          Container(
                            width: 6,
                            height: 6,
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              color: overdue ? Obsidian.coral : priorityDotColor('${t['priority']}'),
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Text(
                              '${t['title']}',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500),
                            ),
                          ),
                          IconButton(
                            tooltip: 'Focus now',
                            visualDensity: VisualDensity.compact,
                            onPressed: () {
                              ActiveFocusController.instance.start(
                                title: '${t['title']}',
                                taskId: id,
                              );
                            },
                            icon: const Icon(Icons.play_arrow_rounded, size: 18, color: Obsidian.accent),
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
                    ),
                  );
                }).toList(),
        ),

        const SizedBox(height: 22),

        // Interactive Habits with 7-day dots & streaks
        SectionLabel(
          label: 'Habits · $habitsDone/$habitsTotal',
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
                  final id = '${h['id']}';
                  final done = h['doneToday'] == true;
                  final streak = (h['streak'] as num?)?.toInt() ?? 0;
                  final weekDots = (h['weekDots'] as List?) ?? [];
                  final busy = _busyHabitId == id;
                  return InkWell(
                    onTap: busy ? null : () => _toggleHabit(id),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                      child: Row(
                        children: [
                          Icon(
                            done ? Icons.check_circle_rounded : Icons.circle_outlined,
                            size: 18,
                            color: done ? Obsidian.mint : Obsidian.inkMuted,
                          ),
                          const SizedBox(width: 10),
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
                          if (weekDots.isNotEmpty) ...[
                            Row(
                              mainAxisSize: MainAxisSize.min,
                              children: weekDots.map((d) {
                                return Container(
                                  width: 5,
                                  height: 5,
                                  margin: const EdgeInsets.only(right: 3),
                                  decoration: BoxDecoration(
                                    shape: BoxShape.circle,
                                    color: d == true ? Obsidian.mint : Obsidian.surfaceRaised,
                                  ),
                                );
                              }).toList(),
                            ),
                            const SizedBox(width: 6),
                          ],
                          Text(
                            streak > 0 ? '${streak}d' : done ? 'done' : 'pending',
                            style: TextStyle(
                              fontSize: 11.5,
                              color: done ? Obsidian.mint : Obsidian.inkMuted,
                              fontFeatures: Obsidian.mono,
                            ),
                          ),
                        ],
                      ),
                    ),
                  );
                }).toList(),
        ),

        // 7-Day Focus Trend
        if (dailyTrend.isNotEmpty) ...[
          const SizedBox(height: 22),
          SectionLabel(
            label: 'Focus · 7 Days',
            actionLabel: formatMinutes(weekMins),
            onAction: () => widget.onJumpTab(1),
          ),
          ObsidianGroup(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 14),
                child: SizedBox(
                  height: 108,
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: dailyTrend.map((raw) {
                      final d = Map<String, dynamic>.from(raw as Map);
                      final mins = (d['minutes'] as num?)?.toInt() ?? 0;
                      final label = '${d['label']}';
                      final isToday = label == 'Today';
                      final ratio = maxTrend > 0 ? (mins / maxTrend).clamp(0.0, 1.0) : 0.0;
                      final barHeight = mins > 0 ? (ratio * 64).clamp(6.0, 64.0) : 3.0;
                      return Expanded(
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.end,
                          children: [
                            Text(
                              mins > 0 ? '${mins}m' : '',
                              style: const TextStyle(fontSize: 9.5, color: Obsidian.inkMuted, fontFeatures: Obsidian.mono),
                            ),
                            const SizedBox(height: 4),
                            Container(
                              width: 18,
                              height: barHeight,
                              decoration: BoxDecoration(
                                color: isToday
                                    ? Obsidian.accent
                                    : mins > 0
                                        ? Obsidian.mint.withValues(alpha: 0.7)
                                        : Obsidian.surfaceRaised,
                                borderRadius: BorderRadius.circular(4),
                              ),
                            ),
                            const SizedBox(height: 6),
                            Text(
                              isToday ? 'Now' : label.substring(0, label.length >= 2 ? 2 : label.length),
                              style: TextStyle(
                                fontSize: 10,
                                fontWeight: isToday ? FontWeight.w600 : FontWeight.w400,
                                color: isToday ? Obsidian.ink : Obsidian.inkMuted,
                              ),
                            ),
                          ],
                        ),
                      );
                    }).toList(),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 4, 16, 14),
                child: Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    const Text(
                      'QUICK LOG',
                      style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, letterSpacing: 0.7, color: Obsidian.inkMuted),
                    ),
                    for (final mins in [15, 25, 45, 60])
                      ActionChip(
                        visualDensity: VisualDensity.compact,
                        label: Text(
                          _loggingFocus == mins ? '...' : '+${mins}m',
                          style: const TextStyle(fontSize: 11.5, fontFeatures: Obsidian.mono),
                        ),
                        onPressed: _loggingFocus != null ? null : () => _quickLogFocus(mins),
                      ),
                  ],
                ),
              ),
              if (recentSessions.isNotEmpty)
                ...recentSessions.take(3).map((raw) {
                  final s = Map<String, dynamic>.from(raw as Map);
                  return Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                    child: Row(
                      children: [
                        Expanded(
                          child: Text(
                            '${s['title']}',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 13, color: Obsidian.inkSecondary),
                          ),
                        ),
                        Text(
                          formatMinutes((s['durationMinutes'] as num?)?.toInt() ?? 0),
                          style: const TextStyle(fontSize: 12, color: Obsidian.inkMuted, fontFeatures: Obsidian.mono),
                        ),
                      ],
                    ),
                  );
                }),
            ],
          ),
        ],

        const SizedBox(height: 22),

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

        const SizedBox(height: 22),

        // Learning + Cash flow + Bills + Categories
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
            if (topCategories.isNotEmpty)
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'TOP SPEND',
                      style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, letterSpacing: 0.7, color: Obsidian.inkMuted),
                    ),
                    const SizedBox(height: 10),
                    ...topCategories.map((raw) {
                      final c = Map<String, dynamic>.from(raw as Map);
                      final pct = (c['pct'] as num?)?.toDouble() ?? 0;
                      return Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Expanded(
                                  child: Text(
                                    '${c['category']}',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(fontSize: 12.5),
                                  ),
                                ),
                                Text(
                                  '${formatInr((c['amount'] as num?) ?? 0, hidden: _hideFinance, compact: true)} · ${pct.toInt()}%',
                                  style: const TextStyle(fontSize: 11.5, color: Obsidian.inkMuted, fontFeatures: Obsidian.mono),
                                ),
                              ],
                            ),
                            const SizedBox(height: 4),
                            ThinBar(value: pct / 100.0, color: Obsidian.coral),
                          ],
                        ),
                      );
                    }),
                  ],
                ),
              ),
            if (financePresets.isNotEmpty)
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      '1-TAP LOG',
                      style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, letterSpacing: 0.7, color: Obsidian.inkMuted),
                    ),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: financePresets.map((raw) {
                        final p = Map<String, dynamic>.from(raw as Map);
                        final id = '${p['id']}';
                        final amt = (p['amount'] as num?) ?? 0;
                        return ActionChip(
                          visualDensity: VisualDensity.compact,
                          label: Text(
                            _busyPresetId == id
                                ? '...'
                                : '${p['label']} · ${formatInr(amt, hidden: _hideFinance, compact: true)}',
                            style: const TextStyle(fontSize: 11.5),
                          ),
                          onPressed: _busyPresetId != null ? null : () => _quickLogPreset(p),
                        );
                      }).toList(),
                    ),
                  ],
                ),
              ),
            if (upcomingRecurring.isNotEmpty)
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'BILLS DUE (7D)',
                      style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, letterSpacing: 0.7, color: Obsidian.inkMuted),
                    ),
                    const SizedBox(height: 8),
                    ...upcomingRecurring.map((raw) {
                      final r = Map<String, dynamic>.from(raw as Map);
                      final days = (r['daysUntil'] as num?)?.toInt() ?? 0;
                      final when = days == 0 ? 'today' : days == 1 ? 'tomorrow' : 'in ${days}d';
                      return Padding(
                        padding: const EdgeInsets.only(bottom: 6),
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Expanded(
                              child: Text(
                                '${r['name']}',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(fontSize: 12.5),
                              ),
                            ),
                            Text(
                              '${formatInr((r['amount'] as num?) ?? 0, hidden: _hideFinance, compact: true)} · $when',
                              style: const TextStyle(fontSize: 11.5, color: Obsidian.amber, fontFeatures: Obsidian.mono),
                            ),
                          ],
                        ),
                      );
                    }),
                  ],
                ),
              ),
          ],
        ),

        const SizedBox(height: 22),

        // Daily Check-In (local-only, zero friction)
        const SectionLabel(label: 'Daily Check-In'),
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
                      const Text(
                        'ENERGY',
                        style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, letterSpacing: 0.7, color: Obsidian.inkMuted),
                      ),
                      Row(
                        children: List.generate(7, (i) {
                          final dt = DateTime.now().subtract(Duration(days: 6 - i));
                          final e = (_checkIns[toDateKey(dt)]?['energy'] as num?)?.toInt() ?? 0;
                          return Container(
                            width: 7,
                            height: 7,
                            margin: const EdgeInsets.only(left: 4),
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              color: e >= 4
                                  ? Obsidian.mint
                                  : e == 3
                                      ? Obsidian.accent
                                      : e > 0
                                          ? Obsidian.amber
                                          : Obsidian.surfaceRaised,
                            ),
                          );
                        }),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [1, 2, 3, 4, 5].map((n) {
                      final sel = _energy == n;
                      return Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: ChoiceChip(
                          visualDensity: VisualDensity.compact,
                          label: Text('$n', style: const TextStyle(fontSize: 12, fontFeatures: Obsidian.mono)),
                          selected: sel,
                          onSelected: (_) {
                            setState(() => _energy = sel ? 0 : n);
                            _saveCheckIn();
                          },
                        ),
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: _moods.map((m) {
                      final sel = _mood == m;
                      return ChoiceChip(
                        visualDensity: VisualDensity.compact,
                        label: Text(m, style: const TextStyle(fontSize: 11.5)),
                        selected: sel,
                        onSelected: (_) {
                          setState(() => _mood = sel ? '' : m);
                          _saveCheckIn();
                        },
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _winController,
                    decoration: const InputDecoration(hintText: "Today's #1 win or gratitude"),
                    onChanged: (_) => _saveCheckIn(),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _tomorrowController,
                    decoration: const InputDecoration(hintText: "Tomorrow's #1 priority"),
                    onChanged: (_) => _saveCheckIn(),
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
