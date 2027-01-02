import 'dart:async';
import 'package:flutter/material.dart';
import '../api/api_client.dart';
import '../state/active_focus.dart';
import '../theme.dart';

class ActiveFocusBanner extends StatefulWidget {
  final ApiClient api;
  final VoidCallback onUnauthorized;

  const ActiveFocusBanner({
    super.key,
    required this.api,
    required this.onUnauthorized,
  });

  @override
  State<ActiveFocusBanner> createState() => _ActiveFocusBannerState();
}

class _ActiveFocusBannerState extends State<ActiveFocusBanner> {
  final _ctrl = ActiveFocusController.instance;
  Timer? _ticker;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _ctrl.ensureLoaded();
    _ctrl.addListener(_onChanged);
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted && _ctrl.state?.running == true) setState(() {});
    });
  }

  @override
  void dispose() {
    _ticker?.cancel();
    _ctrl.removeListener(_onChanged);
    super.dispose();
  }

  void _onChanged() {
    if (mounted) setState(() {});
  }

  String _formatClock(int ms) {
    final totalSec = (ms / 1000).floor().clamp(0, 1 << 30);
    final hrs = totalSec ~/ 3600;
    final mins = (totalSec % 3600) ~/ 60;
    final secs = totalSec % 60;
    String p(int n) => n.toString().padLeft(2, '0');
    return hrs > 0 ? '$hrs:${p(mins)}:${p(secs)}' : '${p(mins)}:${p(secs)}';
  }

  Future<void> _logAndStop({required bool completeTask}) async {
    final cur = _ctrl.state;
    if (cur == null || _busy) return;
    setState(() => _busy = true);
    final minutes = (cur.liveElapsedMs / 60000).round().clamp(1, 1440);
    try {
      await widget.api.post('/api/time', {
        'title': cur.title,
        'category': 'work',
        'durationMinutes': minutes,
      });
      if (completeTask && cur.taskId != null && cur.taskId!.isNotEmpty) {
        await widget.api.patch('/api/tasks/${cur.taskId}', {'completed': true});
      }
      _ctrl.clear();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              completeTask
                  ? 'Completed "${cur.title}" (${minutes}m logged)'
                  : 'Logged ${minutes}m for "${cur.title}"',
            ),
          ),
        );
      }
    } on UnauthorizedException {
      widget.onUnauthorized();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Could not save focus session: $e')),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final cur = _ctrl.state;
    if (cur == null) return const SizedBox.shrink();

    return Container(
      margin: const EdgeInsets.fromLTRB(12, 0, 12, 8),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        color: Obsidian.surfaceRaised,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: Obsidian.accent.withValues(alpha: 0.45), width: 0.9),
      ),
      child: Row(
        children: [
          Container(
            width: 8,
            height: 8,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: cur.running ? Obsidian.mint : Obsidian.amber,
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  cur.running ? 'WORKING NOW' : 'PAUSED',
                  style: const TextStyle(fontSize: 9.5, fontWeight: FontWeight.w700, letterSpacing: 0.7, color: Obsidian.inkMuted),
                ),
                Text(
                  cur.title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Text(
            _formatClock(cur.liveElapsedMs),
            style: const TextStyle(
              fontSize: 13.5,
              fontWeight: FontWeight.w700,
              color: Obsidian.accent,
              fontFeatures: Obsidian.mono,
            ),
          ),
          IconButton(
            tooltip: cur.running ? 'Pause' : 'Resume',
            visualDensity: VisualDensity.compact,
            onPressed: _ctrl.togglePause,
            icon: Icon(cur.running ? Icons.pause_rounded : Icons.play_arrow_rounded, size: 19),
          ),
          if (cur.taskId != null && cur.taskId!.isNotEmpty)
            IconButton(
              tooltip: 'Complete task & log',
              visualDensity: VisualDensity.compact,
              onPressed: _busy ? null : () => _logAndStop(completeTask: true),
              icon: const Icon(Icons.check_circle_outline_rounded, size: 19, color: Obsidian.mint),
            )
          else
            IconButton(
              tooltip: 'Log & stop',
              visualDensity: VisualDensity.compact,
              onPressed: _busy ? null : () => _logAndStop(completeTask: false),
              icon: const Icon(Icons.stop_circle_outlined, size: 19, color: Obsidian.mint),
            ),
          IconButton(
            tooltip: 'Discard',
            visualDensity: VisualDensity.compact,
            onPressed: _ctrl.clear,
            icon: const Icon(Icons.close_rounded, size: 16, color: Obsidian.inkMuted),
          ),
        ],
      ),
    );
  }
}
