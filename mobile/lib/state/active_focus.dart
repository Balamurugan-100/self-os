import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../services/notification_service.dart';

const _activeFocusPrefsKey = 'selfos_active_focus_v1';

class ActiveFocusState {
  final String? taskId;
  final String title;
  final int startedAtMs; // epoch ms (0 when paused)
  final int elapsedMs;
  final bool running;

  const ActiveFocusState({
    this.taskId,
    required this.title,
    required this.startedAtMs,
    required this.elapsedMs,
    required this.running,
  });

  int get liveElapsedMs =>
      elapsedMs + (running && startedAtMs > 0 ? (DateTime.now().millisecondsSinceEpoch - startedAtMs).clamp(0, 1 << 40) : 0);

  Map<String, dynamic> toJson() => {
        'taskId': taskId,
        'title': title,
        'startedAtMs': startedAtMs,
        'elapsedMs': elapsedMs,
        'running': running,
      };

  static ActiveFocusState? fromJson(Map<String, dynamic> json) {
    final title = '${json['title'] ?? ''}'.trim();
    if (title.isEmpty) return null;
    return ActiveFocusState(
      taskId: json['taskId']?.toString(),
      title: title,
      startedAtMs: (json['startedAtMs'] as num?)?.toInt() ?? 0,
      elapsedMs: (json['elapsedMs'] as num?)?.toInt() ?? 0,
      running: json['running'] == true,
    );
  }
}

class ActiveFocusController extends ChangeNotifier {
  static final ActiveFocusController instance = ActiveFocusController._();
  ActiveFocusController._();

  ActiveFocusState? _state;
  bool _loaded = false;

  ActiveFocusState? get state => _state;

  Future<void> ensureLoaded() async {
    if (_loaded) return;
    _loaded = true;
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_activeFocusPrefsKey);
      if (raw == null || raw.isEmpty) return;
      _state = ActiveFocusState.fromJson(Map<String, dynamic>.from(jsonDecode(raw) as Map));
      notifyListeners();
    } catch (_) {}
  }

  Future<void> _persist() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      if (_state == null) {
        await prefs.remove(_activeFocusPrefsKey);
      } else {
        await prefs.setString(_activeFocusPrefsKey, jsonEncode(_state!.toJson()));
      }
    } catch (_) {}
  }

  void start({required String title, String? taskId}) {
    _state = ActiveFocusState(
      taskId: taskId,
      title: title,
      startedAtMs: DateTime.now().millisecondsSinceEpoch,
      elapsedMs: 0,
      running: true,
    );
    NotificationService.instance.syncActiveFocusNotification(title: title, running: true);
    notifyListeners();
    _persist();
  }

  void togglePause() {
    final cur = _state;
    if (cur == null) return;
    _state = cur.running
        ? ActiveFocusState(
            taskId: cur.taskId,
            title: cur.title,
            startedAtMs: 0,
            elapsedMs: cur.liveElapsedMs,
            running: false,
          )
        : ActiveFocusState(
            taskId: cur.taskId,
            title: cur.title,
            startedAtMs: DateTime.now().millisecondsSinceEpoch,
            elapsedMs: cur.elapsedMs,
            running: true,
          );
    NotificationService.instance.syncActiveFocusNotification(title: _state!.title, running: _state!.running);
    notifyListeners();
    _persist();
  }

  void clear() {
    _state = null;
    NotificationService.instance.syncActiveFocusNotification(title: null, running: false);
    notifyListeners();
    _persist();
  }
}
