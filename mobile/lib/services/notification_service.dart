import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:timezone/data/latest.dart' as tz_data;
import 'package:timezone/timezone.dart' as tz;

const _customRemindersPrefsKey = 'selfos_custom_reminders_v1';
const _notifPrefsKey = 'selfos_notif_prefs_v1';

// Ongoing / live state notification IDs
const _dailyTxOngoingId = 9001;
const _activeFocusOngoingId = 9020;
const _overdueTasksId = 9021;
const _pendingHabitsId = 9022;
const _upcomingBillsId = 9023;

// Scheduled background reminder IDs
const _dailyTxScheduledId = 9002;
const _morningKickoffId = 9010;
const _afternoonFocusId = 9011;
const _nightWindDownId = 9012;
const _weeklyReviewId = 9013;

// User-defined custom reminder slot range
const _customIdBase = 1000;
const _customIdMaxCount = 100;

class NotificationPrefs {
  final bool morningKickoff;
  final bool afternoonFocus;
  final bool eveningFinance;
  final bool nightWindDown;
  final bool weeklyReview;
  final bool persistentDailyTx;
  final bool persistentActiveFocus;
  final bool smartAlerts;

  const NotificationPrefs({
    this.morningKickoff = true,
    this.afternoonFocus = true,
    this.eveningFinance = true,
    this.nightWindDown = true,
    this.weeklyReview = true,
    this.persistentDailyTx = true,
    this.persistentActiveFocus = true,
    this.smartAlerts = true,
  });

  NotificationPrefs copyWith({
    bool? morningKickoff,
    bool? afternoonFocus,
    bool? eveningFinance,
    bool? nightWindDown,
    bool? weeklyReview,
    bool? persistentDailyTx,
    bool? persistentActiveFocus,
    bool? smartAlerts,
  }) =>
      NotificationPrefs(
        morningKickoff: morningKickoff ?? this.morningKickoff,
        afternoonFocus: afternoonFocus ?? this.afternoonFocus,
        eveningFinance: eveningFinance ?? this.eveningFinance,
        nightWindDown: nightWindDown ?? this.nightWindDown,
        weeklyReview: weeklyReview ?? this.weeklyReview,
        persistentDailyTx: persistentDailyTx ?? this.persistentDailyTx,
        persistentActiveFocus: persistentActiveFocus ?? this.persistentActiveFocus,
        smartAlerts: smartAlerts ?? this.smartAlerts,
      );

  Map<String, dynamic> toJson() => {
        'morningKickoff': morningKickoff,
        'afternoonFocus': afternoonFocus,
        'eveningFinance': eveningFinance,
        'nightWindDown': nightWindDown,
        'weeklyReview': weeklyReview,
        'persistentDailyTx': persistentDailyTx,
        'persistentActiveFocus': persistentActiveFocus,
        'smartAlerts': smartAlerts,
      };

  static NotificationPrefs fromJson(Map<String, dynamic> j) => NotificationPrefs(
        morningKickoff: j['morningKickoff'] != false,
        afternoonFocus: j['afternoonFocus'] != false,
        eveningFinance: j['eveningFinance'] != false,
        nightWindDown: j['nightWindDown'] != false,
        weeklyReview: j['weeklyReview'] != false,
        persistentDailyTx: j['persistentDailyTx'] != false,
        persistentActiveFocus: j['persistentActiveFocus'] != false,
        smartAlerts: j['smartAlerts'] != false,
      );
}

class NotificationService {
  static final NotificationService instance = NotificationService._();
  NotificationService._();

  final FlutterLocalNotificationsPlugin _plugin = FlutterLocalNotificationsPlugin();
  bool _initialized = false;
  NotificationPrefs _prefs = const NotificationPrefs();

  NotificationPrefs get prefs => _prefs;

  Future<void> init() async {
    if (_initialized || kIsWeb) return;
    try {
      tz_data.initializeTimeZones();
      const androidSettings = AndroidInitializationSettings('@mipmap/ic_launcher');
      const initSettings = InitializationSettings(android: androidSettings);
      await _plugin.initialize(initSettings);

      final androidPlugin = _plugin
          .resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
      await androidPlugin?.requestNotificationsPermission();

      await _loadPrefs();
      _initialized = true;
      await syncCoreSchedules();
      await syncStoredCustomReminders();
    } catch (e) {
      debugPrint('NotificationService init failed: $e');
    }
  }

  Future<void> _loadPrefs() async {
    try {
      final sp = await SharedPreferences.getInstance();
      final raw = sp.getString(_notifPrefsKey);
      if (raw != null && raw.isNotEmpty) {
        _prefs = NotificationPrefs.fromJson(Map<String, dynamic>.from(jsonDecode(raw) as Map));
      }
    } catch (_) {}
  }

  Future<void> updatePrefs(NotificationPrefs next) async {
    _prefs = next;
    try {
      final sp = await SharedPreferences.getInstance();
      await sp.setString(_notifPrefsKey, jsonEncode(next.toJson()));
    } catch (_) {}
    await syncCoreSchedules();
    if (!next.persistentDailyTx) await _plugin.cancel(_dailyTxOngoingId);
    if (!next.persistentActiveFocus) await _plugin.cancel(_activeFocusOngoingId);
    if (!next.smartAlerts) {
      await _plugin.cancel(_overdueTasksId);
      await _plugin.cancel(_pendingHabitsId);
      await _plugin.cancel(_upcomingBillsId);
    }
  }

  Future<void> _scheduleDaily({
    required int id,
    required String channelId,
    required String channelName,
    required String title,
    required String body,
    required int hour,
    required int minute,
    Importance importance = Importance.defaultImportance,
    Priority priority = Priority.defaultPriority,
    bool ongoing = false,
    bool autoCancel = true,
  }) async {
    final now = tz.TZDateTime.now(tz.local);
    var target = tz.TZDateTime(tz.local, now.year, now.month, now.day, hour, minute);
    if (target.isBefore(now)) target = target.add(const Duration(days: 1));
    await _plugin.zonedSchedule(
      id,
      title,
      body,
      target,
      NotificationDetails(
        android: AndroidNotificationDetails(
          channelId,
          channelName,
          importance: importance,
          priority: priority,
          ongoing: ongoing,
          autoCancel: autoCancel,
        ),
      ),
      androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
      matchDateTimeComponents: DateTimeComponents.time,
    );
  }

  Future<void> _scheduleWeekly({
    required int id,
    required int weekday, // DateTime.sunday == 7
    required int hour,
    required int minute,
    required String title,
    required String body,
  }) async {
    final now = tz.TZDateTime.now(tz.local);
    var target = tz.TZDateTime(tz.local, now.year, now.month, now.day, hour, minute);
    while (target.weekday != weekday || target.isBefore(now)) {
      target = target.add(const Duration(days: 1));
    }
    await _plugin.zonedSchedule(
      id,
      title,
      body,
      target,
      const NotificationDetails(
        android: AndroidNotificationDetails(
          'selfos_weekly_review',
          'Weekly Review',
          channelDescription: 'Sunday evening weekly reflection reminder',
          importance: Importance.defaultImportance,
          priority: Priority.defaultPriority,
        ),
      ),
      androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
      matchDateTimeComponents: DateTimeComponents.dayOfWeekAndTime,
    );
  }

  /// Syncs all core daily & weekly SelfOS background notifications.
  Future<void> syncCoreSchedules() async {
    if (!_initialized || kIsWeb) return;
    try {
      if (_prefs.morningKickoff) {
        await _scheduleDaily(
          id: _morningKickoffId,
          channelId: 'selfos_morning',
          channelName: 'Morning Kickoff',
          title: 'Good morning — plan your day',
          body: 'Pick your #1 focus task and glance at today\'s habits.',
          hour: 8,
          minute: 0,
        );
      } else {
        await _plugin.cancel(_morningKickoffId);
      }

      if (_prefs.afternoonFocus) {
        await _scheduleDaily(
          id: _afternoonFocusId,
          channelId: 'selfos_focus_nudge',
          channelName: 'Focus Check-In',
          title: 'Midday focus check',
          body: 'Have 25 minutes? Start one deep work sprint in SelfOS.',
          hour: 14,
          minute: 0,
        );
      } else {
        await _plugin.cancel(_afternoonFocusId);
      }

      if (_prefs.eveningFinance) {
        await _scheduleDaily(
          id: _dailyTxScheduledId,
          channelId: 'selfos_night_finance_nudge',
          channelName: 'Night Finance Check',
          title: 'Track today\'s expenses now',
          body: '10 PM check — log every spend before you sleep. Clears once logged.',
          hour: 22,
          minute: 0,
          importance: Importance.high,
          priority: Priority.high,
          ongoing: true,
          autoCancel: false,
        );
      } else {
        await _plugin.cancel(_dailyTxScheduledId);
      }

      if (_prefs.nightWindDown) {
        await _scheduleDaily(
          id: _nightWindDownId,
          channelId: 'selfos_wind_down',
          channelName: 'Night Wind-Down',
          title: '20-second daily close-out',
          body: 'Rate your energy, log 1 win, and set tomorrow\'s #1 priority.',
          hour: 21,
          minute: 30,
        );
      } else {
        await _plugin.cancel(_nightWindDownId);
      }

      if (_prefs.weeklyReview) {
        await _scheduleWeekly(
          id: _weeklyReviewId,
          weekday: DateTime.sunday,
          hour: 19,
          minute: 0,
          title: 'Weekly Review ready',
          body: 'See week-over-week trends and carry forward unfinished tasks.',
        );
      } else {
        await _plugin.cancel(_weeklyReviewId);
      }
    } catch (e) {
      debugPrint('syncCoreSchedules failed: $e');
    }
  }

  /// Persistent ongoing notification when no transaction has been logged today.
  Future<void> syncDailyTransactionReminder({required bool hasTransactionToday}) async {
    if (!_initialized || kIsWeb) return;
    try {
      if (!_prefs.persistentDailyTx || hasTransactionToday) {
        await _plugin.cancel(_dailyTxOngoingId);
        if (hasTransactionToday && _prefs.eveningFinance) {
          // Clear any active 10 PM nudge today, and re-arm for tomorrow at 10:00 PM.
          await _plugin.cancel(_dailyTxScheduledId);
          final tomorrow = tz.TZDateTime.now(tz.local).add(const Duration(days: 1));
          final next10Pm = tz.TZDateTime(tz.local, tomorrow.year, tomorrow.month, tomorrow.day, 22, 0);
          await _plugin.zonedSchedule(
            _dailyTxScheduledId,
            'Track today\'s expenses now',
            '10 PM check — log every spend before you sleep. Clears once logged.',
            next10Pm,
            const NotificationDetails(
              android: AndroidNotificationDetails(
                'selfos_night_finance_nudge',
                'Night Finance Check',
                importance: Importance.high,
                priority: Priority.high,
                ongoing: true,
                autoCancel: false,
              ),
            ),
            androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
            matchDateTimeComponents: DateTimeComponents.time,
          );
        }
        return;
      }
      const details = NotificationDetails(
        android: AndroidNotificationDetails(
          'selfos_daily_finance',
          'Daily Transaction Reminder',
          channelDescription: 'Persistent reminder until you log a transaction today',
          importance: Importance.low,
          priority: Priority.low,
          ongoing: true,
          autoCancel: false,
          onlyAlertOnce: true,
          showWhen: false,
        ),
      );
      await _plugin.show(
        _dailyTxOngoingId,
        'No transaction logged today',
        'Tap to open SelfOS and log today\'s spend or income.',
        details,
      );
    } catch (e) {
      debugPrint('syncDailyTransactionReminder failed: $e');
    }
  }

  /// Persistent ongoing notification mirroring the active focus timer.
  Future<void> syncActiveFocusNotification({String? title, bool running = false}) async {
    if (!_initialized || kIsWeb) return;
    try {
      if (!_prefs.persistentActiveFocus || title == null || title.trim().isEmpty) {
        await _plugin.cancel(_activeFocusOngoingId);
        return;
      }
      const details = NotificationDetails(
        android: AndroidNotificationDetails(
          'selfos_active_focus',
          'Active Focus Timer',
          channelDescription: 'Shows the task you are currently working on',
          importance: Importance.low,
          priority: Priority.low,
          ongoing: true,
          autoCancel: false,
          onlyAlertOnce: true,
          showWhen: false,
        ),
      );
      await _plugin.show(
        _activeFocusOngoingId,
        running ? 'Working now' : 'Focus paused',
        title,
        details,
      );
    } catch (e) {
      debugPrint('syncActiveFocusNotification failed: $e');
    }
  }

  /// Syncs smart summary alerts for overdue tasks, pending habits, and bills due soon.
  Future<void> syncSmartStateAlerts({
    required int overdueCount,
    required int pendingHabits,
    required int totalHabits,
    required int upcomingBillsSoon,
    String? nextBillName,
  }) async {
    if (!_initialized || kIsWeb) return;
    try {
      if (!_prefs.smartAlerts) {
        await _plugin.cancel(_overdueTasksId);
        await _plugin.cancel(_pendingHabitsId);
        await _plugin.cancel(_upcomingBillsId);
        return;
      }

      if (overdueCount > 0) {
        await _plugin.show(
          _overdueTasksId,
          '$overdueCount overdue ${overdueCount == 1 ? 'task' : 'tasks'}',
          'Open Focus to triage or carry forward.',
          const NotificationDetails(
            android: AndroidNotificationDetails(
              'selfos_smart_tasks',
              'Task Alerts',
              importance: Importance.low,
              priority: Priority.low,
              onlyAlertOnce: true,
            ),
          ),
        );
      } else {
        await _plugin.cancel(_overdueTasksId);
      }

      if (totalHabits > 0 && pendingHabits > 0 && pendingHabits < totalHabits) {
        await _plugin.show(
          _pendingHabitsId,
          '$pendingHabits ${pendingHabits == 1 ? 'habit' : 'habits'} left today',
          'Finish strong to protect your streak.',
          const NotificationDetails(
            android: AndroidNotificationDetails(
              'selfos_smart_habits',
              'Habit Alerts',
              importance: Importance.low,
              priority: Priority.low,
              onlyAlertOnce: true,
            ),
          ),
        );
      } else {
        await _plugin.cancel(_pendingHabitsId);
      }

      if (upcomingBillsSoon > 0) {
        await _plugin.show(
          _upcomingBillsId,
          nextBillName != null ? 'Bill due soon: $nextBillName' : '$upcomingBillsSoon upcoming bills',
          upcomingBillsSoon > 1 ? '+${upcomingBillsSoon - 1} more due within 2 days' : 'Due within the next 2 days',
          const NotificationDetails(
            android: AndroidNotificationDetails(
              'selfos_smart_bills',
              'Bill Reminders',
              importance: Importance.defaultImportance,
              priority: Priority.defaultPriority,
              onlyAlertOnce: true,
            ),
          ),
        );
      } else {
        await _plugin.cancel(_upcomingBillsId);
      }
    } catch (e) {
      debugPrint('syncSmartStateAlerts failed: $e');
    }
  }

  Future<void> syncStoredCustomReminders() async {
    try {
      final sp = await SharedPreferences.getInstance();
      final raw = sp.getString(_customRemindersPrefsKey);
      if (raw == null || raw.isEmpty) return;
      final list = (jsonDecode(raw) as List)
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList();
      await syncCustomReminders(list);
    } catch (_) {}
  }

  Future<void> syncCustomReminders(List<Map<String, dynamic>> reminders) async {
    if (!_initialized || kIsWeb) return;
    try {
      for (var i = 0; i < _customIdMaxCount; i++) {
        await _plugin.cancel(_customIdBase + i);
      }

      const details = NotificationDetails(
        android: AndroidNotificationDetails(
          'selfos_custom_reminders',
          'Custom Reminders',
          channelDescription: 'Scheduled reminders created inside SelfOS',
          importance: Importance.high,
          priority: Priority.high,
        ),
      );

      final now = tz.TZDateTime.now(tz.local);
      var slot = 0;
      for (final r in reminders) {
        if (slot >= _customIdMaxCount) break;
        if (r['enabled'] != true) continue;
        final title = '${r['title'] ?? ''}'.trim();
        final timeStr = '${r['time'] ?? '09:00'}';
        final parts = timeStr.split(':');
        if (title.isEmpty || parts.length != 2) continue;
        final hour = int.tryParse(parts[0]) ?? 9;
        final minute = int.tryParse(parts[1]) ?? 0;
        final isDaily = '${r['repeat'] ?? 'daily'}' == 'daily';

        var scheduled = tz.TZDateTime(tz.local, now.year, now.month, now.day, hour, minute);
        if (scheduled.isBefore(now)) {
          scheduled = scheduled.add(const Duration(days: 1));
        }

        await _plugin.zonedSchedule(
          _customIdBase + slot,
          'SelfOS Reminder',
          title,
          scheduled,
          details,
          androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
          matchDateTimeComponents: isDaily ? DateTimeComponents.time : null,
        );
        slot++;
      }
    } catch (e) {
      debugPrint('syncCustomReminders failed: $e');
    }
  }

  Future<void> showTestNotification() async {
    if (!_initialized || kIsWeb) await init();
    try {
      const details = NotificationDetails(
        android: AndroidNotificationDetails(
          'selfos_custom_reminders',
          'Custom Reminders',
          channelDescription: 'Scheduled reminders created inside SelfOS',
          importance: Importance.high,
          priority: Priority.high,
        ),
      );
      await _plugin.show(
        9999,
        'SelfOS Notifications Active',
        'Daily schedule, smart alerts & persistent reminders are ready!',
        details,
      );
    } catch (e) {
      debugPrint('showTestNotification failed: $e');
    }
  }
}
