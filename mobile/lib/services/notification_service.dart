import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:timezone/data/latest.dart' as tz_data;
import 'package:timezone/timezone.dart' as tz;

const _customRemindersPrefsKey = 'selfos_custom_reminders_v1';
const _dailyTxOngoingId = 9001;
const _dailyTxScheduledId = 9002;
const _customIdBase = 1000;
const _customIdMaxCount = 100;

class NotificationService {
  static final NotificationService instance = NotificationService._();
  NotificationService._();

  final FlutterLocalNotificationsPlugin _plugin = FlutterLocalNotificationsPlugin();
  bool _initialized = false;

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

      _initialized = true;
      await _scheduleDailyTransactionEveningPing();
      await syncStoredCustomReminders();
    } catch (e) {
      debugPrint('NotificationService init failed: $e');
    }
  }

  /// Shows a persistent (ongoing) Android notification when no transaction has
  /// been logged today, and dismisses it as soon as today's transaction exists.
  Future<void> syncDailyTransactionReminder({required bool hasTransactionToday}) async {
    if (!_initialized || kIsWeb) return;
    try {
      if (hasTransactionToday) {
        await _plugin.cancel(_dailyTxOngoingId);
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

  /// Schedules a daily 8:00 PM background reminder that fires even when the app
  /// is not running, so you never forget to log today's transactions.
  Future<void> _scheduleDailyTransactionEveningPing() async {
    try {
      final now = tz.TZDateTime.now(tz.local);
      var target = tz.TZDateTime(tz.local, now.year, now.month, now.day, 20, 0);
      if (target.isBefore(now)) {
        target = target.add(const Duration(days: 1));
      }

      const details = NotificationDetails(
        android: AndroidNotificationDetails(
          'selfos_evening_finance',
          'Evening Expense Check',
          channelDescription: 'Daily background reminder to record transactions',
          importance: Importance.defaultImportance,
          priority: Priority.defaultPriority,
        ),
      );

      await _plugin.zonedSchedule(
        _dailyTxScheduledId,
        'Log today\'s transactions',
        'Quick check — did you record your spending today in SelfOS?',
        target,
        details,
        androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
        matchDateTimeComponents: DateTimeComponents.time,
      );
    } catch (e) {
      debugPrint('_scheduleDailyTransactionEveningPing failed: $e');
    }
  }

  Future<void> syncStoredCustomReminders() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_customRemindersPrefsKey);
      if (raw == null || raw.isEmpty) return;
      final list = (jsonDecode(raw) as List)
          .map((e) => Map<String, dynamic>.from(e as Map))
          .toList();
      await syncCustomReminders(list);
    } catch (_) {}
  }

  /// Schedules all enabled custom reminders with Android AlarmManager so they
  /// fire even when SelfOS is closed or swiped away.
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
        'Background & persistent daily reminders are ready!',
        details,
      );
    } catch (e) {
      debugPrint('showTestNotification failed: $e');
    }
  }
}
