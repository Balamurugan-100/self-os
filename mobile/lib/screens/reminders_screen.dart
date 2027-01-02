import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../api/api_client.dart';
import '../services/notification_service.dart';
import '../theme.dart';

const _mobileRemindersKey = 'selfos_custom_reminders_v1';

class RemindersScreen extends StatefulWidget {
  final ApiClient api;
  final List<Map<String, dynamic>> smartAlerts;
  final void Function(String href) onNavigateHref;
  final VoidCallback onChanged;

  const RemindersScreen({
    super.key,
    required this.api,
    required this.smartAlerts,
    required this.onNavigateHref,
    required this.onChanged,
  });

  @override
  State<RemindersScreen> createState() => _RemindersScreenState();
}

class _RemindersScreenState extends State<RemindersScreen> {
  List<Map<String, dynamic>> _custom = [];
  final Set<String> _completedAlertIds = {};
  NotificationPrefs _prefs = NotificationService.instance.prefs;
  String _tab = 'alerts';

  void _updatePrefs(NotificationPrefs next) {
    setState(() => _prefs = next);
    NotificationService.instance.updatePrefs(next);
  }

  Future<void> _completeAlert(Map<String, dynamic> alert) async {
    final targetType = '${alert['targetType'] ?? ''}';
    final targetId = '${alert['targetId'] ?? ''}';
    if (targetId.isEmpty) return;
    try {
      if (targetType == 'task') {
        await widget.api.patch('/api/tasks/$targetId', {'completed': true});
      } else if (targetType == 'habit') {
        await widget.api.post('/api/habits/$targetId/toggle', {'date': toDateKey(DateTime.now())});
      }
      if (mounted) {
        setState(() => _completedAlertIds.add('${alert['id']}'));
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Marked complete')),
        );
      }
      widget.onChanged();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Could not update: $e')),
        );
      }
    }
  }

  @override
  void initState() {
    super.initState();
    _loadCustom();
  }

  Future<void> _loadCustom() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_mobileRemindersKey);
      if (raw == null || raw.isEmpty) return;
      final list = (jsonDecode(raw) as List)
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList();
      if (mounted) setState(() => _custom = list);
    } catch (_) {}
  }

  Future<void> _saveCustom() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_mobileRemindersKey, jsonEncode(_custom));
    } catch (_) {}
    await NotificationService.instance.syncCustomReminders(_custom);
  }

  Future<void> _showAddSheet() async {
    final titleCtrl = TextEditingController();
    TimeOfDay picked = const TimeOfDay(hour: 9, minute: 0);
    bool daily = true;

    final added = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Obsidian.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) {
          final hh = picked.hour.toString().padLeft(2, '0');
          final mm = picked.minute.toString().padLeft(2, '0');
          return Padding(
            padding: EdgeInsets.fromLTRB(20, 20, 20, MediaQuery.of(ctx).viewInsets.bottom + 20),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('New Reminder', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
                const SizedBox(height: 12),
                TextField(
                  controller: titleCtrl,
                  autofocus: true,
                  decoration: const InputDecoration(hintText: 'e.g. Evening check-in, drink water'),
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    OutlinedButton.icon(
                      onPressed: () async {
                        final res = await showTimePicker(context: ctx, initialTime: picked);
                        if (res != null) setSheetState(() => picked = res);
                      },
                      icon: const Icon(Icons.access_time_rounded, size: 16),
                      label: Text('$hh:$mm', style: const TextStyle(fontFeatures: Obsidian.mono)),
                    ),
                    const SizedBox(width: 10),
                    ChoiceChip(
                      label: const Text('Daily', style: TextStyle(fontSize: 12)),
                      selected: daily,
                      onSelected: (_) => setSheetState(() => daily = true),
                    ),
                    const SizedBox(width: 6),
                    ChoiceChip(
                      label: const Text('Once', style: TextStyle(fontSize: 12)),
                      selected: !daily,
                      onSelected: (_) => setSheetState(() => daily = false),
                    ),
                  ],
                ),
                const SizedBox(height: 16),
                SizedBox(
                  width: double.infinity,
                  child: FilledButton(
                    onPressed: () {
                      final title = titleCtrl.text.trim();
                      if (title.isEmpty) return;
                      setState(() {
                        _custom.insert(0, {
                          'id': '${DateTime.now().millisecondsSinceEpoch}',
                          'title': title,
                          'time': '$hh:$mm',
                          'repeat': daily ? 'daily' : 'once',
                          'enabled': true,
                        });
                      });
                      _saveCustom();
                      Navigator.pop(ctx, true);
                    },
                    child: const Text('Save Reminder'),
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
    titleCtrl.dispose();
    if (added == true) setState(() => _tab = 'custom');
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Reminders & Alerts'),
        actions: [
          IconButton(
            tooltip: 'Send test notification',
            onPressed: () async {
              await NotificationService.instance.showTestNotification();
              if (context.mounted) {
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(content: Text('Test notification sent')),
                );
              }
            },
            icon: const Icon(Icons.notifications_active_outlined, size: 20, color: Obsidian.inkSecondary),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton(
        tooltip: 'Add reminder',
        onPressed: _showAddSheet,
        child: const Icon(Icons.add_alarm_rounded),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 96),
        children: [
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              ChoiceChip(
                label: Text('Smart Alerts (${widget.smartAlerts.length})', style: const TextStyle(fontSize: 12)),
                selected: _tab == 'alerts',
                onSelected: (_) => setState(() => _tab = 'alerts'),
              ),
              ChoiceChip(
                label: Text('Custom (${_custom.length})', style: const TextStyle(fontSize: 12)),
                selected: _tab == 'custom',
                onSelected: (_) => setState(() => _tab = 'custom'),
              ),
              ChoiceChip(
                label: const Text('Schedule', style: TextStyle(fontSize: 12)),
                selected: _tab == 'schedule',
                onSelected: (_) => setState(() => _tab = 'schedule'),
              ),
            ],
          ),
          const SizedBox(height: 16),
          if (_tab == 'alerts')
            widget.smartAlerts.where((a) => !_completedAlertIds.contains('${a['id']}')).isEmpty
                ? const ObsidianEmpty(
                    icon: Icons.notifications_none_rounded,
                    title: 'All caught up',
                    subtitle: 'No active smart alerts right now.',
                  )
                : ObsidianGroup(
                    children: widget.smartAlerts
                        .where((a) => !_completedAlertIds.contains('${a['id']}'))
                        .map((a) {
                      final sev = '${a['severity'] ?? 'low'}';
                      final targetType = '${a['targetType'] ?? ''}';
                      final targetId = '${a['targetId'] ?? ''}';
                      final canComplete = targetId.isNotEmpty && (targetType == 'task' || targetType == 'habit');
                      final dotColor = sev == 'high'
                          ? Obsidian.coral
                          : sev == 'medium'
                              ? Obsidian.amber
                              : Obsidian.accent;
                      return InkWell(
                        onTap: () {
                          Navigator.pop(context);
                          widget.onNavigateHref('${a['href'] ?? ''}');
                        },
                        child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                          child: Row(
                            children: [
                              Container(
                                width: 8,
                                height: 8,
                                decoration: BoxDecoration(shape: BoxShape.circle, color: dotColor),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text('${a['title']}', style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500)),
                                    const SizedBox(height: 2),
                                    Text('${a['detail']}', style: const TextStyle(fontSize: 12, color: Obsidian.inkMuted)),
                                  ],
                                ),
                              ),
                              if (canComplete)
                                TextButton(
                                  onPressed: () => _completeAlert(a),
                                  child: const Text('Done', style: TextStyle(fontSize: 12, color: Obsidian.mint)),
                                )
                              else
                                const Icon(Icons.chevron_right_rounded, size: 18, color: Obsidian.inkMuted),
                            ],
                          ),
                        ),
                      );
                    }).toList(),
                  )
          else if (_tab == 'schedule')
            ObsidianGroup(
              children: [
                SwitchListTile(
                  title: const Text('Morning kickoff · 8:00 AM', style: TextStyle(fontSize: 14)),
                  subtitle: const Text('Plan #1 task & check habits', style: TextStyle(fontSize: 12, color: Obsidian.inkMuted)),
                  value: _prefs.morningKickoff,
                  onChanged: (v) => _updatePrefs(_prefs.copyWith(morningKickoff: v)),
                ),
                SwitchListTile(
                  title: const Text('Midday focus check · 2:00 PM', style: TextStyle(fontSize: 14)),
                  subtitle: const Text('Gentle nudge for a 25m sprint', style: TextStyle(fontSize: 12, color: Obsidian.inkMuted)),
                  value: _prefs.afternoonFocus,
                  onChanged: (v) => _updatePrefs(_prefs.copyWith(afternoonFocus: v)),
                ),
                SwitchListTile(
                  title: const Text('Night finance nudge · 10:00 PM', style: TextStyle(fontSize: 14)),
                  subtitle: const Text('Persistent high-priority reminder until logged', style: TextStyle(fontSize: 12, color: Obsidian.inkMuted)),
                  value: _prefs.eveningFinance,
                  onChanged: (v) => _updatePrefs(_prefs.copyWith(eveningFinance: v)),
                ),
                SwitchListTile(
                  title: const Text('Night wind-down · 9:30 PM', style: TextStyle(fontSize: 14)),
                  subtitle: const Text('20s energy, win & tomorrow #1', style: TextStyle(fontSize: 12, color: Obsidian.inkMuted)),
                  value: _prefs.nightWindDown,
                  onChanged: (v) => _updatePrefs(_prefs.copyWith(nightWindDown: v)),
                ),
                SwitchListTile(
                  title: const Text('Weekly Review · Sun 7:00 PM', style: TextStyle(fontSize: 14)),
                  subtitle: const Text('Week-over-week trends & carry forward', style: TextStyle(fontSize: 12, color: Obsidian.inkMuted)),
                  value: _prefs.weeklyReview,
                  onChanged: (v) => _updatePrefs(_prefs.copyWith(weeklyReview: v)),
                ),
                SwitchListTile(
                  title: const Text('Persistent daily transaction', style: TextStyle(fontSize: 14)),
                  subtitle: const Text('Pinned until 1 tx is logged today', style: TextStyle(fontSize: 12, color: Obsidian.inkMuted)),
                  value: _prefs.persistentDailyTx,
                  onChanged: (v) => _updatePrefs(_prefs.copyWith(persistentDailyTx: v)),
                ),
                SwitchListTile(
                  title: const Text('Persistent focus timer', style: TextStyle(fontSize: 14)),
                  subtitle: const Text('Mirrors active task in shade', style: TextStyle(fontSize: 12, color: Obsidian.inkMuted)),
                  value: _prefs.persistentActiveFocus,
                  onChanged: (v) => _updatePrefs(_prefs.copyWith(persistentActiveFocus: v)),
                ),
                SwitchListTile(
                  title: const Text('Smart alerts', style: TextStyle(fontSize: 14)),
                  subtitle: const Text('Overdue tasks, pending habits & bills', style: TextStyle(fontSize: 12, color: Obsidian.inkMuted)),
                  value: _prefs.smartAlerts,
                  onChanged: (v) => _updatePrefs(_prefs.copyWith(smartAlerts: v)),
                ),
              ],
            )
          else if (_custom.isEmpty)
            const ObsidianEmpty(
              icon: Icons.alarm_add_rounded,
              title: 'No custom reminders',
              subtitle: 'Tap + to schedule a daily check-in, habit, or task reminder.',
            )
          else
            ObsidianGroup(
              children: _custom.map((r) {
                final enabled = r['enabled'] == true;
                return Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              '${r['title']}',
                              style: TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.w500,
                                color: enabled ? Obsidian.ink : Obsidian.inkMuted,
                                decoration: enabled ? null : TextDecoration.lineThrough,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              '${r['time']} · ${r['repeat']}',
                              style: const TextStyle(fontSize: 12, color: Obsidian.inkMuted, fontFeatures: Obsidian.mono),
                            ),
                          ],
                        ),
                      ),
                      IconButton(
                        tooltip: 'Mark done',
                        icon: const Icon(Icons.check_circle_outline_rounded, size: 18, color: Obsidian.mint),
                        onPressed: () {
                          setState(() {
                            r['lastFiredDate'] = toDateKey(DateTime.now());
                            if (r['repeat'] == 'once') r['enabled'] = false;
                          });
                          _saveCustom();
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(content: Text('Completed "${r['title']}"')),
                          );
                        },
                      ),
                      Switch(
                        value: enabled,
                        onChanged: (v) {
                          setState(() => r['enabled'] = v);
                          _saveCustom();
                        },
                      ),
                      IconButton(
                        tooltip: 'Delete reminder',
                        icon: const Icon(Icons.close_rounded, size: 16, color: Obsidian.inkMuted),
                        onPressed: () {
                          setState(() => _custom.removeWhere((x) => x['id'] == r['id']));
                          _saveCustom();
                        },
                      ),
                    ],
                  ),
                );
              }).toList(),
            ),
        ],
      ),
    );
  }
}
