import 'dart:async';
import 'package:flutter/material.dart';
import '../api/api_client.dart';
import '../theme.dart';

class TasksScreen extends StatefulWidget {
  final ApiClient api;
  final VoidCallback onUnauthorized;

  const TasksScreen({super.key, required this.api, required this.onUnauthorized});

  @override
  State<TasksScreen> createState() => _TasksScreenState();
}

class _TasksScreenState extends State<TasksScreen> {
  List<Map<String, dynamic>> _tasks = [];
  List<Map<String, dynamic>> _entries = [];
  bool _loading = true;
  String? _error;
  String _tab = 'today';
  String? _search;

  String _mode = 'pomodoro';
  int _pomoMinutes = 25;
  String? _activeTaskId;
  String _focusTitle = '';
  String _focusCategory = 'work';
  bool _running = false;
  int _elapsedMs = 0;
  DateTime? _startedAt;
  DateTime? _sessionStart;
  Timer? _ticker;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _ticker?.cancel();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = _tasks.isEmpty && _entries.isEmpty;
      _error = null;
    });
    try {
      final results = await Future.wait([
        widget.api.get('/api/tasks'),
        widget.api.get('/api/time'),
      ]);
      if (mounted) {
        setState(() {
          _tasks = (results[0] as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
          _entries = (results[1] as List).map((e) => Map<String, dynamic>.from(e as Map)).toList();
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

  int get _targetMs => _pomoMinutes * 60000;
  int get _currentElapsedMs =>
      _elapsedMs + (_running && _startedAt != null ? DateTime.now().difference(_startedAt!).inMilliseconds : 0);

  void _startTicker() {
    _ticker?.cancel();
    _ticker = Timer.periodic(const Duration(milliseconds: 250), (_) {
      if (!mounted) return;
      if (_mode == 'pomodoro' && _currentElapsedMs >= _targetMs) {
        final start = _sessionStart ?? DateTime.now().subtract(Duration(milliseconds: _targetMs));
        final end = DateTime.now();
        final label = _focusTitle.trim().isNotEmpty ? _focusTitle.trim() : 'Focus session';
        final cat = _focusCategory;
        final mins = _pomoMinutes;
        _resetTimer();
        _logSession(label, cat, start, end, mins);
        return;
      }
      setState(() {});
    });
  }

  void _startTimer() {
    _sessionStart ??= DateTime.now();
    _startedAt = DateTime.now();
    setState(() => _running = true);
    _startTicker();
  }

  void _pauseTimer() {
    if (_startedAt != null) {
      _elapsedMs += DateTime.now().difference(_startedAt!).inMilliseconds;
    }
    _startedAt = null;
    _ticker?.cancel();
    setState(() => _running = false);
  }

  void _resetTimer() {
    _ticker?.cancel();
    setState(() {
      _running = false;
      _elapsedMs = 0;
      _startedAt = null;
      _sessionStart = null;
      _activeTaskId = null;
      _focusTitle = '';
    });
  }

  Future<bool> _confirm(String title, String detail, String action) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(title),
        content: Text(detail),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: const Text('Cancel')),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: Text(action),
          ),
        ],
      ),
    );
    return mounted && confirmed == true;
  }

  Future<void> _focusOnTask(Map<String, dynamic> task) async {
    if ((_running || _elapsedMs > 0) &&
        !await _confirm('Switch tasks?', 'Your current timer will be discarded.', 'Switch')) {
      return;
    }
    _search = null;
    _resetTimer();
    setState(() {
      _activeTaskId = '${task['id']}';
      _focusTitle = '${task['title']}';
      _focusCategory = 'work';
      _mode = 'pomodoro';
      _pomoMinutes = 25;
      _sessionStart = DateTime.now();
      _startedAt = DateTime.now();
      _running = true;
    });
    _startTicker();
  }

  Future<void> _stopAndLog() async {
    final finalMs = _currentElapsedMs;
    final start = _sessionStart ?? DateTime.now().subtract(Duration(milliseconds: finalMs));
    final end = DateTime.now();
    final mins = (finalMs / 60000).round().clamp(1, 999);
    final label = _focusTitle.trim().isNotEmpty ? _focusTitle.trim() : 'Focus session';
    final cat = _focusCategory;
    _resetTimer();
    if (finalMs >= 1000) await _logSession(label, cat, start, end, mins);
  }

  Future<void> _logSession(String title, String category, DateTime start, DateTime end, int minutes) async {
    try {
      final created = await widget.api.post('/api/time', {
        'title': title,
        'category': category,
        'startTime': start.toIso8601String(),
        'endTime': end.toIso8601String(),
        'durationMinutes': minutes,
      });
      if (mounted) {
        setState(() => _entries.insert(0, Map<String, dynamic>.from(created as Map)));
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Logged "$title" · ${minutes}m')),
        );
      }
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    }
  }

  Future<void> _toggleTask(Map<String, dynamic> task) async {
    final id = '${task['id']}';
    final next = !(task['completed'] == true);
    setState(() {
      _tasks = _tasks.map((t) => '${t['id']}' == id ? {...t, 'completed': next} : t).toList();
    });
    try {
      await widget.api.patch('/api/tasks/$id', {'completed': next});
    } catch (e) {
      await _load();
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    }
  }

  Future<void> _deleteTask(Map<String, dynamic> task) async {
    if (!await _confirm('Delete task?', '${task['title']}', 'Delete')) return;
    final id = '${task['id']}';
    try {
      await widget.api.delete('/api/tasks/$id');
      if (mounted) setState(() => _tasks.removeWhere((t) => '${t['id']}' == id));
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    }
  }

  Future<void> _deleteEntry(String id) async {
    if (!await _confirm('Delete session?', 'This removes the logged time.', 'Delete')) return;
    try {
      await widget.api.delete('/api/time/$id');
      if (mounted) setState(() => _entries.removeWhere((e) => '${e['id']}' == id));
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    }
  }

  Future<void> _editTaskNotes(Map<String, dynamic> task) async {
    final id = '${task['id']}';
    final notesCtrl = TextEditingController(text: '${task['notes'] ?? ''}');

    await showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (ctx) => Padding(
        padding: EdgeInsets.fromLTRB(20, 4, 20, MediaQuery.of(ctx).viewInsets.bottom + 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('${task['title']}', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
            const SizedBox(height: 12),
            TextField(
              controller: notesCtrl,
              autofocus: true,
              maxLines: 6,
              decoration: const InputDecoration(hintText: 'Add notes, links, or details...'),
            ),
            const SizedBox(height: 16),
            FilledButton(
              onPressed: () async {
                final nextNotes = notesCtrl.text;
                Navigator.pop(ctx);
                setState(() {
                  _tasks = _tasks.map((t) => '${t['id']}' == id ? {...t, 'notes': nextNotes} : t).toList();
                });
                try {
                  await widget.api.patch('/api/tasks/$id', {'notes': nextNotes});
                } catch (e) {
                  await _load();
                  if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
                }
              },
              child: const Text('Save notes'),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _showAddTaskSheet() async {
    final titleCtrl = TextEditingController();
    final notesCtrl = TextEditingController();
    final projectCtrl = TextEditingController();
    String priority = 'medium';
    String due = toDateKey(DateTime.now());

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
              const Text('New task', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w600)),
              const SizedBox(height: 14),
              TextField(
                controller: titleCtrl,
                autofocus: true,
                textCapitalization: TextCapitalization.sentences,
                decoration: const InputDecoration(hintText: 'What needs to happen?'),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      initialValue: priority,
                      decoration: const InputDecoration(labelText: 'Priority'),
                      items: const [
                        DropdownMenuItem(value: 'low', child: Text('Low')),
                        DropdownMenuItem(value: 'medium', child: Text('Medium')),
                        DropdownMenuItem(value: 'high', child: Text('High')),
                        DropdownMenuItem(value: 'urgent', child: Text('Urgent')),
                      ],
                      onChanged: (v) => setSheet(() => priority = v ?? 'medium'),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: OutlinedButton(
                      style: OutlinedButton.styleFrom(minimumSize: const Size(0, 48)),
                      onPressed: () async {
                        final picked = await showDatePicker(
                          context: ctx,
                          initialDate: parseDateKey(due),
                          firstDate: DateTime(2024),
                          lastDate: DateTime(2035),
                        );
                        if (picked != null) setSheet(() => due = toDateKey(picked));
                      },
                      child: Text(due, style: const TextStyle(fontFeatures: Obsidian.mono)),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              TextField(controller: projectCtrl, decoration: const InputDecoration(hintText: 'Project (optional)')),
              const SizedBox(height: 12),
              TextField(controller: notesCtrl, maxLines: 3, decoration: const InputDecoration(hintText: 'Notes (optional)')),
              const SizedBox(height: 18),
              FilledButton(
                onPressed: () async {
                  final text = titleCtrl.text.trim();
                  if (text.isEmpty) return;
                  Navigator.pop(ctx);
                  try {
                    final created = await widget.api.post('/api/tasks', {
                      'title': text,
                      'notes': notesCtrl.text.trim(),
                      'priority': priority,
                      'due': due,
                      'project': projectCtrl.text.trim(),
                    });
                    if (mounted) setState(() => _tasks.insert(0, Map<String, dynamic>.from(created as Map)));
                  } catch (e) {
                    if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
                  }
                },
                child: const Text('Add task'),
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
    final displaySeconds = _mode == 'pomodoro'
        ? ((_targetMs - _currentElapsedMs) / 1000).ceil().clamp(0, 86400)
        : (_currentElapsedMs / 1000).floor();
    final progress = _mode == 'pomodoro'
        ? (_currentElapsedMs / _targetMs).clamp(0.0, 1.0)
        : ((_currentElapsedMs % 3600000) / 3600000).clamp(0.0, 1.0);

    final todayMins = _entries
        .where((e) => '${e['startTime'] ?? ''}'.startsWith(todayKey))
        .fold<int>(0, (sum, e) => sum + ((e['durationMinutes'] as num?)?.toInt() ?? 0));

    final minsByTitle = <String, int>{};
    for (final e in _entries) {
      final k = '${e['title'] ?? ''}'.trim().toLowerCase();
      minsByTitle[k] = (minsByTitle[k] ?? 0) + ((e['durationMinutes'] as num?)?.toInt() ?? 0);
    }

    final query = _search?.trim().toLowerCase();
    final visibleTasks = _tasks.where((t) {
      if (query != null) {
        return ['title', 'project', 'notes'].any(
          (key) => '${t[key] ?? ''}'.toLowerCase().contains(query),
        );
      }
      final done = t['completed'] == true;
      final due = '${t['due'] ?? ''}';
      if (_tab == 'completed') return done;
      if (done) return false;
      if (_tab == 'today') return due.isEmpty || due.compareTo(todayKey) <= 0;
      if (_tab == 'upcoming') return due.isNotEmpty && due.compareTo(todayKey) > 0;
      return true;
    }).toList();

    return Scaffold(
      appBar: AppBar(
        title: _search == null
            ? const Text('Focus')
            : TextField(
                autofocus: true,
                decoration: const InputDecoration(hintText: 'Search all tasks'),
                onChanged: (value) => setState(() => _search = value),
              ),
        actions: [
          IconButton(
            tooltip: _search == null ? 'Search tasks' : 'Close search',
            icon: Icon(_search == null ? Icons.search : Icons.close),
            onPressed: () => setState(() => _search = _search == null ? '' : null),
          ),
          if (_search == null) Padding(
            padding: const EdgeInsets.only(right: 16),
            child: Center(
              child: Text(
                '${formatMinutes(todayMins)} today',
                style: const TextStyle(fontSize: 12.5, color: Obsidian.inkMuted, fontFeatures: Obsidian.mono),
              ),
            ),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton(
        tooltip: 'Add task',
        onPressed: _showAddTaskSheet,
        child: const Icon(Icons.add_rounded),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator(strokeWidth: 2, color: Obsidian.inkSecondary))
          : _error != null
              ? ObsidianEmpty(
                  icon: Icons.cloud_off_rounded,
                  title: 'Unable to load',
                  subtitle: _error!,
                  actionLabel: 'Retry',
                  onAction: _load,
                )
              : RefreshIndicator(
                  color: Obsidian.ink,
                  backgroundColor: Obsidian.surface,
                  onRefresh: _load,
                  child: ListView(
                    key: PageStorageKey(_search == null ? 'focus' : 'task-search'),
                    keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: const EdgeInsets.fromLTRB(20, 4, 20, 96),
                    children: [
                      if (_search == null) ...[
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 22),
                        decoration: BoxDecoration(
                          color: Obsidian.surface,
                          borderRadius: BorderRadius.circular(18),
                          border: Border.all(
                            color: _running ? Obsidian.accent.withValues(alpha: 0.45) : Obsidian.hairline,
                            width: 0.8,
                          ),
                        ),
                        child: Column(
                          children: [
                            if (_running || _elapsedMs > 0)
                              Text(
                                _mode == 'pomodoro' ? 'Pomodoro · $_pomoMinutes min' : 'Stopwatch',
                                style: const TextStyle(color: Obsidian.inkSecondary),
                              )
                            else Wrap(
                              alignment: WrapAlignment.spaceBetween,
                              runSpacing: 8,
                              children: [
                                _MiniSwitch(
                                  options: const [('pomodoro', 'Pomo'), ('stopwatch', 'Watch')],
                                  selected: _mode,
                                  onChanged: (v) {
                                    _resetTimer();
                                    setState(() => _mode = v);
                                  },
                                ),
                                if (_mode == 'pomodoro')
                                  Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [5, 15, 25].map((m) {
                                      final sel = _pomoMinutes == m;
                                      return GestureDetector(
                                        onTap: () {
                                          _resetTimer();
                                          setState(() => _pomoMinutes = m);
                                        },
                                        child: Container(
                                          margin: const EdgeInsets.only(left: 6),
                                          padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                                          decoration: BoxDecoration(
                                            color: sel ? Obsidian.surfaceRaised : Colors.transparent,
                                            borderRadius: BorderRadius.circular(6),
                                            border: sel ? Border.all(color: Obsidian.hairlineStrong, width: 0.7) : null,
                                          ),
                                          child: Text(
                                            '${m}m',
                                            style: TextStyle(
                                              fontSize: 11.5,
                                              fontWeight: sel ? FontWeight.w600 : FontWeight.w400,
                                              color: sel ? Obsidian.ink : Obsidian.inkMuted,
                                              fontFeatures: Obsidian.mono,
                                            ),
                                          ),
                                        ),
                                      );
                                    }).toList(),
                                  ),
                              ],
                            ),
                            const SizedBox(height: 22),
                            RingGauge(
                              progress: _running || _currentElapsedMs > 0 ? progress : 0,
                              size: 168,
                              strokeWidth: 4.5,
                              color: _running ? Obsidian.accent : Obsidian.inkMuted,
                              child: Column(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Text(
                                    formatClock(displaySeconds),
                                    style: const TextStyle(
                                      fontSize: 38,
                                      fontWeight: FontWeight.w600,
                                      letterSpacing: -1.5,
                                      fontFeatures: Obsidian.mono,
                                    ),
                                  ),
                                  const SizedBox(height: 4),
                                  Padding(
                                    padding: const EdgeInsets.symmetric(horizontal: 18),
                                    child: Text(
                                      _focusTitle.isNotEmpty ? _focusTitle : (_running ? 'Focusing' : 'Ready'),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(fontSize: 11.5, color: Obsidian.inkMuted),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(height: 22),
                            Wrap(
                              alignment: WrapAlignment.center,
                              crossAxisAlignment: WrapCrossAlignment.center,
                              children: [
                                FilledButton(
                                  onPressed: _running ? _pauseTimer : _startTimer,
                                  child: Text(_running ? 'Pause' : (_currentElapsedMs > 0 ? 'Resume' : 'Start')),
                                ),
                                const SizedBox(width: 10),
                                OutlinedButton(
                                  onPressed: _currentElapsedMs >= 1000 ? _stopAndLog : null,
                                  child: const Text('Log'),
                                ),
                                if (_running || _currentElapsedMs > 0) ...[
                                  const SizedBox(width: 6),
                                  IconButton(
                                    tooltip: 'Discard timer',
                                    onPressed: () async {
                                      if (await _confirm('Discard timer?', 'This time will not be logged.', 'Discard')) {
                                        _resetTimer();
                                      }
                                    },
                                    icon: const Icon(Icons.close_rounded, size: 18, color: Obsidian.inkMuted),
                                  ),
                                ],
                              ],
                            ),
                          ],
                        ),
                      ),

                      const SizedBox(height: 24),

                      ObsidianTabs(
                        items: const [
                          ('today', 'Today'),
                          ('upcoming', 'Upcoming'),
                          ('all', 'All'),
                          ('completed', 'Done'),
                          ('sessions', 'Log'),
                        ],
                        selected: _tab,
                        onSelected: (v) => setState(() => _tab = v),
                      ),
                      const SizedBox(height: 16),

                      ] else
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 12),
                          child: Text('All tasks · ${visibleTasks.length} results'),
                        ),
                      if (_search == null && _tab == 'sessions')
                        _entries.isEmpty
                            ? const ObsidianEmpty(
                                icon: Icons.timelapse_rounded,
                                title: 'No sessions yet',
                                subtitle: 'Run the timer above to log focus blocks.',
                              )
                            : ObsidianGroup(
                                children: _entries.map((e) {
                                  final start = '${e['startTime'] ?? ''}';
                                  final mins = (e['durationMinutes'] as num?)?.toInt() ?? 0;
                                  return Padding(
                                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 13),
                                    child: Row(
                                      children: [
                                        Expanded(
                                          child: Column(
                                            crossAxisAlignment: CrossAxisAlignment.start,
                                            children: [
                                              Text('${e['title']}', style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500)),
                                              const SizedBox(height: 2),
                                              Text(
                                                '${e['category']}${start.length >= 10 ? ' · ${start.substring(0, 10)}' : ''}',
                                                style: const TextStyle(fontSize: 12, color: Obsidian.inkMuted),
                                              ),
                                            ],
                                          ),
                                        ),
                                        Text(
                                          formatMinutes(mins),
                                          style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, fontFeatures: Obsidian.mono),
                                        ),
                                        const SizedBox(width: 4),
                                        IconButton(
                                          visualDensity: VisualDensity.compact,
                                          icon: const Icon(Icons.close_rounded, size: 16, color: Obsidian.inkMuted),
                                          onPressed: () => _deleteEntry('${e['id']}'),
                                        ),
                                      ],
                                    ),
                                  );
                                }).toList(),
                              )
                      else if (visibleTasks.isEmpty)
                        ObsidianEmpty(
                          icon: Icons.check_circle_outline_rounded,
                          title: _search != null ? 'No matching tasks' : _tab == 'today' ? 'Nothing due today' : 'Empty list',
                          subtitle: _search != null ? 'Try a title, project or note.' : 'Tap + to capture a task.',
                        )
                      else
                        ObsidianGroup(
                          children: visibleTasks.map((task) {
                            final id = '${task['id']}';
                            final done = task['completed'] == true;
                            final due = '${task['due'] ?? ''}';
                            final project = '${task['project'] ?? ''}';
                            final priority = '${task['priority'] ?? 'medium'}';
                            final overdue = !done && due.isNotEmpty && due.compareTo(todayKey) < 0;
                            final isActive = _activeTaskId == id && (_running || _currentElapsedMs > 0);
                            final logged = minsByTitle['${task['title']}'.trim().toLowerCase()] ?? 0;

                            return Container(
                              color: isActive ? Obsidian.accentSoft : Colors.transparent,
                              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
                              child: Row(
                                children: [
                                  CircleCheck(
                                    checked: done,
                                    activeColor: Obsidian.accent,
                                    onTap: () => _toggleTask(task),
                                  ),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: GestureDetector(
                                      behavior: HitTestBehavior.opaque,
                                      onTap: () => _editTaskNotes(task),
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Text(
                                            '${task['title']}',
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: TextStyle(
                                              fontSize: 14,
                                              fontWeight: FontWeight.w500,
                                              color: done ? Obsidian.inkMuted : Obsidian.ink,
                                              decoration: done ? TextDecoration.lineThrough : null,
                                            ),
                                          ),
                                          const SizedBox(height: 3),
                                          Wrap(
                                            spacing: 8,
                                            crossAxisAlignment: WrapCrossAlignment.center,
                                            children: [
                                              DotTag(
                                                label: priority,
                                                color: priorityDotColor(priority),
                                              ),
                                              if (due.isNotEmpty)
                                                Text(
                                                  overdue ? 'overdue' : due.substring(5),
                                                  style: TextStyle(
                                                    fontSize: 11.5,
                                                    color: overdue ? Obsidian.coral : Obsidian.inkMuted,
                                                    fontFeatures: Obsidian.mono,
                                                  ),
                                                ),
                                              if (project.isNotEmpty)
                                                Text(project, style: const TextStyle(fontSize: 11.5, color: Obsidian.inkMuted)),
                                              if (logged > 0)
                                                Text(
                                                  formatMinutes(logged),
                                                  style: const TextStyle(fontSize: 11.5, color: Obsidian.inkSecondary, fontFeatures: Obsidian.mono),
                                                ),
                                              if ('${task['notes'] ?? ''}'.trim().isNotEmpty)
                                                const Icon(Icons.notes_rounded, size: 13, color: Obsidian.inkSecondary),
                                            ],
                                          ),
                                        ],
                                      ),
                                    ),
                                  ),
                                  if (!done) ...[
                                    if (isActive)
                                      GestureDetector(
                                        onTap: _running ? _pauseTimer : _startTimer,
                                        child: Padding(
                                          padding: const EdgeInsets.symmetric(horizontal: 6),
                                          child: Text(
                                            formatClock(displaySeconds),
                                            style: const TextStyle(
                                              fontSize: 13,
                                              fontWeight: FontWeight.w700,
                                              color: Obsidian.accent,
                                              fontFeatures: Obsidian.mono,
                                            ),
                                          ),
                                        ),
                                      )
                                    else
                                      IconButton(
                                        tooltip: 'Focus',
                                        visualDensity: VisualDensity.compact,
                                        onPressed: () => _focusOnTask(task),
                                        icon: const Icon(Icons.play_arrow_rounded, size: 19, color: Obsidian.inkSecondary),
                                      ),
                                  ],
                                  IconButton(
                                    tooltip: 'Delete',
                                    visualDensity: VisualDensity.compact,
                                    onPressed: () => _deleteTask(task),
                                    icon: const Icon(Icons.close_rounded, size: 16, color: Obsidian.inkMuted),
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

class _MiniSwitch extends StatelessWidget {
  final List<(String, String)> options;
  final String selected;
  final ValueChanged<String> onChanged;

  const _MiniSwitch({required this.options, required this.selected, required this.onChanged});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(2),
      decoration: BoxDecoration(
        color: Obsidian.surfaceRaised,
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: Obsidian.hairline, width: 0.7),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: options.map((opt) {
          final active = opt.$1 == selected;
          return GestureDetector(
            onTap: () => onChanged(opt.$1),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(
                color: active ? Obsidian.ink : Colors.transparent,
                borderRadius: BorderRadius.circular(6),
              ),
              child: Text(
                opt.$2,
                style: TextStyle(
                  fontSize: 11.5,
                  fontWeight: FontWeight.w600,
                  color: active ? Obsidian.bg : Obsidian.inkMuted,
                ),
              ),
            ),
          );
        }).toList(),
      ),
    );
  }
}
