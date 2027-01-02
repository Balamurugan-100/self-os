import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../theme.dart';

const _orbHiddenKey = 'selfos_orb_hidden_v1';

class CompanionOrb extends StatefulWidget {
  final int dayScore;
  final int overdueCount;
  final int habitsRemaining;
  final int habitStreakDays;
  final int todayFocusMinutes;
  final String? primeWindow;
  final bool comebackActive;
  final int comebackDays;

  const CompanionOrb({
    super.key,
    required this.dayScore,
    required this.overdueCount,
    required this.habitsRemaining,
    required this.habitStreakDays,
    required this.todayFocusMinutes,
    this.primeWindow,
    this.comebackActive = false,
    this.comebackDays = 0,
  });

  @override
  State<CompanionOrb> createState() => _CompanionOrbState();
}

class _CompanionOrbState extends State<CompanionOrb> with SingleTickerProviderStateMixin {
  bool _hidden = false;
  int _tipIndex = 0;
  late final AnimationController _pulse;

  @override
  void initState() {
    super.initState();
    _pulse = AnimationController(vsync: this, duration: const Duration(seconds: 3))..repeat(reverse: true);
    _loadHidden();
  }

  @override
  void dispose() {
    _pulse.dispose();
    super.dispose();
  }

  Future<void> _loadHidden() async {
    try {
      final sp = await SharedPreferences.getInstance();
      if (mounted) setState(() => _hidden = sp.getBool(_orbHiddenKey) == true);
    } catch (_) {}
  }

  Future<void> _setHidden(bool value) async {
    setState(() => _hidden = value);
    try {
      final sp = await SharedPreferences.getInstance();
      await sp.setBool(_orbHiddenKey, value);
    } catch (_) {}
  }

  List<String> _messages() {
    final list = <String>[];
    if (widget.comebackActive && widget.comebackDays >= 2) {
      list.add('Quiet for ${widget.comebackDays}d — let\'s just knock out one tiny win.');
    }
    if (widget.dayScore >= 75) {
      list.add('Strong momentum (${widget.dayScore}). Keep it light and finish clean.');
    } else if (widget.habitsRemaining == 0 && widget.habitStreakDays > 0) {
      list.add('All habits locked in! ${widget.habitStreakDays}-day streak safe.');
    }
    if (widget.overdueCount > 0) {
      list.add('${widget.overdueCount} overdue ${widget.overdueCount == 1 ? 'task' : 'tasks'} — clear the smallest first.');
    }
    if (widget.todayFocusMinutes < 25) {
      list.add(
        widget.primeWindow != null && widget.primeWindow != 'Not enough data'
            ? 'Peak focus is ${widget.primeWindow}. Ready for 25m?'
            : 'One 25m sprint beats a long to-do list.',
      );
    } else if (widget.todayFocusMinutes >= 120) {
      list.add('Crossed ${(widget.todayFocusMinutes / 60).round()}h focus today. Solid work.');
    }
    if (widget.habitsRemaining > 0) {
      list.add('${widget.habitsRemaining} ${widget.habitsRemaining == 1 ? 'habit' : 'habits'} left to wrap the day.');
    }
    if (list.isEmpty) {
      list.add('Ready when you are. One small step at a time.');
    }
    return list;
  }

  @override
  Widget build(BuildContext context) {
    if (_hidden) {
      return Align(
        alignment: Alignment.centerLeft,
        child: TextButton(
          onPressed: () => _setHidden(false),
          child: const Text('Show companion', style: TextStyle(fontSize: 11.5, color: Obsidian.inkMuted)),
        ),
      );
    }

    final messages = _messages();
    final current = messages[_tipIndex % messages.length];
    final glow = widget.comebackActive
        ? Obsidian.amber
        : widget.dayScore >= 75
            ? Obsidian.mint
            : Obsidian.accent;

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        color: Obsidian.surface,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: glow.withValues(alpha: 0.3), width: 0.8),
      ),
      child: Row(
        children: [
          GestureDetector(
            onTap: () => setState(() => _tipIndex++),
            child: AnimatedBuilder(
              animation: _pulse,
              builder: (_, _) {
                final scale = 0.94 + (_pulse.value * 0.1);
                return Transform.scale(
                  scale: scale,
                  child: Container(
                    width: 30,
                    height: 30,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      gradient: RadialGradient(
                        colors: [Colors.white.withValues(alpha: 0.9), glow],
                        radius: 0.95,
                      ),
                      boxShadow: [
                        BoxShadow(
                          color: glow.withValues(alpha: 0.35),
                          blurRadius: 10 + (_pulse.value * 4),
                        ),
                      ],
                    ),
                    child: const Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        DecoratedBox(
                          decoration: BoxDecoration(color: Color(0xFF09090B), shape: BoxShape.circle),
                          child: SizedBox(width: 3.5, height: 3.5),
                        ),
                        SizedBox(width: 4),
                        DecoratedBox(
                          decoration: BoxDecoration(color: Color(0xFF09090B), shape: BoxShape.circle),
                          child: SizedBox(width: 3.5, height: 3.5),
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: GestureDetector(
              onTap: () => setState(() => _tipIndex++),
              child: Text(
                current,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 12.5, color: Obsidian.inkSecondary),
              ),
            ),
          ),
          IconButton(
            tooltip: 'Hide companion',
            visualDensity: VisualDensity.compact,
            onPressed: () => _setHidden(true),
            icon: const Icon(Icons.close_rounded, size: 15, color: Obsidian.inkMuted),
          ),
        ],
      ),
    );
  }
}
